/* Віджет теми 2, урок 2: лінійний пошук, мінімум і максимум — покроково. */
(function () {
  "use strict";
  var h = EDC.h;

  var DATA = {
    altitude: { label: "altitude[] — висота, м", unit: " м", v: [0, 12, 35, 61, 88, 104, 120, 118, 121, 95, 60, 22, 0] },
    battery: { label: "battery[] — заряд, %", unit: "%", v: [100, 98, 95, 91, 87, 84, 80, 77, 73, 70, 66, 63, 61] }
  };

  /* core:begin — генератор кроків: кожен крок = одне порівняння з даними, як у функціях example.c */
  function makeTrace(algo, d, arg) {
    var n = d.length, tr = [], i, best, cnt = 0;
    if (algo === "first_above" || algo === "find_value") {
      for (i = 0; i < n; i++) {
        var hit = algo === "first_above" ? d[i] > arg : d[i] === arg;
        tr.push({ i: i, line: 3, cmp: tr.length + 1, hit: hit, best: -1 });
        if (hit) { tr.push({ i: i, line: 4, cmp: tr.length, done: true, result: i, best: -1 }); return tr; }
      }
      tr.push({ i: -1, line: 7, cmp: tr.length, done: true, result: -1, best: -1 });
      return tr;
    }
    if (algo === "max" || algo === "min") {
      best = 0;
      tr.push({ i: 0, line: 2, cmp: 0, best: 0, hit: false });
      for (i = 1; i < n; i++) {
        var better = algo === "max" ? d[i] > d[best] : d[i] < d[best];
        if (better) best = i;
        tr.push({ i: i, line: better ? 5 : 4, cmp: i, best: best, hit: better });
      }
      tr.push({ i: -1, line: 8, cmp: n - 1, best: best, done: true, result: best });
      return tr;
    }
    /* count_below */
    for (i = 0; i < n; i++) {
      var b = d[i] < arg;
      if (b) cnt++;
      tr.push({ i: i, line: b ? 5 : 4, cmp: i + 1, hit: b, count: cnt, best: -1 });
    }
    tr.push({ i: -1, line: 8, cmp: n, done: true, result: cnt, count: cnt, best: -1 });
    return tr;
  }
  /* core:end */

  var ALGOS = {
    first_above: { label: "Перший вище порогу", arg: "threshold", def: 100, code: [
      "int find_first_above(const int *data, int n, int threshold)", "{", "    for (int i = 0; i < n; i++) {",
      "        if (data[i] > threshold) {", "            return i;   /* знайшли — одразу виходимо */", "        }", "    }",
      "    return -1;   /* не знайшли */", "}"] },
    find_value: { label: "Точне значення", arg: "value", def: 118, code: [
      "int find_value(const int *data, int n, int value)", "{", "    for (int i = 0; i < n; i++) {",
      "        if (data[i] == value) {", "            return i;", "        }", "    }", "    return -1;", "}"] },
    max: { label: "Максимум", code: [
      "int index_of_max(const int *data, int n)", "{", "    int best = 0;   /* чемпіон — перший елемент */",
      "    for (int i = 1; i < n; i++) {", "        if (data[i] > data[best]) {", "            best = i;", "        }", "    }",
      "    return best;", "}"] },
    min: { label: "Мінімум", code: [
      "int index_of_min(const int *data, int n)", "{", "    int best = 0;", "    for (int i = 1; i < n; i++) {",
      "        if (data[i] < data[best]) {", "            best = i;", "        }", "    }", "    return best;", "}"] },
    count_below: { label: "Скільки нижче порогу", arg: "threshold", def: 75, code: [
      "int count_below(const int *data, int n, int threshold)", "{", "    int count = 0;", "    for (int i = 0; i < n; i++) {",
      "        if (data[i] < threshold) {", "            count = count + 1;", "        }", "    }", "    return count;", "}"] }
  };

  EDC.register("t2-linear-search", "лінійний пошук, мінімум і максимум крок за кроком", function (body) {
    body.classList.add("wid-t2-linear-search");
    body.appendChild(h("style", null,
      ".wid-t2-linear-search .ls-arr{overflow-x:auto;padding:4px 0 2px}" +
      ".wid-t2-linear-search .w-cell{min-width:38px;position:relative}" +
      ".wid-t2-linear-search .w-cell.cur{outline:3px solid var(--accent);outline-offset:-1px;font-weight:700}" +
      ".wid-t2-linear-search .w-cell.best{background:var(--good-soft);border-color:var(--good)}" +
      ".wid-t2-linear-search .w-cell.seen{color:var(--muted)}" +
      ".wid-t2-linear-search .w-cell.hit{background:var(--good-soft);border-color:var(--good);font-weight:700}" +
      ".wid-t2-linear-search .ls-stat{display:flex;flex-wrap:wrap;gap:8px 18px;font-size:15px}" +
      ".wid-t2-linear-search .ls-stat b{font-family:var(--mono)}" +
      ".wid-t2-linear-search .ls-msg{padding:8px 12px;border-radius:10px;background:var(--surface-2);margin:8px 0;min-height:1.5em}" +
      ".wid-t2-linear-search .ls-algos .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-t2-linear-search select,.wid-t2-linear-search input{font:inherit;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text)}" +
      ".wid-t2-linear-search .ls-term{min-height:0;padding:8px 12px}"));

    var st = EDC.store("t2-linear-search", { data: "altitude", algo: "first_above", arg: 100 });
    var S = st.get();
    var dataKey = DATA[S.data] ? S.data : "altitude";
    var algo = ALGOS[S.algo] ? S.algo : "first_above";
    var arg = typeof S.arg === "number" ? S.arg : 100;
    var trace = [], pos = -1, timer = null;

    body.appendChild(h("p", { class: "w-hint" },
      "Обери масив і що шукати, потім натискай «Крок» — як цикл for, по одному елементу. Синя рамка — поточний i, " +
      "зелений — знайдене або поточний «чемпіон». Лічильник рахує порівняння з даними."));

    var sel = h("select", { id: "ls-data" });
    Object.keys(DATA).forEach(function (k) { sel.appendChild(h("option", { value: k }, DATA[k].label)); });
    sel.addEventListener("change", function () { dataKey = sel.value; reset(); });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "ls-data" }, "Масив:"), sel));

    var algoRow = h("div", { class: "w-row ls-algos", role: "group", "aria-label": "Що шукаємо" });
    var algoBtns = Object.keys(ALGOS).map(function (k) {
      var b = h("button", { type: "button", class: "btn", "data-algo": k, onclick: function () {
        algo = k; if (ALGOS[k].def !== undefined) arg = dataKey === "battery" && k === "first_above" ? 90 : ALGOS[k].def; reset();
      } }, ALGOS[k].label);
      algoRow.appendChild(b); return b;
    });
    body.appendChild(algoRow);

    var argInp = h("input", { type: "number", id: "ls-arg", style: "width:110px", step: "1" });
    var argLbl = h("label", { for: "ls-arg" }, "");
    argInp.addEventListener("change", function () {
      var v = parseInt(argInp.value, 10);
      if (isNaN(v) || Math.abs(v) > 100000) { argInp.setAttribute("aria-invalid", "true"); return; }
      argInp.setAttribute("aria-invalid", "false"); arg = v; reset();
    });
    var argRow = h("div", { class: "w-row" }, argLbl, argInp);
    body.appendChild(argRow);

    var cells = h("div", { class: "w-cells", role: "list", "aria-label": "Елементи масиву" });
    body.appendChild(h("div", { class: "ls-arr" }, cells));

    var stepBtn = h("button", { type: "button", class: "btn primary", "data-act": "step", onclick: function () { stop(); step(); } }, "Крок ▶");
    var playBtn = h("button", { type: "button", class: "btn", "data-act": "play", onclick: function () { if (timer) stop(); else play(); } }, "Авто");
    var allBtn = h("button", { type: "button", class: "btn", "data-act": "all", onclick: function () { stop(); pos = trace.length - 1; render(); } }, "До кінця");
    var resetBtn = h("button", { type: "button", class: "btn", "data-act": "reset", onclick: reset }, "Спочатку");
    body.appendChild(h("div", { class: "w-row" }, stepBtn, playBtn, allBtn, resetBtn));

    var stat = h("div", { class: "ls-stat", "aria-live": "polite" });
    var msg = h("div", { class: "ls-msg" });
    var code = h("div", { class: "w-code" });
    var term = h("div", { class: "w-term ls-term", "data-out": "term" });
    body.appendChild(stat);
    body.appendChild(msg);
    body.appendChild(code);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Вивід (як у example.c)"));
    body.appendChild(term);

    function stop() { if (timer) { clearInterval(timer); timer = null; } playBtn.textContent = "Авто"; playBtn.setAttribute("aria-pressed", "false"); }
    function play() {
      if (pos >= trace.length - 1) pos = -1;
      playBtn.textContent = "Пауза"; playBtn.setAttribute("aria-pressed", "true");
      timer = setInterval(function () { if (!step()) stop(); }, 650);
    }
    function step() { if (pos < trace.length - 1) { pos++; render(); return pos < trace.length - 1; } return false; }
    function reset() {
      stop();
      trace = makeTrace(algo, DATA[dataKey].v, arg);
      pos = -1;
      st.set({ data: dataKey, algo: algo, arg: arg });
      render();
    }

    function resultLine(t) {
      var d = DATA[dataKey], u = d.unit, name = dataKey;
      if (algo === "first_above") return t.result >= 0 ? "Вперше вище " + arg + u + ": індекс " + t.result + " (" + name + "[" + t.result + "] = " + d.v[t.result] + ")" : "Вперше вище " + arg + u + ": -1 (не знайдено)";
      if (algo === "find_value") return t.result >= 0 ? "Значення " + arg + ": індекс " + t.result : "Значення " + arg + ": -1 (не знайдено)";
      if (algo === "max") return "Макс.: " + d.v[t.result] + u + " на індексі " + t.result;
      if (algo === "min") return "Мін.: " + d.v[t.result] + u + " на індексі " + t.result;
      return "Нижче " + arg + u + ": " + t.result + " елементів";
    }

    function render() {
      var d = DATA[dataKey].v, A = ALGOS[algo], t = pos >= 0 ? trace[pos] : null;
      sel.value = dataKey;
      algoBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-algo") === algo ? "true" : "false"); });
      argRow.style.display = A.arg ? "" : "none";
      argLbl.textContent = (A.arg || "") + " =";
      if (document.activeElement !== argInp) argInp.value = String(arg);

      cells.textContent = "";
      d.forEach(function (v, i) {
        var c = "w-cell";
        if (t) {
          if (t.i === i) c += " cur";
          if (t.best === i) c += " best";
          if (t.done && t.result === i && algo !== "count_below") c += " hit";
          if (algo === "count_below" && v < arg && (t.done || i <= t.i)) c += " hit";
          else if (!t.done && i < t.i && t.best !== i) c += " seen";
        }
        cells.appendChild(h("span", { class: c, role: "listitem", "data-i": String(i), "aria-current": t && t.i === i ? "true" : null }, String(v), h("small", null, "[" + i + "]")));
      });

      var cmp = t ? t.cmp : 0;
      stat.textContent = "";
      stat.appendChild(h("span", null, "i = ", h("b", { "data-out": "i" }, t && t.i >= 0 ? String(t.i) : "—")));
      if (algo === "max" || algo === "min") stat.appendChild(h("span", null, "best = ", h("b", { "data-out": "best" }, t ? String(t.best) : "—")));
      if (algo === "count_below") stat.appendChild(h("span", null, "count = ", h("b", { "data-out": "count" }, t ? String(t.count || 0) : "0")));
      stat.appendChild(h("span", null, "порівнянь: ", h("b", { "data-out": "cmp" }, String(cmp))));
      stat.appendChild(h("span", null, "n = ", h("b", null, String(d.length))));

      msg.textContent = "";
      if (!t) msg.textContent = "Натисни «Крок». " + (algo === "max" || algo === "min" ? "Спершу чемпіоном стане перший елемент — data[0]." : "Цикл почнеться з i = 0.");
      else if (t.done) {
        msg.appendChild(h("b", { class: "w-ok" }, "Готово. "));
        msg.appendChild(document.createTextNode("Функція повертає " + t.result + ". Порівнянь: " + t.cmp + " з " + d.length + " елементів. " +
          (algo === "first_above" || algo === "find_value" ? (t.result >= 0 ? "Знайшли — і далі не дивимось (return всередині циклу)." : "Найгірший випадок O(n): переглянули все і повернули -1.") :
            algo === "count_below" ? "Тут виходити раніше не можна — треба переглянути всі n." : "Мінімум/максимум завжди потребують n − 1 порівнянь.")));
      } else if (algo === "max" || algo === "min") {
        msg.textContent = t.i === 0 ? "best = 0: чемпіон — data[0] = " + d[0] + "." :
          "data[" + t.i + "] = " + d[t.i] + (algo === "max" ? " > " : " < ") + "data[best]? " + (t.hit ? "Так → новий чемпіон, best = " + t.i + "." : "Ні — чемпіон лишається data[" + t.best + "] = " + d[t.best] + ".");
      } else if (algo === "count_below") {
        msg.textContent = "data[" + t.i + "] = " + d[t.i] + " < " + arg + "? " + (t.hit ? "Так → count = " + t.count + "." : "Ні.");
      } else {
        msg.textContent = "data[" + t.i + "] = " + d[t.i] + (algo === "first_above" ? " > " : " == ") + arg + "? " + (t.hit ? "Так!" : "Ні → i++.");
      }

      code.textContent = "";
      A.code.forEach(function (l, i) { code.appendChild(h("span", { class: "ln" + (t && t.line === i ? (t.hit || t.done ? " hit" : " cur") : "") }, l)); });
      term.textContent = t && t.done ? resultLine(t) : "(функція ще працює — натискай «Крок»)";
      stepBtn.disabled = !!(t && t.done);
    }
    reset();
  });
})();
