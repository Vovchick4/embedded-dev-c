/* Embedded Dev C — справжній компілятор C у браузері (clang 8 -> WebAssembly, без сервера).
 *
 * API:  EDC.runC(code, {stdin, args, onOut, onErr, onProgress, onStatus, timeLimitMs}) -> Promise<{
 *         exitCode (число або null), compileErrors (текст або ""), warnings (текст), timeMs, trap, stopped, timedOut }>
 *       EDC.stopC()  — зупинити програму (worker.terminate() і новий воркер на наступний запуск).
 *       EDC.runnerUI(container, {code, stdin, ...}) — редактор + кнопки + термінал (для уроків і пісочниці).
 * На сторінках уроків додає «▶ Запустити» до ```c-блоків, що є повною програмою (int main + #include).
 * Пісочниця (#edc-sandbox на pisochnytsia.html) — теж тут.
 * Файли компілятора: assets/compiler/ (див. README.txt там). Нічого не завантажує, доки не натиснули «Запустити». */
(function () {
  "use strict";
  var VERSION = "1";                                   // = V у compiler/worker.js
  var TOTAL_MB = 17;                                   // ≈ розмір усіх .gz
  var script = document.currentScript;
  var BASE = new URL("compiler/", script && script.src ? script.src : location.href).href;
  var EDC = window.EDC = window.EDC || {};
  var h = function (tag, attrs) {                     // мінімальний h(), якщо site.js ще не визначив
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  };

  // =====================================================================
  // Ядро: воркери компілятора і запуску
  // =====================================================================
  var compiler = null;       // {worker, ready: Promise, pending: {id: resolve}}
  var runner = null;         // {worker, ready: Promise}
  var job = null;            // поточний запуск
  var seq = 0;
  var progress = {};         // file -> {loaded, total, fromCache}
  var progressListeners = [];

  function unsupported() {
    if (location.protocol === "file:") {
      return "Компілятор у браузері працює лише через http(s), а сторінку відкрито як файл (file://). " +
        "Відкрий сайт курсу на GitHub Pages або запусти в папці docs: python3 -m http.server 8000 і відкрий http://localhost:8000/";
    }
    if (!window.WebAssembly || !window.Worker) return "Цей браузер не підтримує WebAssembly або Web Worker.";
    if (typeof DecompressionStream === "undefined") return "Браузер застарий (немає DecompressionStream). Онови Chrome, Edge, Firefox або Safari.";
    return "";
  }

  function emitProgress() {
    var loaded = 0, total = 0, cached = true, n = 0;
    Object.keys(progress).forEach(function (k) {
      var p = progress[k]; loaded += p.loaded; total += p.total; cached = cached && p.fromCache; n++;
    });
    progressListeners.forEach(function (fn) { try { fn(loaded, total, cached && n > 0); } catch (e) { /* ок */ } });
  }

  function newWorker(role, onMsg) {
    var w = new Worker(BASE + "worker.js?v=" + VERSION);
    var ready = new Promise(function (resolve, reject) {
      w.onmessage = function (e) {
        var m = e.data;
        if (m.type === "ready") resolve();
        else if (m.type === "error" && m.id === undefined) reject(new Error(m.message));
        else onMsg(m);
      };
      w.onerror = function (e) { e.preventDefault(); reject(new Error(e.message || "помилка воркера")); };
    });
    w.postMessage({ type: "init", role: role });
    return { worker: w, ready: ready };
  }

  function ensureCompiler() {
    if (compiler) return compiler.ready;
    var pending = {};
    compiler = newWorker("compiler", function (m) {
      if (m.type === "progress") {
        progress[m.file] = { loaded: m.loaded, total: m.total, fromCache: m.fromCache };
        emitProgress();
      } else if ((m.type === "compiled" || m.type === "error") && pending[m.id]) {
        var fn = pending[m.id]; delete pending[m.id]; fn(m);
      }
    });
    compiler.pending = pending;
    compiler.ready.catch(function () { compiler = null; progress = {}; });
    return compiler.ready;
  }

  function ensureRunner() {
    if (runner) return runner.ready;
    runner = newWorker("runner", function (m) { if (job && job.onWorkerMsg) job.onWorkerMsg(m); });
    var r = runner;
    r.ready.catch(function () { if (runner === r) runner = null; });
    return r.ready;
  }

  function killRunner() {
    if (runner) { runner.worker.terminate(); runner = null; }
  }

  function compile(code) {
    return ensureCompiler().then(function () {
      return new Promise(function (resolve) {
        var id = ++seq;
        compiler.pending[id] = resolve;
        compiler.worker.postMessage({ type: "compile", id: id, code: code });
      });
    });
  }

  function stopC() {
    if (!job) return false;
    var j = job;
    if (j.phase === "run") killRunner();
    j.finish({ stopped: true });
    return true;
  }

  function runC(code, opts) {
    opts = opts || {};
    if (job) stopC();
    var why = unsupported();
    if (why) return Promise.reject(new Error(why));
    var limit = opts.timeLimitMs || 10000;
    var status = opts.onStatus || function () {};
    var t0 = Date.now();
    return new Promise(function (resolve, reject) {
      var j = { phase: "load", done: false, timer: null };
      var result = { exitCode: null, compileErrors: "", warnings: "", timeMs: 0, trap: null, stopped: false, timedOut: false };
      j.finish = function (extra) {
        if (j.done) return;
        j.done = true;
        clearTimeout(j.timer);
        if (job === j) job = null;
        var k = progressListeners.indexOf(opts.onProgress);
        if (k >= 0) progressListeners.splice(k, 1);
        Object.keys(extra || {}).forEach(function (key) { result[key] = extra[key]; });
        if (!result.timeMs) result.timeMs = Date.now() - t0;
        resolve(result);
      };
      job = j;
      if (opts.onProgress) progressListeners.push(opts.onProgress);
      status(compiler ? "compile" : "load");
      ensureCompiler().then(function () {
        if (j.done) return null;
        j.phase = "compile";
        status("compile");
        return compile(code);
      }).then(function (m) {
        if (!m || j.done) return;
        if (m.type === "error") throw new Error(m.message);
        if (!m.ok) { j.finish({ compileErrors: m.diagnostics || "Помилка компіляції" }); return; }
        result.warnings = m.diagnostics || "";
        if (opts.onWarnings && result.warnings) opts.onWarnings(result.warnings);
        j.phase = "start";
        return ensureRunner().then(function () {
          if (j.done) return;
          j.phase = "run";
          status("run");
          j.onWorkerMsg = function (msg) {
            if (j.done) return;
            if (msg.type === "out") {
              if (msg.fd === 2) { if (opts.onErr) opts.onErr(msg.text); }
              else if (opts.onOut) opts.onOut(msg.text);
            } else if (msg.type === "done") {
              j.finish({ exitCode: msg.exitCode, trap: msg.trap, timeMs: msg.timeMs });
            } else if (msg.type === "error") {
              killRunner();
              j.finish({ trap: msg.message });
            }
          };
          j.timer = setTimeout(function () {
            if (j.done) return;
            killRunner();
            j.finish({ timedOut: true, timeMs: limit });
          }, limit);
          runner.worker.postMessage({ type: "run", id: ++seq, wasm: m.wasm, stdin: opts.stdin || "", args: opts.args || [] }, [m.wasm]);
        });
      }).catch(function (err) {
        if (j.done) return;
        j.done = true;
        if (job === j) job = null;
        reject(err);
      });
    });
  }

  EDC.runC = runC;
  EDC.stopC = stopC;
  EDC.compilerLoaded = function () { return !!compiler; };

  // =====================================================================
  // Чи можна запустити цей код у браузері
  // =====================================================================
  var BLOCKERS = [
    [/#\s*include\s*"[^"]*(stm32|hal|board)[^"]*"|\bHAL_[A-Za-z]|\b(GPIO|USART|TIM)[0-9]*->|\bSysTick\b|\bNVIC_|__HAL_|\bFreeRTOS\.h|\bxTask|\bvTask/,
      "це код для мікроконтролера (HAL/STM32/FreeRTOS) — у браузері немає заліза. Збирай через PlatformIO (тема 3)."],
    [/#\s*include\s*["<][^">]*mavlink[^">]*[">]|\bmavlink_[a-z]/i,
      "потрібна бібліотека MAVLink, якої немає у браузерному компіляторі. Збирай gcc у терміналі (тема 4)."],
    [/#\s*include\s*<(sys\/socket|netinet\/[^>]+|arpa\/inet|netdb|sys\/select|poll|termios|pthread|sys\/ioctl|linux\/[^>]+|sys\/mman|signal|fcntl)\.h>/,
      "використовує сокети, послідовний порт, потоки чи інші функції ОС (POSIX), яких немає у браузері. Запусти gcc у терміналі."],
    [/#\s*include\s*<unistd\.h>/,
      "використовує <unistd.h> (функції ОС: sleep, read/write пристроїв), які у браузері не працюють як у Linux. Запусти gcc у терміналі."],
    [/#\s*include\s*"[^"]+"/,
      "програма з кількох файлів (свій заголовок через #include \"…\") — у браузері компілюється лише один файл. Збирай gcc або make."]
  ];
  /** null — можна запускати; рядок — чому не можна; "" — це не повна програма (кнопку не показуємо). */
  function classify(code) {
    if (!/\bint\s+main\s*\(/.test(code)) return "";
    for (var i = 0; i < BLOCKERS.length; i++) if (BLOCKERS[i][0].test(code)) return BLOCKERS[i][1];
    if (!/#\s*include\s*</.test(code)) return "";                       // фрагмент без заголовків
    if (/^\s*(\.\.\.|\/\*\s*\.\.\.\s*\*\/)\s*$/m.test(code)) return "";  // «...» — скорочений приклад
    return null;
  }
  EDC.classifyC = classify;

  // =====================================================================
  // Інтерфейс: редактор + термінал
  // =====================================================================
  function trapText(trap) {
    if (trap === "output") return "Забагато виводу (понад 1 МБ) — програму зупинено. Можливо, нескінченний цикл з printf?";
    var t = String(trap);
    if (/out of bounds/i.test(t)) return "Звернення до пам'яті поза межами (на ПК це був би Segmentation fault). " +
      "Часто причина — нескінченна рекурсія (переповнення стеку) або вихід за межі масиву.";
    if (/divide by zero|division by zero/i.test(t)) return "Цілочисельне ділення на нуль (на ПК — Floating point exception).";
    if (/integer overflow/i.test(t)) return "Переповнення при цілочисельному діленні (INT_MIN / -1).";
    if (/unreachable/i.test(t)) return "Програма аварійно зупинилась: abort() або assert не виконався (на ПК — Aborted).";
    if (/call stack|stack size/i.test(t)) return "Переповнення стеку: нескінченна або надто глибока рекурсія (на ПК це був би Segmentation fault).";
    return "Помилка виконання: " + t;
  }

  function firstErrorLine(diag) {
    var m = /main\.c:(\d+):\d+: (?:fatal )?error/.exec(diag);
    return m ? +m[1] : 0;
  }

  /** Вставити діагностику clang з підсвіткою error/warning/note (без innerHTML). */
  function appendDiag(out, text, onLine) {
    text.replace(/\n+$/, "").split("\n").forEach(function (line) {
      var cls = "runner-diag";
      if (/: (fatal )?error:|^wasm-ld: error/.test(line)) cls += " runner-diag-err";
      else if (/: warning:/.test(line)) cls += " runner-diag-warn";
      else if (/: note:/.test(line)) cls += " runner-diag-note";
      var m = /^main\.c:(\d+):(\d+):/.exec(line);
      var row = h("span", { class: cls });
      if (m && onLine) {
        row.appendChild(h("button", { type: "button", class: "runner-lineref", title: "Перейти до рядка " + m[1],
          onclick: function () { onLine(+m[1]); } }, "рядок " + m[1]));
        row.appendChild(document.createTextNode(" " + line.slice(m[0].length).replace(/^\s*/, "") + "\n"));
      } else {
        row.appendChild(document.createTextNode(line + "\n"));
      }
      out.appendChild(row);
    });
  }

  function autoHeight(ta, maxLines) {
    ta.style.height = "auto";
    var lh = parseFloat(getComputedStyle(ta).lineHeight) || 21;
    var max = lh * (maxLines || 30) + 24;
    ta.style.height = Math.min(ta.scrollHeight + 2, max) + "px";
  }

  function setupEditor(ta, onRun) {
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Tab" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        var s = ta.selectionStart, en = ta.selectionEnd, v = ta.value;
        if (e.shiftKey) {
          var ls = v.lastIndexOf("\n", s - 1) + 1;
          var m = /^ {1,4}/.exec(v.slice(ls));
          if (m) { ta.setRangeText("", ls, ls + m[0].length, "end"); ta.setSelectionRange(Math.max(ls, s - m[0].length), Math.max(ls, en - m[0].length)); }
        } else {
          ta.setRangeText("    ", s, en, "end");
        }
        e.preventDefault();
        ta.dispatchEvent(new Event("input"));
      } else if (e.key === "Escape") {
        ta.blur();          // щоб клавіатурою можна було вийти з поля, де Tab зайнятий
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        onRun();
      }
    });
  }

  function gotoLine(ta, n) {
    var lines = ta.value.split("\n");
    var start = 0;
    for (var i = 0; i < n - 1 && i < lines.length; i++) start += lines[i].length + 1;
    ta.focus();
    ta.setSelectionRange(start, start + (lines[n - 1] || "").length);
    var lh = parseFloat(getComputedStyle(ta).lineHeight) || 21;
    ta.scrollTop = Math.max(0, (n - 4) * lh);
  }

  /**
   * Редактор з кнопками і терміналом.
   * opts: {code, stdin (рядок або undefined — тоді поле не показується), title, onClose, onChange, maxLines, extraButtons}
   */
  function runnerUI(container, opts) {
    opts = opts || {};
    var original = opts.code || "";
    var id = "runner-" + (++seq);
    var ta = h("textarea", { class: "runner-code", id: id + "-code", spellcheck: "false", autocapitalize: "off",
      autocomplete: "off", wrap: "off", "aria-label": "Код програми на C (Tab — відступ, Esc — вийти з поля, Ctrl+Enter — запустити)" });
    ta.value = original;
    var stdin = null;
    if (opts.stdin !== undefined) {
      stdin = h("textarea", { class: "runner-stdin", id: id + "-stdin", rows: "2", spellcheck: "false",
        placeholder: "Те, що програма прочитає через scanf / getchar / fgets(stdin)" });
      stdin.value = opts.stdin || "";
    }
    var runBtn = h("button", { type: "button", class: "btn primary runner-run" }, "▶ Запустити");
    var stopBtn = h("button", { type: "button", class: "btn runner-stop", disabled: true }, "■ Зупинити");
    var resetBtn = h("button", { type: "button", class: "btn runner-reset" }, "Скинути код");
    var status = h("span", { class: "runner-status", role: "status", "aria-live": "polite" });
    var bar = h("div", { class: "bar runner-bar", hidden: true, role: "progressbar", "aria-label": "Завантаження компілятора",
      "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": "0" }, h("i"));
    var out = h("div", { class: "w-term runner-out", tabindex: "0", "aria-label": "Вивід програми", "aria-live": "polite" });
    out.appendChild(h("span", { class: "runner-sys" }, "Натисни «Запустити»: код скомпілює clang прямо у браузері (WebAssembly) і виконає тут."));

    var buttons = h("div", { class: "runner-buttons" }, runBtn, stopBtn, resetBtn);
    (opts.extraButtons || []).forEach(function (b) { buttons.appendChild(b); });
    if (opts.onClose) buttons.appendChild(h("button", { type: "button", class: "btn runner-close", onclick: opts.onClose }, "Закрити"));

    var root = h("div", { class: "runner" },
      opts.title ? h("div", { class: "runner-head" }, opts.title) : null,
      h("label", { class: "runner-label", for: id + "-code" }, "Код (можна редагувати)"),
      ta,
      stdin ? h("label", { class: "runner-label", for: id + "-stdin" }, "Вхідні дані (stdin)") : null,
      stdin,
      buttons,
      h("div", { class: "runner-statusrow" }, status, bar),
      out);
    container.appendChild(root);
    setupEditor(ta, function () { run(); });
    ta.addEventListener("input", function () { autoHeight(ta, opts.maxLines); if (opts.onChange) opts.onChange(ta.value); });
    requestAnimationFrame(function () { autoHeight(ta, opts.maxLines); });

    function sys(text, cls) { out.appendChild(h("span", { class: "runner-sys" + (cls ? " " + cls : "") }, text)); }
    function scrollOut() { out.scrollTop = out.scrollHeight; }
    var running = false;

    function setBusy(b) {
      running = b;
      stopBtn.disabled = !b;
      runBtn.textContent = b ? "▶ Запустити знову" : "▶ Запустити";
    }

    function onProgress(loaded, total, cached) {
      if (cached) { status.textContent = "Компілятор з кешу браузера…"; return; }
      var pct = total ? Math.min(100, Math.round(100 * loaded / total)) : 0;
      bar.hidden = false;
      bar.firstChild.style.width = pct + "%";
      bar.setAttribute("aria-valuenow", String(pct));
      status.textContent = "Завантаження компілятора: " + (loaded / 1048576).toFixed(1) + " з ~" +
        (total ? (total / 1048576).toFixed(0) : TOTAL_MB) + " МБ (лише перший раз)";
    }

    function run() {
      var code = ta.value;
      out.textContent = "";
      setBusy(true);
      var firstLoad = !EDC.compilerLoaded();
      if (firstLoad) sys("Перший запуск: завантажую компілятор clang (~" + TOTAL_MB + " МБ, один раз — далі з кешу браузера)…\n");
      var t0 = Date.now();
      var gotOutput = false;
      return runC(code, {
        stdin: stdin ? stdin.value : "",
        onProgress: onProgress,
        onStatus: function (s) {
          if (s === "compile") { bar.hidden = true; status.textContent = "Компіляція (clang -std=c11 -Wall -Wextra)…"; }
          if (s === "run") { status.textContent = "Програма виконується… (зупинити — «Зупинити», ліміт 10 с)"; }
        },
        onWarnings: function (w) { appendDiag(out, w, function (n) { gotoLine(ta, n); }); sys("\n"); },
        onOut: function (t) {
          gotOutput = true;
          var last = out.lastChild;
          if (last && last.nodeType === 3) last.appendData(t); else out.appendChild(document.createTextNode(t));
          scrollOut();
        },
        onErr: function (t) { gotOutput = true; out.appendChild(h("span", { class: "runner-err" }, t)); scrollOut(); }
      }).then(function (r) {
        setBusy(false);
        bar.hidden = true;
        if (firstLoad) { var s = out.firstChild; if (s && s.className === "runner-sys") out.removeChild(s); }
        if (r.compileErrors) {
          appendDiag(out, r.compileErrors, function (n) { gotoLine(ta, n); });
          var ln = firstErrorLine(r.compileErrors);
          sys("\nПомилка компіляції — програму не запущено." + (ln ? " Почни з першої помилки: рядок " + ln + "." : ""), "runner-bad");
          status.textContent = "Помилка компіляції";
        } else if (r.stopped) {
          sys((gotOutput ? "\n" : "") + "■ Зупинено.", "runner-bad");
          status.textContent = "Зупинено";
        } else if (r.timedOut) {
          sys((gotOutput ? "\n" : "") + "⏱ Програма працює довше 10 с — зупинено. Нескінченний цикл?", "runner-bad");
          status.textContent = "Перевищено ліміт часу";
        } else if (r.trap) {
          sys((gotOutput ? "\n" : "") + trapText(r.trap), "runner-bad");
          status.textContent = "Аварійне завершення";
        } else {
          var tail = out.lastChild && out.lastChild.textContent && !/\n$/.test(out.lastChild.textContent) ? "\n" : "";
          sys(tail + "— програма завершилась, код виходу " + r.exitCode + (r.exitCode !== 0 ? " (не 0 — програма повідомляє про помилку)" : "") +
            " · " + r.timeMs + " мс", r.exitCode === 0 ? "runner-good" : "runner-warnc");
          status.textContent = "Готово за " + ((Date.now() - t0) / 1000).toFixed(1) + " с";
        }
        scrollOut();
        if (opts.onResult) opts.onResult(r);
        return r;
      }, function (err) {
        setBusy(false);
        bar.hidden = true;
        out.textContent = "";
        sys(err.message, "runner-bad");
        status.textContent = "Не вдалося запустити";
      });
    }

    runBtn.addEventListener("click", function () { run(); });
    stopBtn.addEventListener("click", function () { if (running) stopC(); });
    resetBtn.addEventListener("click", function () {
      ta.value = original;
      autoHeight(ta, opts.maxLines);
      if (opts.onChange) opts.onChange(ta.value);
      ta.focus();
    });
    return {
      root: root, textarea: ta, stdin: stdin, output: out, run: run,
      getCode: function () { return ta.value; },
      setCode: function (code, asOriginal) {
        ta.value = code;
        if (asOriginal) original = code;
        autoHeight(ta, opts.maxLines);
      }
    };
  }
  EDC.runnerUI = runnerUI;

  // =====================================================================
  // Кнопки на сторінках уроків
  // =====================================================================
  function setupLessonBlocks() {
    document.querySelectorAll(".content .hl").forEach(function (box) {
      if (box.classList.contains("output") || box.closest(".runner")) return;
      var codeEl = box.querySelector("pre > code.language-c");
      if (!codeEl) return;
      var code = codeEl.textContent.replace(/\n$/, "");
      var verdict = classify(code);
      if (verdict === "") return;
      var details = box.closest("details.run-example");
      var anchor = details || box;                       // панель і примітки — після згорнутого блоку
      if (verdict) {
        var note = h("p", { class: "runner-note" }, h("strong", null, "У браузері не запуститься: "), verdict);
        anchor.parentNode.insertBefore(note, anchor.nextSibling);
        return;
      }
      var btn = h("button", { type: "button", class: "runner-btn", "aria-expanded": "false",
        title: "Скомпілювати і запустити в браузері (clang → WebAssembly)" }, "▶ Запустити");
      box.appendChild(btn);
      var copy = box.querySelector(".copy-btn");
      btn.style.right = (copy ? copy.offsetWidth + 12 : 6) + "px";
      var ui = null, panel = null;
      var buttons = [btn];
      function open() {
        if (!panel) {
          panel = h("div", { class: "runner-panel" });
          anchor.parentNode.insertBefore(panel, anchor.nextSibling);
          ui = runnerUI(panel, {
            code: code, stdin: /\b(scanf|getchar|fgets|getline|fgetc)\s*\(/.test(code) ? "" : undefined, maxLines: 24,
            title: "Пісочниця: зміни код і запусти ще раз",
            onClose: function () {
              panel.hidden = true;
              buttons.forEach(function (b) { b.setAttribute("aria-expanded", "false"); });
              buttons[buttons.length - 1].focus();
            }
          });
        }
        panel.hidden = false;
        buttons.forEach(function (b) { b.setAttribute("aria-expanded", "true"); });
        ui.run();
        panel.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
      btn.addEventListener("click", open);
      if (details) {
        // Повний код прикладу згорнутий — кнопка запуску видна й без розгортання.
        var name = (details.querySelector("summary code") || {}).textContent || "приклад";
        var quick = h("button", { type: "button", class: "btn primary runner-quick", "aria-expanded": "false" },
          "▶ Запустити " + name + " у браузері");
        buttons.push(quick);
        quick.addEventListener("click", open);
        details.parentNode.insertBefore(h("div", { class: "runner-quickrow" }, quick,
          h("span", { class: "muted" }, "clang → WebAssembly, без встановлення; вивід порівняй з «Що маєш побачити»")), details.nextSibling);
        anchor = details.nextSibling;                    // панель відкривається під рядком з кнопкою
      }
    });
  }

  // =====================================================================
  // Пісочниця (pisochnytsia.html)
  // =====================================================================
  function b64urlEncode(str) {
    var bytes = new TextEncoder().encode(str), bin = "";
    for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function b64urlDecode(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  }
  EDC.codeToHash = function (code) { return "#code=" + b64urlEncode(code); };
  function codeFromHash() {
    var m = /^#code=([A-Za-z0-9_-]*)/.exec(location.hash);
    if (!m) return null;
    try { return b64urlDecode(m[1]); } catch (e) { return null; }
  }
  var LS_KEY = "edc-sandbox-code";
  function lsGet() { try { return localStorage.getItem(LS_KEY); } catch (e) { return null; } }
  function lsSet(v) { try { localStorage.setItem(LS_KEY, v); } catch (e) { /* ок */ } }

  function setupSandbox() {
    var host = document.getElementById("edc-sandbox");
    if (!host) return;
    var examples = [];
    try { examples = JSON.parse(document.getElementById("edc-sandbox-examples").textContent); } catch (e) { examples = []; }
    host.textContent = "";
    var sel = h("select", { id: "edc-sb-example", class: "runner-select" });
    sel.appendChild(h("option", { value: "" }, "— обери приклад —"));
    examples.forEach(function (ex, i) { sel.appendChild(h("option", { value: String(i) }, ex.title)); });
    var linkBtn = h("button", { type: "button", class: "btn runner-link" }, "🔗 Посилання з кодом");
    var linkOut = h("input", { type: "text", class: "runner-linkout", readonly: true, hidden: true, "aria-label": "Посилання на цей код" });
    var linkMsg = h("span", { class: "runner-status", role: "status", "aria-live": "polite" });
    host.appendChild(h("div", { class: "runner-sbbar" },
      h("label", { for: "edc-sb-example" }, "Приклад з курсу:"), sel));
    var fromHash = codeFromHash();
    var start = fromHash !== null ? fromHash : (lsGet() || (examples[0] ? examples[0].code : "#include <stdio.h>\n\nint main(void)\n{\n    printf(\"Привіт!\\n\");\n    return 0;\n}\n"));
    var saveT = null;
    var ui = runnerUI(host, {
      code: start, stdin: "", maxLines: 32, extraButtons: [linkBtn],
      onChange: function (v) {
        clearTimeout(saveT);
        saveT = setTimeout(function () { lsSet(v); }, 300);
        linkOut.hidden = true;
      }
    });
    host.appendChild(h("div", { class: "runner-sbbar" }, linkOut, linkMsg));
    if (fromHash === null && !lsGet() && examples[0]) sel.value = "0";
    sel.addEventListener("change", function () {
      var ex = examples[+sel.value];
      if (!ex || sel.value === "") return;
      ui.setCode(ex.code, true);
      if (ui.stdin) ui.stdin.value = ex.stdin || "";
      lsSet(ex.code);
      linkOut.hidden = true;
      ui.output.textContent = "";
    });
    linkBtn.addEventListener("click", function () {
      var hash = EDC.codeToHash(ui.getCode());
      try { history.replaceState(null, "", hash); } catch (e) { location.hash = hash; }
      var url = location.href;
      linkOut.value = url;
      linkOut.hidden = false;
      linkOut.select();
      var done = function () { linkMsg.textContent = "Посилання скопійовано — код збережено в адресі сторінки."; };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done, function () { linkMsg.textContent = "Скопіюй посилання з поля."; });
      } else linkMsg.textContent = "Скопіюй посилання з поля.";
    });
    window.addEventListener("hashchange", function () {
      var c = codeFromHash();
      if (c !== null) { ui.setCode(c, true); sel.value = ""; }
    });
    EDC.sandbox = ui;
  }

  function init() {
    try { setupLessonBlocks(); } catch (e) { if (window.console) console.error(e); }
    try { setupSandbox(); } catch (e) { if (window.console) console.error(e); }
  }
  // Після site.js (його обробник DOMContentLoaded зареєстровано раніше): кнопки «Скопіювати» вже є.
  if (document.readyState === "complete") init();
  else document.addEventListener("DOMContentLoaded", init);
})();
