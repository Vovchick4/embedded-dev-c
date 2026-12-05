/* Урок 6. Покроковий виконавець циклу for: ініціалізація → умова → тіло → крок. */
(function () {
  "use strict";
  var h = EDC.h;
  var LIMIT = 50; // максимум проходів тіла, далі — зупинка «нескінченного» циклу

  var STEPS = [
    { v: "1", code: "i++", d: 1 },
    { v: "2", code: "i += 2", d: 2 },
    { v: "3", code: "i += 3", d: 3 },
    { v: "-1", code: "i--", d: -1 },
    { v: "0", code: "i += 0", d: 0 }
  ];

  var CSS =
    ".wid-loop-stepper .lp-part{border-radius:4px;padding:0 2px}" +
    ".wid-loop-stepper .lp-part.now{background:var(--accent);color:var(--surface)}" +
    ".wid-loop-stepper .lp-now{font:13px var(--mono);color:var(--accent-text);margin:6px 0 0;padding:4px 10px;border-left:3px solid var(--accent)}" +
    ".wid-loop-stepper .lp-phases{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:13px;margin:8px 0}" +
    ".wid-loop-stepper .lp-ph{padding:3px 10px;border:1px solid var(--line);border-radius:999px;background:var(--surface-2)}" +
    ".wid-loop-stepper .lp-ph.now{background:var(--accent);border-color:var(--accent);color:var(--surface);font-weight:700}" +
    ".wid-loop-stepper .lp-vars{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}" +
    ".wid-loop-stepper .lp-var{font:14px var(--mono);border:1px solid var(--line);border-radius:8px;padding:6px 12px;background:var(--bg);min-width:84px}" +
    ".wid-loop-stepper .lp-var small{display:block;font:11px var(--font);color:var(--muted)}" +
    ".wid-loop-stepper .lp-var.chg{border-color:var(--accent);background:var(--accent-soft)}" +
    ".wid-loop-stepper .lp-grid{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,2fr);gap:12px;align-items:start}" +
    "@media (max-width:700px){.wid-loop-stepper .lp-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-loop-stepper .w-term{min-height:120px;max-height:240px}" +
    ".wid-loop-stepper .lp-msg{font-size:14px;padding:8px 12px;border-radius:8px;margin:8px 0;background:var(--surface-2)}" +
    ".wid-loop-stepper .lp-msg.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
    ".wid-loop-stepper .lp-msg.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
    ".wid-loop-stepper .lp-msg.ok{background:var(--good-soft);border-left:3px solid var(--good)}" +
    ".wid-loop-stepper select,.wid-loop-stepper input[type=number]{font:14px var(--mono);padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text)}" +
    ".wid-loop-stepper input[type=number]{width:64px}";

  EDC.register("loop-stepper", "покроковий цикл for", function (body) {
    var wrap = h("div", { class: "wid-loop-stepper" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("loop-stepper", { n: 5, step: "1", cond: "<=" });
    var cfg = st.get();

    wrap.appendChild(h("p", { class: "w-hint" },
      "Натискай «Крок» і стеж за порядком: ініціалізація один раз, далі по колу умова → тіло → крок, " +
      "поки умова не стане хибною. Зміни межу n, умову або крок — спробуй i-- чи i += 0."));

    var nIn = h("input", { type: "number", min: 0, max: 12, value: cfg.n, id: "lp-n" });
    var condSel = h("select", { id: "lp-cond" }, h("option", { value: "<=" }, "i <= n"), h("option", { value: "<" }, "i < n"));
    condSel.value = cfg.cond;
    var stepSel = h("select", { id: "lp-step" }, STEPS.map(function (s) { return h("option", { value: s.v }, s.code); }));
    stepSel.value = cfg.step;
    wrap.appendChild(h("div", { class: "w-row", style: "font-size:14px" },
      h("label", { for: "lp-n" }, "межа n: "), nIn,
      h("label", { for: "lp-cond" }, "умова: "), condSel,
      h("label", { for: "lp-step" }, "крок: "), stepSel));

    var phaseNames = ["ініціалізація", "умова", "тіло", "крок"];
    var phEls = phaseNames.map(function (p) { return h("span", { class: "lp-ph" }, p); });
    var ph = h("div", { class: "lp-phases", "aria-hidden": "true" });
    phEls.forEach(function (e, i) { if (i) ph.appendChild(h("span", null, "→")); ph.appendChild(e); });
    ph.appendChild(h("span", { class: "w-hint" }, "↺ (назад до умови)"));

    var bStep = h("button", { type: "button", class: "btn primary", onclick: function () { step(); render(); } }, "Крок");
    var bRun = h("button", { type: "button", class: "btn", onclick: function () { runAll(); } }, "Виконати до кінця");
    var bReset = h("button", { type: "button", class: "btn", onclick: function () { reset(); } }, "Скинути");
    wrap.appendChild(h("div", { class: "w-row" }, bStep, bRun, bReset));
    wrap.appendChild(ph);

    var code = h("div", { class: "w-code", "aria-label": "Код на C" });
    var vars = h("div", { class: "lp-vars" });
    var nowEl = h("div", { class: "lp-now", "aria-live": "polite" });
    var msg = h("div", { class: "lp-msg" });
    var term = h("div", { class: "w-term" });
    wrap.appendChild(h("div", { class: "lp-grid" },
      h("div", null, code, nowEl, vars),
      h("div", null, h("div", { class: "w-hint", style: "margin:0 0 4px" }, "Вивід програми:"), term)));
    wrap.appendChild(msg);

    // ---- модель виконання ----
    var S;
    function n() { var v = parseInt(nIn.value, 10); if (isNaN(v)) v = 0; return Math.max(0, Math.min(12, v)); }
    function stepObj() { for (var k = 0; k < STEPS.length; k++) if (STEPS[k].v === stepSel.value) return STEPS[k]; return STEPS[0]; }
    function condTrue() { return condSel.value === "<=" ? S.i <= S.n : S.i < S.n; }
    function willNeverEnd() { return stepObj().d <= 0; }

    function reset() {
      S = { pc: "start", n: n(), sum: null, i: null, iters: 0, out: [], line: -1, part: "", note: "", changed: "", done: false, stopped: false, lastCond: null };
      st.set({ n: S.n, step: stepSel.value, cond: condSel.value });
      render();
    }

    function step() {
      if (S.done) return;
      S.changed = ""; S.note = "";
      switch (S.pc) {
        case "start":
          S.sum = 0; S.line = 1; S.part = ""; S.changed = "sum"; S.pc = "init";
          S.note = "n = " + S.n + ", sum = 0 (лічильник обнулено ДО циклу)";
          break;
        case "init":
          S.i = 1; S.line = 2; S.part = "init"; S.changed = "i"; S.pc = "cond";
          S.note = "ініціалізація виконується один раз: i = 1";
          break;
        case "cond":
          var c = condTrue();
          S.line = 2; S.part = "cond"; S.lastCond = c;
          S.note = "перевірка " + S.i + " " + condSel.value + " " + S.n + " → " + (c ? "1, заходимо в тіло" : "0, виходимо з циклу");
          S.pc = c ? "body1" : "after";
          break;
        case "body1":
          S.sum += S.i; S.line = 3; S.part = ""; S.changed = "sum"; S.pc = "body2";
          S.note = "sum += i → sum = " + S.sum;
          break;
        case "body2":
          S.out.push("i=" + S.i + " sum=" + S.sum); S.line = 4; S.part = ""; S.iters++; S.pc = "step";
          S.note = "прохід №" + S.iters + " завершено";
          if (S.iters >= LIMIT && willNeverEnd()) {
            S.stopped = true; S.done = true; S.line = 4;
            S.note = "зупинено після " + LIMIT + " проходів";
          }
          break;
        case "step":
          S.i += stepObj().d; S.line = 2; S.part = "step"; S.changed = "i"; S.pc = "cond";
          S.note = "крок " + stepObj().code + " → i = " + S.i;
          break;
        case "after":
          S.out.push("сума = " + S.sum); S.line = 6; S.part = ""; S.pc = "end"; S.done = true; S.i = null;
          S.note = "цикл завершено, змінна i більше не існує";
          break;
      }
    }

    function runAll() {
      var guard = 0;
      while (!S.done && guard++ < 1000) step();
      render();
    }

    function render() {
      var stp = stepObj();
      var cond = "i " + condSel.value + " n";
      var lines = [
        ["int n = " + S.n + ";"],
        ["int sum = 0;"],
        null, // for
        ["    sum += i;"],
        ["    printf(\"i=%d sum=%d\\n\", i, sum);"],
        ["}"],
        ["printf(\"сума = %d\\n\", sum);"]
      ];
      code.innerHTML = "";
      lines.forEach(function (l, idx) {
        var cls = "ln" + (idx === S.line ? " cur" : "") + (idx === 0 && S.line === 1 ? " cur" : "");
        var el;
        if (idx === 2) {
          var part = function (name, txt) { return h("span", { class: "lp-part" + (S.line === 2 && S.part === name ? " now" : ""), "data-part": name }, txt); };
          el = h("span", { class: cls }, "for (", part("init", "int i = 1"), "; ", part("cond", cond), "; ", part("step", stp.code), ") {");
        } else el = h("span", { class: cls }, l[0]);
        code.appendChild(el);
      });
      nowEl.textContent = S.note ? "Зараз: " + S.note : "";
      nowEl.hidden = !S.note;
      phEls.forEach(function (e, k) {
        var now = (k === 0 && S.part === "init") || (k === 1 && S.part === "cond") || (k === 2 && (S.line === 3 || S.line === 4)) || (k === 3 && S.part === "step");
        e.classList.toggle("now", now);
      });
      vars.innerHTML = "";
      function v(name, val, extra) {
        vars.appendChild(h("div", { class: "lp-var" + (S.changed === name ? " chg" : ""), "data-var": name },
          h("small", null, extra || "змінна"), name + " = " + (val === null ? "—" : val)));
      }
      v("n", S.n, "межа");
      v("sum", S.sum, "сума");
      v("i", S.i === null ? null : S.i, S.i === null ? (S.pc === "end" ? "поза циклом не існує" : "ще не створена") : "лічильник");
      vars.appendChild(h("div", { class: "lp-var", "data-var": "iters" }, h("small", null, "проходів тіла"), String(S.iters)));
      term.textContent = S.out.join("\n");
      term.scrollTop = term.scrollHeight;

      msg.className = "lp-msg";
      if (S.stopped) {
        msg.className = "lp-msg bad";
        msg.textContent = "Нескінченний цикл! З кроком " + stp.code + " i " + (stp.d === 0 ? "не змінюється" : "лише зменшується") +
          ", тому умова " + cond + " ніколи не стане хибною. Симулятор зупинився після " + LIMIT +
          " проходів; справжня програма «зависла» б (у терміналі — Ctrl+C). " +
          (stp.d < 0 ? "Насправді i колись дійде до мінімуму int, і переповнення знакового int — це невизначена поведінка (UB)." : "");
      } else if (S.done) {
        msg.className = "lp-msg ok";
        msg.textContent = S.iters === 0
          ? "Умова хибна одразу (" + "1 " + condSel.value + " " + S.n + " → 0) — тіло не виконалось жодного разу, sum = 0."
          : "Готово: тіло виконалось " + S.iters + " раз(и), sum = " + S.sum + ". " +
            (condSel.value === "<" && stp.d === 1 ? "З умовою i < n останнє значення n не врахувалось — порівняй з i <= n (помилка на одиницю)." : "");
      } else if (willNeverEnd()) {
        msg.className = "lp-msg warn";
        msg.textContent = "Увага: з кроком " + stp.code + " умова " + cond + " ніколи не стане хибною (якщо цикл узагалі почнеться). Натисни «Виконати до кінця» — симулятор зупиниться після " + LIMIT + " проходів.";
      } else {
        msg.textContent = S.pc === "start" ? "Натисни «Крок», щоб почати." : "Наступна дія: " +
          ({ init: "ініціалізація", cond: "перевірка умови", body1: "тіло: sum += i", body2: "тіло: printf", step: "крок " + stp.code, after: "printf після циклу" })[S.pc] + ".";
      }
      bStep.disabled = S.done; bRun.disabled = S.done;
    }

    [nIn, condSel, stepSel].forEach(function (el) { el.addEventListener("change", reset); });
    reset();
  });
})();
