/* Віджет теми 3, урок 7: HAL_Delay проти неблокуючого циклу (HAL_GetTick) і переривання EXTI від B1. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var T_END = 4000;
  var DEFAULT = [300, 950, 2300, 2650, 3500];
  function svg(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  var CODES = {
    block: ["for (;;) {", "    HAL_GPIO_TogglePin(LED_PORT, LED_PIN);", "    HAL_Delay(1000);      /* 1 с програма НІЧОГО не робить */",
      "    read_button();        /* кнопку перевіряємо раз на секунду */", "}"],
    poll: ["uint32_t last = HAL_GetTick();", "for (;;) {", "    if (HAL_GetTick() - last >= 1000U) {   /* пройшла секунда? */",
      "        last += 1000U;", "        HAL_GPIO_TogglePin(LED_PORT, LED_PIN);", "    }", "    read_button();   /* щопроходу, мільйони разів за секунду */", "}"],
    exti: ["static volatile bool g_pressed_flag = false;   /* змінює ISR, читає main */", "static volatile uint32_t g_press_count = 0;", "",
      "void EXTI15_10_IRQHandler(void) { HAL_GPIO_EXTI_IRQHandler(GPIO_PIN_13); }", "void HAL_GPIO_EXTI_Callback(uint16_t GPIO_Pin)",
      "{", "    if (GPIO_Pin == GPIO_PIN_13) { g_press_count++; g_pressed_flag = true; }", "}", "",
      "for (;;) {                       /* той самий цикл з HAL_Delay(1000) */", "    HAL_Delay(1000);",
      "    if (g_pressed_flag) { g_pressed_flag = false; /* обробити */ }", "}"]
  };

  EDC.register("t3-interrupt-timeline", "HAL_Delay, неблокуючий цикл і переривання EXTI", function (body) {
    var P = ".wid-t3-interrupt-timeline";
    body.classList.add("wid-t3-interrupt-timeline");
    body.appendChild(h("style", null,
      P + " input[type=range]{width:100%}" +
      P + " .it-plot{background:var(--surface-2);border-radius:10px;padding:4px;overflow-x:auto;margin:8px 0}" +
      P + " .it-plot svg{display:block;width:100%;min-width:600px;height:auto;cursor:crosshair}" +
      P + " .it-press{fill:var(--accent);opacity:.75} .wid-t3-interrupt-timeline .it-busy{fill:var(--muted);opacity:.25}" +
      P + " .it-run{fill:var(--good);opacity:.25} .wid-t3-interrupt-timeline .it-read{stroke:var(--text);stroke-width:2}" +
      P + " .it-isr{fill:var(--warn)} .wid-t3-interrupt-timeline .it-t{fill:var(--text);font:12px var(--mono)} .wid-t3-interrupt-timeline .it-m{fill:var(--muted);font:11px var(--mono)}" +
      P + " .it-ok{fill:var(--good);font:700 14px var(--mono)} .wid-t3-interrupt-timeline .it-bad{fill:var(--bad);font:700 14px var(--mono)}" +
      P + " .it-arrow{stroke:var(--warn);stroke-width:1.5;stroke-dasharray:4 3;fill:none} .wid-t3-interrupt-timeline .it-g{stroke:var(--line)}" +
      P + " .it-cnt{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:8px 0}" +
      P + " .it-cnt div{border-radius:8px;padding:8px 12px} .wid-t3-interrupt-timeline .it-cnt b{font:700 20px var(--mono);display:block}" +
      P + " .it-cnt .bad{background:var(--bad-soft)} .wid-t3-interrupt-timeline .it-cnt .ok{background:var(--good-soft)}" +
      P + " .it-tabs .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      P + " .it-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .it-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)} .wid-t3-interrupt-timeline .it-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}"));

    var st = EDC.store("t3-interrupt-timeline", { presses: DEFAULT, dur: 150, vol: true, tab: "block" });
    var S = st.get();
    var presses = Array.isArray(S.presses) ? S.presses.slice(0, 12) : DEFAULT.slice();
    var dur = S.dur || 150, vol = S.vol !== false, tab = CODES[S.tab] ? S.tab : "block", addN = 0;

    body.appendChild(h("p", { class: "w-hint" },
      "Синє — натискання кнопки B1 (4 секунди часу). Порівняй три програми: скільки натискань кожна помітила. " +
      "Додавай натискання кнопкою або кліком по діаграмі, змінюй їх тривалість."));
    var dLab = h("label", { for: "it-d" }), dIn = h("input", { type: "range", id: "it-d", min: 50, max: 600, step: 10, value: dur });
    body.appendChild(h("div", null, dLab, dIn));
    var volCb = h("input", { type: "checkbox", id: "it-vol" }); volCb.checked = vol;
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", onclick: function () {
        if (presses.length >= 12) return;
        addN++; presses.push(Math.round((137 + addN * 613) % 3700 / 10) * 10 + 100); render();
      } }, "Додати натискання"),
      h("button", { type: "button", class: "btn", onclick: function () { presses = []; render(); } }, "Очистити"),
      h("button", { type: "button", class: "btn", onclick: function () { presses = DEFAULT.slice(); dur = 150; dIn.value = 150; render(); } }, "Як спочатку"),
      h("label", { for: "it-vol", style: "display:inline-flex;gap:6px;align-items:center" }, volCb, "g_pressed_flag оголошено volatile")));
    var plot = h("div", { class: "it-plot", role: "img" });
    var cnt = h("div", { class: "it-cnt", "aria-live": "polite" });
    var box = h("div");
    var tabsRow = h("div", { class: "w-row it-tabs", role: "group", "aria-label": "Код програми" });
    var tabBtns = [["block", "1. HAL_Delay"], ["poll", "2. Неблокуючий"], ["exti", "3. EXTI-переривання"]].map(function (t) {
      var b = h("button", { type: "button", class: "btn", "data-t": t[0], onclick: function () { tab = t[0]; render(); } }, t[1]);
      tabsRow.appendChild(b); return b;
    });
    var code = h("div", { class: "w-code" });
    body.appendChild(plot); body.appendChild(cnt); body.appendChild(box); body.appendChild(tabsRow); body.appendChild(code);
    dIn.addEventListener("input", function () { dur = +dIn.value; render(); });
    volCb.addEventListener("change", function () { vol = volCb.checked; render(); });

    var W = 760, x0 = 120, sx = (W - x0 - 10) / T_END;
    function X(t) { return (x0 + t * sx).toFixed(1); }

    function render() {
      presses.sort(function (a, b) { return a - b; });
      st.set({ presses: presses, dur: dur, vol: vol, tab: tab });
      dLab.textContent = "Тривалість одного натискання: " + dur + " мс";
      var reads = [1000, 2000, 3000, 4000];   // read_button() після кожного HAL_Delay(1000)
      var res = presses.map(function (p) {
        var seen = reads.some(function (r) { return r >= p && r < p + dur; });
        var react = reads.filter(function (r) { return r >= p; })[0];
        return { p: p, block: seen, react: react === undefined ? null : react };
      });
      plot.textContent = "";
      var H = 250, s = svg("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
      var lanes = [["B1 (кнопка)", 30], ["1. HAL_Delay", 85], ["2. Неблокуючий", 140], ["3. EXTI + HAL_Delay", 195]];
      lanes.forEach(function (l) { s.appendChild(svg("text", { x: 4, y: l[1] + 4, class: "it-t" }, l[0])); s.appendChild(svg("line", { x1: x0, y1: l[1] + 18, x2: W - 10, y2: l[1] + 18, class: "it-g" })); });
      for (var g = 0; g <= T_END; g += 1000) s.appendChild(svg("text", { x: X(g) - (g === T_END ? 22 : 6), y: H - 4, class: "it-m" }, g / 1000 + " с"));
      // натискання
      presses.forEach(function (p) { s.appendChild(svg("rect", { x: X(p), y: 18, width: Math.max(2, dur * sx).toFixed(1), height: 24, rx: 3, class: "it-press" })); });
      // 1: HAL_Delay — сірі блоки очікування, риски читання
      for (var t = 0; t < T_END; t += 1000) s.appendChild(svg("rect", { x: X(t + 2), y: 73, width: (996 * sx).toFixed(1), height: 24, class: "it-busy" }));
      reads.forEach(function (r) { s.appendChild(svg("line", { x1: X(r), y1: 68, x2: X(r), y2: 102, class: "it-read" })); });
      s.appendChild(svg("text", { x: X(300), y: 89, class: "it-m" }, "HAL_Delay(1000) — крутиться на місці"));
      // 2: неблокуючий — суцільні перевірки
      s.appendChild(svg("rect", { x: X(0), y: 128, width: (T_END * sx).toFixed(1), height: 24, class: "it-run" }));
      s.appendChild(svg("text", { x: X(300), y: 144, class: "it-m" }, "read_button() щопроходу"));
      // 3: EXTI
      for (var t3 = 0; t3 < T_END; t3 += 1000) s.appendChild(svg("rect", { x: X(t3 + 2), y: 183, width: (996 * sx).toFixed(1), height: 24, class: "it-busy" }));
      res.forEach(function (r) {
        s.appendChild(svg("text", { x: X(r.p) - 4, y: 70, class: r.block ? "it-ok" : "it-bad" }, r.block ? "✓" : "✗"));
        s.appendChild(svg("text", { x: X(r.p) - 4, y: 125, class: "it-ok" }, "✓"));
        s.appendChild(svg("rect", { x: X(r.p) - 2, y: 180, width: 5, height: 30, class: "it-isr" }));
        if (r.react !== null && vol) s.appendChild(svg("path", { d: "M" + X(r.p) + " 214 Q " + X((r.p + r.react) / 2) + " 232 " + X(r.react) + " 214", class: "it-arrow" }));
        s.appendChild(svg("text", { x: X(r.p) - 4, y: 178, class: vol ? "it-ok" : "it-bad" }, vol ? "✓" : "?"));
      });
      plot.appendChild(s);
      s.addEventListener("click", function (ev) {
        var rect = s.getBoundingClientRect(), vx = (ev.clientX - rect.left) * W / rect.width;
        var tt = Math.round((vx - x0) / sx / 10) * 10;
        if (tt >= 0 && tt < T_END - 50 && presses.length < 12) { presses.push(tt); render(); }
      });
      var nb = res.filter(function (r) { return r.block; }).length, n = presses.length;
      plot.setAttribute("aria-label", "Натискань " + n + ": HAL_Delay помітив " + nb + ", неблокуючий " + n + ", EXTI " + (vol ? n : "?"));
      cnt.textContent = "";
      cnt.appendChild(h("div", { class: nb < n ? "bad" : "ok" }, h("b", null, nb + " з " + n), "HAL_Delay: читає кнопку лише в моменти-риски"));
      cnt.appendChild(h("div", { class: "ok" }, h("b", null, n + " з " + n), "неблокуючий цикл на HAL_GetTick()"));
      cnt.appendChild(h("div", { class: vol ? "ok" : "bad" }, h("b", null, vol ? n + " з " + n : "? з " + n), "EXTI: обробник спрацював на кожен фронт"));
      box.textContent = "";
      if (vol && n) {
        var maxLag = Math.max.apply(null, res.map(function (r) { return r.react === null ? 0 : r.react - r.p; }));
        var lost2 = 0; reads.forEach(function (r, i) { var c = res.filter(function (x) { return x.react === r; }).length; if (c > 1) lost2 += c - 1; });
        box.appendChild(h("div", { class: "it-box warn" }, "EXTI не губить натискань, навіть коли main стоїть у HAL_Delay: обробник ставить прапорець за мікросекунди. " +
          "Але реакція main запізнюється до " + maxLag + " мс (жовті стрілки)." +
          (lost2 ? " Між двома проходами прийшло кілька натискань — прапорець bool запам'ятав лише «щось було», а лічильник g_press_count = усі " + n + "." : "")));
      }
      if (!vol) box.appendChild(h("div", { class: "it-box bad" }, h("b", null, "Без volatile: "),
        "компілятор з оптимізацією може прочитати g_pressed_flag один раз у регістр — і головний цикл НІКОЛИ не побачить, що обробник його змінив. " +
        "Може працювати з -O0 і зламатися з -O2. Спільні з ISR змінні — завжди volatile."));
      tabBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-t") === tab ? "true" : "false"); });
      code.textContent = "";
      CODES[tab].forEach(function (l, i) {
        var line = (!vol && tab === "exti" && i === 0) ? "static bool g_pressed_flag = false;   /* БЕЗ volatile — помилка! */" : l;
        var hl = (tab === "block" && i === 2) ? " hit" : (tab === "poll" && (i === 2 || i === 6)) ? " cur" : (tab === "exti" && (i === 6 || i === 11)) ? " cur" : "";
        if (!vol && tab === "exti" && i === 0) hl = " hit";
        code.appendChild(h("span", { class: "ln" + hl }, line || " "));
      });
    }
    render();
  });
})();
