/* Урок 10. malloc і free: купа як смуга байтів, фрагментація, витік, подвійний free, use-after-free. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";

  var CSS =
    ".wid-heap-sim .hs-stage{position:relative}" +
    ".wid-heap-sim .hs-stack{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 26px}" +
    ".wid-heap-sim .hs-var{font:13px var(--mono);border:1px solid var(--line);border-radius:8px;padding:5px 8px;background:var(--surface-2);min-width:92px}" +
    ".wid-heap-sim .hs-var small{display:block;font:11px var(--font);color:var(--muted)}" +
    ".wid-heap-sim .hs-var.live{border-color:var(--accent)}" +
    ".wid-heap-sim .hs-var.dang{border-color:var(--bad);background:var(--bad-soft)}" +
    ".wid-heap-sim .hs-heap{display:grid;grid-template-columns:repeat(16,minmax(16px,1fr));gap:2px;font:11px var(--mono)}" +
    ".wid-heap-sim .hs-c{height:30px;border:1px solid var(--line);border-radius:4px;background:var(--bg);display:flex;align-items:center;justify-content:center;color:var(--muted)}" +
    ".wid-heap-sim .hs-c.used{background:var(--accent-soft);border-color:var(--accent);color:var(--accent-text);font-weight:700}" +
    ".wid-heap-sim .hs-c.used{font-weight:400;opacity:.9}" +
    ".wid-heap-sim .hs-c.start{border-left:3px solid var(--accent);font-weight:700;opacity:1}" +
    ".wid-heap-sim .hs-c.orphan.start{border-left-color:var(--bad)}" +
    ".wid-heap-sim .hs-c.orphan{background:var(--bad-soft);border-color:var(--bad);color:var(--bad);font-weight:700}" +
    ".wid-heap-sim .hs-c.big{box-shadow:inset 0 -3px 0 var(--good)}" +
    ".wid-heap-sim svg.hs-arrows{position:absolute;left:0;top:0;pointer-events:none;overflow:visible}" +
    ".wid-heap-sim .hs-ctrl{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}" +
    ".wid-heap-sim .hs-ctrl select,.wid-heap-sim .hs-ctrl input{font:14px var(--mono)}" +
    ".wid-heap-sim .hs-ctrl input[type=number]{width:4.5em}" +
    ".wid-heap-sim .hs-stats{font-size:14px;margin:8px 0}" +
    ".wid-heap-sim .hs-stats b{font-family:var(--mono)}" +
    ".wid-heap-sim .hs-msg{margin:8px 0;padding:8px 12px;border-radius:8px;font-size:14px;background:var(--surface-2);white-space:pre-wrap}" +
    ".wid-heap-sim .hs-msg.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
    ".wid-heap-sim .hs-msg.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
    ".wid-heap-sim .hs-msg.ok{background:var(--good-soft);border-left:3px solid var(--good)}" +
    ".wid-heap-sim .w-term{min-height:90px;max-height:200px;font-size:13px}" +
    ".wid-heap-sim details{margin-top:10px;font-size:14px}";

  var SIZE = 64, BASE = 0x4c0;
  var VARS = ["a", "b", "c", "d", "e"];
  function hex(off) { return "0x" + (BASE + off).toString(16); }

  EDC.register("heap-sim", "купа: malloc, free, realloc і фрагментація", function (body) {
    var wrap = h("div", { class: "wid-heap-sim" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));

    // блоки купи: {id, off, size, owner|null}; змінні: name -> {id|null, off|null, freed:bool}
    var blocks, vars, nextId, log;
    function reset() {
      blocks = []; nextId = 1; log = [];
      vars = {};
      VARS.forEach(function (v) { vars[v] = { id: null, off: null, freed: false }; });
    }
    reset();

    wrap.appendChild(h("p", { class: "w-hint" },
      "Купа тут — 64 байти (одна комірка = 1 байт). Обери змінну-вказівник, розмір і натискай malloc/free/realloc. " +
      "Спробуй: зайняти всю купу, звільнити блоки через один і попросити malloc більший за найбільшу «дірку». " +
      "Потім навмисно помились: free двічі, запис після free, malloc у змінну, що вже тримає блок."));

    var varSel = h("select", { id: "hs-var", "aria-label": "Змінна-вказівник" });
    VARS.forEach(function (v) { varSel.appendChild(h("option", { value: v }, v)); });
    var nIn = h("input", { type: "number", id: "hs-n", min: 1, max: 64, value: 16, "aria-label": "Розмір у байтах" });

    function getN() {
      var n = parseInt(nIn.value, 10);
      if (!(n >= 1)) n = 1;
      if (n > 999) n = 999;
      nIn.value = n;
      return n;
    }

    wrap.appendChild(h("div", { class: "hs-ctrl" },
      h("label", { for: "hs-var" }, "uint8_t *"), varSel,
      h("label", { for: "hs-n" }, "N ="), nIn));
    wrap.appendChild(h("div", { class: "hs-ctrl" },
      h("button", { type: "button", class: "btn primary", "data-act": "malloc", onclick: function () { doMalloc(varSel.value, getN()); } }, "v = malloc(N)"),
      h("button", { type: "button", class: "btn", "data-act": "free", onclick: function () { doFree(varSel.value); } }, "free(v)"),
      h("button", { type: "button", class: "btn", "data-act": "realloc", onclick: function () { doRealloc(varSel.value, getN()); } }, "tmp = realloc(v, N)"),
      h("button", { type: "button", class: "btn", "data-act": "write", onclick: function () { doWrite(varSel.value); } }, "v[0] = 42"),
      h("button", { type: "button", class: "btn", "data-act": "null", onclick: function () { doNull(varSel.value); } }, "v = NULL")));
    wrap.appendChild(h("div", { class: "hs-ctrl" },
      h("button", { type: "button", class: "btn", "data-act": "frag", onclick: scenario }, "Сценарій «фрагментація»"),
      h("button", { type: "button", class: "btn", "data-act": "reset", onclick: function () { reset(); say("", ""); render(); } }, "Очистити все")));

    var stage = h("div", { class: "hs-stage" });
    var stackLbl = h("div", { class: "w-hint" }, "Стек (локальні змінні-вказівники):");
    var stackBox = h("div", { class: "hs-stack" });
    var heapLbl = h("div", { class: "w-hint" }, "Купа (heap), адреси " + hex(0) + "…" + hex(SIZE - 1) + ":");
    var heap = h("div", { class: "hs-heap", role: "img" });
    var svg = document.createElementNS(SVGNS, "svg");
    svg.setAttribute("class", "hs-arrows");
    svg.setAttribute("aria-hidden", "true");
    stage.appendChild(stackLbl); stage.appendChild(stackBox); stage.appendChild(heapLbl); stage.appendChild(heap); stage.appendChild(svg);
    wrap.appendChild(stage);

    var stats = h("div", { class: "hs-stats", "aria-live": "polite" });
    var msg = h("div", { class: "hs-msg", "aria-live": "polite", hidden: true });
    var term = h("div", { class: "w-term", "aria-label": "Код C, який ти «виконав»" });
    wrap.appendChild(stats);
    wrap.appendChild(msg);
    wrap.appendChild(term);
    wrap.appendChild(h("details", null, h("summary", null, "Чому на мікроконтролері уникають malloc у циклі"),
      h("p", null, "Ти щойно бачив фрагментацію: вільних байтів достатньо, а суцільного шматка немає — malloc повертає NULL. " +
        "На STM32 купа — кілька десятків КБ, а прошивка працює тижнями: після тисяч malloc/free різного розміру це станеться напевно, " +
        "і саме в польоті. До того ж час пошуку вільного шматка щоразу різний, а цикл стабілізації має вкластися в сотні мікросекунд."),
      h("p", null, "Тому в прошивці — статичні буфери (static uint8_t rx_buffer[256];) і пули однакових комірок; " +
        "malloc допустимий хіба що один раз при старті. Ця модель спрощена: справжній malloc додає службові заголовки " +
        "і вирівнює блоки (на 64-бітному Linux — на 16 байтів), а ASan ще й притримує звільнену пам'ять, щоб ловити use-after-free.")));

    function say(text, kind) { msg.textContent = text; msg.className = "hs-msg" + (kind ? " " + kind : ""); msg.hidden = !text; }
    function c(line) {
      var k = line.indexOf("//");
      if (k > 0) { var code = line.slice(0, k).replace(/\s+$/, ""); while (code.length < 26) code += " "; line = code + " " + line.slice(k); }
      log.push(line); if (log.length > 40) log.shift();
    }

    function freeRuns() {
      var used = new Array(SIZE).fill(false);
      blocks.forEach(function (b) { for (var i = 0; i < b.size; i++) used[b.off + i] = true; });
      var runs = [], s = -1;
      for (var i = 0; i <= SIZE; i++) {
        if (i < SIZE && !used[i]) { if (s < 0) s = i; }
        else if (s >= 0) { runs.push({ off: s, size: i - s }); s = -1; }
      }
      return runs;
    }
    function largest() { return freeRuns().reduce(function (m, r) { return Math.max(m, r.size); }, 0); }
    function totalFree() { return freeRuns().reduce(function (m, r) { return m + r.size; }, 0); }
    function firstFit(n) { var r = freeRuns().filter(function (x) { return x.size >= n; })[0]; return r ? r.off : -1; }
    function blockById(id) { return blocks.filter(function (b) { return b.id === id; })[0] || null; }
    function blockAt(off) { return blocks.filter(function (b) { return off >= b.off && off < b.off + b.size; })[0] || null; }

    function orphanCheck(b) {
      // чи ще хтось вказує на блок
      var still = VARS.some(function (v) { return vars[v].id === b.id && !vars[v].freed; });
      if (!still) b.owner = null;
      return !still;
    }

    function doMalloc(v, n, quiet) {
      var off = firstFit(n);
      var old = vars[v];
      var oldBlock = old.id !== null && !old.freed ? blockById(old.id) : null;
      if (off < 0) {
        c(v + " = malloc(" + n + ");      // " + v + " = NULL !");
        vars[v] = { id: null, off: null, freed: false };
        var lost = oldBlock && orphanCheck(oldBlock);
        if (!quiet) say("malloc(" + n + ") повернув NULL: вільно всього " + totalFree() + " Б, але найбільший суцільний шматок — " + largest() +
          " Б. Це і є фрагментація. Тому результат malloc завжди перевіряють: if (" + v + " == NULL) { ... }" +
          (lost ? "\nДо того ж старий блок " + v + " тепер нікому не належить — витік!" : ""), "bad");
        render(); return;
      }
      var b = { id: nextId++, off: off, size: n, owner: v };
      blocks.push(b);
      vars[v] = { id: b.id, off: off, freed: false };
      c(v + " = malloc(" + n + ");      // " + v + " = " + hex(off));
      if (oldBlock && orphanCheck(oldBlock)) {
        say("Витік пам'яті! " + v + " вказував на блок " + oldBlock.size + " Б за адресою " + hex(oldBlock.off) +
          ", а ти перезаписав вказівник. Тепер на той блок ніхто не вказує — free для нього вже не викликати, він «осиротів» (червоний) до кінця програми.\n" +
          "LeakSanitizer при виході: Direct leak of " + oldBlock.size + " byte(s) in 1 object(s) allocated from: ... main", "bad");
      } else if (!quiet) {
        say("malloc(" + n + ") знайшов перший вільний шматок потрібного розміру (first fit) і повернув адресу " + hex(off) + ". Вміст — сміття, доки не запишеш.", "ok");
      }
      render();
    }

    function doFree(v) {
      var x = vars[v];
      if (x.id === null && !x.freed) {
        c("free(" + v + ");               // " + v + " == NULL");
        say("free(NULL) нічого не робить — це безпечно. Саме тому після free пишуть " + v + " = NULL.", "ok");
        render(); return;
      }
      if (x.freed) {
        c("free(" + v + ");               // ПОДВІЙНИЙ free!");
        say("Так робити не можна: блок за адресою " + hex(x.off) + " уже звільнено. Подвійний free псує внутрішні списки купи — " +
          "програма може впасти значно пізніше і в іншому місці.\nASan: ERROR: AddressSanitizer: attempting double-free on " + hex(x.off) +
          "\nЗахист: одразу після free(" + v + ") пиши " + v + " = NULL;", "bad");
        render(); return;
      }
      var b = blockById(x.id);
      blocks = blocks.filter(function (q) { return q.id !== x.id; });
      VARS.forEach(function (w) { if (vars[w].id === x.id) vars[w].freed = true; });
      c("free(" + v + ");               // " + b.size + " Б повернуто в купу");
      say("Блок звільнено, але " + v + " досі містить стару адресу " + hex(x.off) + " — це висячий вказівник (червона рамка). " +
        "Натисни «v = NULL», щоб випадково ним не скористатися.", "warn");
      render();
    }

    function doNull(v) {
      var x = vars[v];
      var b = x.id !== null && !x.freed ? blockById(x.id) : null;
      vars[v] = { id: null, off: null, freed: false };
      c(v + " = NULL;");
      if (b && orphanCheck(b)) say("Блок " + b.size + " Б не звільнено, а вказівник обнулено — витік! Спершу free(" + v + "), потім " + v + " = NULL.", "bad");
      else say(v + " тепер NULL. Розіменовувати не можна, але free(" + v + ") безпечний.", "ok");
      render();
    }

    function doWrite(v) {
      var x = vars[v];
      if (x.id === null && !x.freed) {
        c(v + "[0] = 42;            // " + v + " == NULL → Segmentation fault");
        say("Розіменування NULL: на ПК — Segmentation fault, на мікроконтролері — HardFault. Перевіряй вказівник перед використанням.", "bad");
        render(); return;
      }
      if (x.freed) {
        var other = blockAt(x.off);
        c(v + "[0] = 42;            // use-after-free!");
        say("Так робити не можна — ASan повідомить heap-use-after-free: пам'ять за адресою " + hex(x.off) + " уже звільнена.\n" +
          "ERROR: AddressSanitizer: heap-use-after-free ... WRITE of size 1" +
          (other ? "\nБез ASan стало б ще гірше: ці байти вже видано блоку " + (other.owner || "?") + ", і запис тихо зіпсує чужі дані." :
            "\nБез ASan програма часто «працює» — до першого malloc, який віддасть ці байти комусь іншому."), "bad");
        render(); return;
      }
      c(v + "[0] = 42;            // ок, " + hex(x.off) + " належить " + v);
      say("Запис у власний блок — усе правильно.", "ok");
      render();
    }

    function doRealloc(v, n) {
      var x = vars[v];
      if (x.freed) {
        c("tmp = realloc(" + v + ", " + n + ");  // " + v + " уже звільнено!");
        say("Так робити не можна: realloc висячого вказівника — невизначена поведінка (ASan повідомить про помилку). Спершу " + v + " = NULL.", "bad");
        render(); return;
      }
      if (x.id === null) { // realloc(NULL, n) == malloc(n)
        c("// realloc(NULL, n) працює як malloc(n)");
        doMalloc(v, n); return;
      }
      var b = blockById(x.id);
      if (n <= b.size) {
        b.size = n;
        c("tmp = realloc(" + v + ", " + n + ");  // tmp = " + hex(b.off) + " (зменшено на місці)");
        c(v + " = tmp;");
        say("Блок зменшено на місці — адреса не змінилася.", "ok"); render(); return;
      }
      // чи можна вирости на місці
      var after = b.off + b.size, free = 0;
      while (after + free < SIZE && !blockAt(after + free)) free++;
      if (b.size + free >= n) {
        b.size = n;
        c("tmp = realloc(" + v + ", " + n + ");  // tmp = " + hex(b.off) + " (виріс на місці)");
        c(v + " = tmp;");
        say("Одразу за блоком було вільно — realloc розширив його на місці, адреса та сама.", "ok"); render(); return;
      }
      // перенести: шукаємо місце без старого блоку
      var saved = blocks;
      blocks = blocks.filter(function (q) { return q.id !== b.id; });
      var off = firstFit(n);
      blocks = saved;
      if (off < 0) {
        c("tmp = realloc(" + v + ", " + n + ");  // tmp = NULL");
        c("if (tmp == NULL) { /* " + v + " досі цілий */ }");
        say("realloc повернув NULL — суцільного шматка на " + n + " Б немає. Старий блок " + v + " живий і на місці. " +
          "Ось навіщо результат пишуть у tmp: з " + v + " = realloc(" + v + ", …) старий вказівник втратився б — витік.", "warn");
        render(); return;
      }
      var oldOff = b.off;
      b.off = off; b.size = n;
      VARS.forEach(function (w) {
        if (vars[w].id === b.id) {
          if (w === v) vars[w] = { id: b.id, off: off, freed: false };
          else vars[w] = { id: null, off: vars[w].off, freed: true }; // інші копії старої адреси — висячі
        }
      });
      c("tmp = realloc(" + v + ", " + n + ");  // tmp = " + hex(off) + " (перенесено з " + hex(oldOff) + ")");
      c(v + " = tmp;");
      say("Поруч місця не було, тому realloc виділив новий шматок, скопіював дані і звільнив старий. Адреса змінилася: " +
        hex(oldOff) + " → " + hex(off) + ". Усі інші вказівники на стару адресу тепер висячі.", "warn");
      render();
    }

    function scenario() {
      reset();
      [["a", 16], ["b", 8], ["c", 16], ["d", 8], ["e", 16]].forEach(function (p) { doMalloc(p[0], p[1], true); });
      doFree("b"); doNull("b"); doFree("d"); doNull("d");
      nIn.value = largest() + 1;
      varSel.value = "b";
      say("Купу заповнили, потім звільнили b і d. Вільно " + totalFree() + " Б, але шматками по " + largest() +
        ". Тепер натисни malloc з N = " + (largest() + 1) + " — побачиш NULL.", "warn");
      render();
    }

    function render() {
      // стек
      stackBox.innerHTML = "";
      VARS.forEach(function (v) {
        var x = vars[v], cls = "hs-var", val, note;
        if (x.freed) { cls += " dang"; val = hex(x.off); note = "висячий!"; }
        else if (x.id !== null) { cls += " live"; var b = blockById(x.id); val = hex(x.off); note = b.size + " Б"; }
        else { val = "NULL"; note = "нікуди"; }
        stackBox.appendChild(h("div", { class: cls, "data-var": v }, "uint8_t *" + v + " = " + val, h("small", null, note)));
      });
      // купа
      heap.innerHTML = "";
      var big = largest(), runs = freeRuns(), bigRun = runs.filter(function (r) { return r.size === big; })[0];
      for (var i = 0; i < SIZE; i++) {
        var b = blockAt(i), cls = "hs-c", txt = "";
        if (b) {
          cls += b.owner ? " used" : " orphan";
          txt = b.owner || "?";
          if (i === b.off) cls += " start";
        } else if (bigRun && big > 0 && i >= bigRun.off && i < bigRun.off + big) cls += " big";
        heap.appendChild(h("div", { class: cls, "data-i": i, title: hex(i) + (b ? " — блок " + (b.owner || "без власника") : " — вільно") }, txt));
      }
      var tf = totalFree();
      heap.setAttribute("aria-label", "Купа: зайнято " + (SIZE - tf) + " з " + SIZE + " байтів, найбільший вільний шматок " + big);
      stats.innerHTML = "";
      stats.appendChild(h("span", null, "Вільно всього: ", h("b", { "data-out": "free" }, tf + " Б"),
        " · найбільший суцільний шматок: ", h("b", { "data-out": "largest" }, big + " Б"),
        " (зелена смужка) → malloc(" + (big + 1) + ") поверне NULL" +
        (blocks.some(function (q) { return !q.owner; }) ? " · " : ""),
        blocks.some(function (q) { return !q.owner; }) ? h("b", { class: "w-bad" }, "є витік") : null));
      term.textContent = log.length ? log.join("\n") : "// тут з'являтиметься код C, який відповідає твоїм діям";
      term.scrollTop = term.scrollHeight;
      drawArrows();
    }

    function drawArrows() {
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var sr = stage.getBoundingClientRect();
      if (!sr.width) return;
      svg.setAttribute("width", sr.width); svg.setAttribute("height", sr.height);
      var defs = document.createElementNS(SVGNS, "defs");
      defs.innerHTML = '<marker id="hs-ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
        '<path d="M0,0 L10,5 L0,10 z" style="fill:var(--accent)"/></marker>' +
        '<marker id="hs-ahb" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">' +
        '<path d="M0,0 L10,5 L0,10 z" style="fill:var(--bad)"/></marker>';
      svg.appendChild(defs);
      VARS.forEach(function (v) {
        var x = vars[v];
        if (x.off === null) return;
        var vb = stackBox.querySelector('[data-var="' + v + '"]');
        var cell = heap.querySelector('[data-i="' + x.off + '"]');
        if (!vb || !cell) return;
        var a = vb.getBoundingClientRect(), b = cell.getBoundingClientRect();
        var x1 = a.left + a.width / 2 - sr.left, y1 = a.bottom - sr.top;
        var x2 = b.left + b.width / 2 - sr.left, y2 = b.top - sr.top - 1;
        var p = document.createElementNS(SVGNS, "path");
        p.setAttribute("d", "M" + x1 + "," + y1 + " C" + x1 + "," + (y1 + 30) + " " + x2 + "," + (y2 - 30) + " " + x2 + "," + y2);
        p.setAttribute("style", "fill:none;stroke-width:1.6;stroke:" + (x.freed ? "var(--bad);stroke-dasharray:4 3" : "var(--accent)"));
        p.setAttribute("marker-end", x.freed ? "url(#hs-ahb)" : "url(#hs-ah)");
        svg.appendChild(p);
      });
    }

    var rt = null;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(drawArrows, 80); });
    render();
    // після першого компонування (шрифти, ширина)
    setTimeout(drawArrows, 50);
  });
})();
