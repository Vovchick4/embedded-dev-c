/* Віджет теми 2, урок 1: O-нотація — скільки кроків і скільки часу для різних n. */
(function () {
  "use strict";
  var h = EDC.h;

  /* core:begin — чисті обчислення (перевіряються тестом проти example.c) */
  function stepsLog(n) {            /* як steps_log() з example.c: скільки разів ділимо навпіл */
    var s = 0;
    while (n > 1) { n = Math.floor(n / 2); s++; }
    return s;
  }
  var CLASSES = [
    { id: "c1", name: "O(1)", what: "взяти останній показ alt[n - 1]", f: function () { return 1; },
      code: "int last = altitudes[n - 1];   /* один крок */" },
    { id: "clog", name: "O(log n)", what: "бінарний пошук у відсортованому лозі", f: stepsLog,
      code: "while (n > 1) { n = n / 2; steps++; }" },
    { id: "cn", name: "O(n)", what: "знайти максимальну висоту в лозі", f: function (n) { return n; },
      code: "for (int i = 0; i < n; i++) sum += altitudes[i];" },
    { id: "cnlog", name: "O(n log n)", what: "qsort — відсортувати лог", f: function (n) { return n * stepsLog(n); },
      code: "qsort(v, n, sizeof(v[0]), cmp_int_asc);   /* ≈ n · log n */" },
    { id: "cn2", name: "O(n²)", what: "порівняти кожен показ з кожним", f: function (n) { return n * n; },
      code: "for (i...) for (j...) { ... }   /* n · n */" }
  ];
  /* час у мікросекундах: 1 проста операція ≈ 1 такт (як в уроці) */
  function mcuUs(steps, mhz) { return steps / mhz; }
  /* ПК: грубо ~1 мільярд простих операцій за секунду = 1000 за мкс */
  function pcUs(steps) { return steps / 1000; }
  /* core:end */

  var BUDGET_US = 2500;          /* цикл керування 400 Гц */
  var NMIN = 10, NMAX = 1000000;
  var PRESETS = [10, 100, 1000, 10000, 100000, 1000000];

  function num(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function sci(n) {
    if (n < 1e7) return num(n);
    var e = Math.floor(Math.log10(n)), m = n / Math.pow(10, e);
    return (Math.round(m * 10) / 10).toString().replace(".", ",") + "·10^" + e;
  }
  function dur(us) {
    function f(v) { return (v < 10 ? (Math.round(v * 10) / 10) : Math.round(v)).toString().replace(".", ","); }
    if (us < 1) return f(us * 1000) + " нс";
    if (us < 10000) return (us < 1000 ? f(us) : num(us)) + " мкс";
    if (us < 1e6) return f(us / 1000) + " мс";
    var s = us / 1e6;
    if (s < 60) return f(s) + " с";
    if (s < 3600) return f(s / 60) + " хв";
    if (s < 86400) return f(s / 3600) + " год";
    return f(s / 86400) + " доби";
  }
  /* повзунок 0..600 → n від 10 до 1 000 000 за логарифмічною шкалою */
  function sliderToN(v) {
    var n = Math.pow(10, 1 + 5 * v / 600);
    var p = Math.pow(10, Math.floor(Math.log10(n)) - 1);
    return Math.max(NMIN, Math.min(NMAX, Math.round(n / p) * p));
  }
  function nToSlider(n) { return Math.round((Math.log10(n) - 1) * 600 / 5); }

  EDC.register("t2-complexity", "скільки кроків робить алгоритм", function (body) {
    body.classList.add("wid-t2-complexity");
    body.appendChild(h("style", null,
      ".wid-t2-complexity .cx-n{font:700 22px var(--mono)}" +
      ".wid-t2-complexity input[type=range]{width:100%;max-width:520px}" +
      ".wid-t2-complexity .cx-tbl{overflow-x:auto}" +
      ".wid-t2-complexity table{display:table;margin:8px 0;font-size:14px;width:100%}" +
      ".wid-t2-complexity .cx-track{margin-top:4px;max-width:220px}" +
      ".wid-t2-complexity td,.wid-t2-complexity th{padding:5px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:middle}" +
      ".wid-t2-complexity td.r{text-align:right;font-family:var(--mono);white-space:nowrap}" +
      ".wid-t2-complexity .cx-bar{height:14px;border-radius:4px;background:var(--accent);min-width:3px}" +
      ".wid-t2-complexity .cx-bar.warn{background:var(--warn)}" +
      ".wid-t2-complexity .cx-bar.bad{background:var(--bad)}" +
      ".wid-t2-complexity .cx-track{background:var(--surface-2);border-radius:4px;width:100%}" +
      ".wid-t2-complexity .cx-sec{font-weight:600;margin-top:10px}" +
      ".wid-t2-complexity .cx-mhz .btn[aria-pressed=true],.wid-t2-complexity .cx-pre .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-t2-complexity .cx-box{padding:10px 12px;border-radius:10px;margin:8px 0;background:var(--surface-2)}" +
      ".wid-t2-complexity .cx-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      ".wid-t2-complexity .cx-box.ok{background:var(--good-soft)}" +
      ".wid-t2-complexity .cx-scale{font-size:11px;color:var(--muted);display:flex;justify-content:space-between;width:100%;max-width:220px;font-family:var(--mono)}" +
      "@media (max-width:560px){.wid-t2-complexity td .w-hint{display:none}.wid-t2-complexity td,.wid-t2-complexity th{padding:5px 4px}.wid-t2-complexity table{font-size:12px}.wid-t2-complexity td.r,.wid-t2-complexity th{white-space:normal}.wid-t2-complexity .cx-track{min-width:70px}}"));

    var st = EDC.store("t2-complexity", { n: 1000, mhz: 168 });
    var S = st.get();
    var n = typeof S.n === "number" && S.n >= NMIN && S.n <= NMAX ? S.n : 1000;
    var mhz = S.mhz === 180 ? 180 : 168;

    body.appendChild(h("p", { class: "w-hint" },
      "Тягни повзунок n (скільки записів у лозі) і дивись, як ростуть кроки. Смуги — у логарифмічній шкалі: " +
      "кожна поділка — у 1000 разів більше. Справа — грубий час на STM32 і на ПК."));

    var nOut = h("span", { class: "cx-n", "aria-live": "polite", "data-out": "n" });
    var slider = h("input", { type: "range", min: "0", max: "600", step: "1", id: "cx-n", "aria-label": "n — кількість даних" });
    slider.addEventListener("input", function () { n = sliderToN(+slider.value); render(false); });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "cx-n" }, "n ="), nOut));
    body.appendChild(slider);

    var pre = h("div", { class: "w-row cx-pre", role: "group", "aria-label": "Готові значення n" });
    var preBtns = PRESETS.map(function (p) {
      var b = h("button", { type: "button", class: "btn", "data-n": String(p), onclick: function () { n = p; render(true); } }, num(p));
      pre.appendChild(b); return b;
    });
    body.appendChild(pre);

    var mhzRow = h("div", { class: "w-row cx-mhz", role: "group", "aria-label": "Частота STM32" }, h("span", null, "STM32F446:"));
    var mhzBtns = [168, 180].map(function (m) {
      var b = h("button", { type: "button", class: "btn", "data-mhz": String(m), onclick: function () { mhz = m; render(false); } }, m + " МГц");
      mhzRow.appendChild(b); return b;
    });
    body.appendChild(mhzRow);

    var tbody = h("tbody");
    body.appendChild(h("div", { class: "cx-tbl" }, h("table", null,
      h("thead", null, h("tr", null, h("th", null, "Клас · смуга (лог)"), h("th", null, "Кроків"),
        h("th", { "data-th": "mcu" }, "STM32"), h("th", null, "ПК"))), tbody)));

    var box = h("div", { class: "cx-box", "aria-live": "polite" });
    body.appendChild(box);
    body.appendChild(h("div", { class: "cx-sec" }, "Як це виглядає в C"));
    var code = h("div", { class: "w-code" });
    body.appendChild(code);
    body.appendChild(h("p", { class: "w-hint" },
      "Час — лише порядок величини! Вважаємо «1 проста операція ≈ 1 такт»: на " + "168 МГц це 168 операцій за мікросекунду, " +
      "на ПК — приблизно 1 мільярд за секунду (≈3 ГГц, але реальний крок циклу — кілька інструкцій, плюс кеш і пам'ять). " +
      "Справжній час залежить від компілятора, -O2, пам'яті — тому в уроці міряють clock_gettime. O(log n) рахуємо як steps_log() з example.c " +
      "(ділимо навпіл, поки n > 1), O(n log n) ≈ n · log n."));

    function render(moveSlider) {
      st.set({ n: n, mhz: mhz });
      if (moveSlider !== false || document.activeElement !== slider) slider.value = String(nToSlider(n));
      slider.setAttribute("aria-valuetext", "n = " + num(n));
      nOut.textContent = num(n);
      preBtns.forEach(function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-n") === n ? "true" : "false"); });
      mhzBtns.forEach(function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-mhz") === mhz ? "true" : "false"); });
      body.querySelector("[data-th=mcu]").textContent = "STM32 " + mhz + " МГц";

      tbody.textContent = "";
      var worstFit = null;
      CLASSES.forEach(function (c) {
        var s = c.f(n), t = mcuUs(s, mhz);
        var w = s <= 1 ? 2 : Math.max(2, Math.min(100, Math.log10(s) / 12 * 100));
        var cls = "cx-bar" + (t > BUDGET_US ? " bad" : t > BUDGET_US / 10 ? " warn" : "");
        if (t > BUDGET_US && !worstFit) worstFit = c;
        tbody.appendChild(h("tr", { "data-class": c.id },
          h("td", null, h("b", null, c.name), h("div", { class: "w-hint" }, c.what),
            h("div", { class: "cx-track", title: "логарифмічна шкала 1 … 10^12" }, h("div", { class: cls, style: "width:" + w + "%" }))),
          h("td", { class: "r", "data-steps": c.id }, sci(s)),
          h("td", { class: "r", "data-mcu": c.id }, dur(t) + (t > BUDGET_US ? " ✗" : "")),
          h("td", { class: "r" }, dur(pcUs(s)))));
      });
      tbody.appendChild(h("tr", null, h("td", null, h("div", { class: "cx-scale" }, h("span", null, "1"), h("span", null, "10⁶"), h("span", null, "10¹²"))), h("td", null), h("td", null), h("td", null)));

      box.textContent = "";
      var lin = mcuUs(n, mhz), quad = mcuUs(n * n, mhz);
      if (quad > BUDGET_US) {
        box.className = "cx-box bad";
        box.appendChild(h("b", null, "Цикл керування 400 Гц — це " + num(BUDGET_US) + " мкс на ВСЕ. "));
        box.appendChild(document.createTextNode("Для n = " + num(n) + " O(n²) на " + mhz + " МГц займе ~" + dur(quad) +
          " — не влазить" + (worstFit && worstFit.id !== "cn2" ? ", і навіть " + worstFit.name + " уже не влазить" : "") +
          ". O(n) — ~" + dur(lin) + ". Подвоїш n — O(n) стане вдвічі довшим, а O(n²) — учетверо."));
      } else {
        box.className = "cx-box ok";
        box.appendChild(h("b", null, "Влазить у бюджет 400 Гц (" + num(BUDGET_US) + " мкс). "));
        box.appendChild(document.createTextNode("Навіть O(n²) для n = " + num(n) + " — ~" + dur(quad) +
          ". Збільш n до 1000 — і подивись, що буде з O(n²) (в уроці: ~5952 мкс на 168 МГц)."));
      }

      code.textContent = "";
      var lines = ["/* n = " + num(n) + " */"];
      CLASSES.forEach(function (c) { lines.push(c.code + "   // " + c.name + " → " + sci(c.f(n))); });
      lines.forEach(function (l, i) { code.appendChild(h("span", { class: "ln" + (i === 5 && quad > BUDGET_US ? " hit" : "") }, l)); });
    }
    render(true);
  });
})();
