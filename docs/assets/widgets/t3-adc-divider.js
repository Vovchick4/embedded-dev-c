/* Віджет теми 3, урок 6: 12-бітний АЦП + дільник 33к/10к для 3S LiPo — цілочисельна математика як у code/lesson06/src/main.c. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var VREF_MV = 3300, ADC_MAX = 4095, R2 = 10000, CELLS = 3, EMPTY = 3500, FULL = 4200, AVG_SIZE = 16;
  var R1S = [{ v: 33000, t: "33 кОм (як в уроці)" }, { v: 22000, t: "22 кОм" }, { v: 10000, t: "10 кОм" }, { v: 0, t: "без дільника (дріт)" }];

  function adcToMv(raw) { return Math.floor(raw * VREF_MV / ADC_MAX); }                 // adc_to_mv()
  function batteryMv(raw, r1) { return Math.floor(adcToMv(raw) * (r1 + R2) / R2); }      // battery_mv()
  function percent(bat) {                                                                // battery_percent()
    var cell = Math.floor(bat / CELLS);
    if (cell <= EMPTY) return 0;
    if (cell >= FULL) return 100;
    return Math.floor(((cell - EMPTY) * 100 + (FULL - EMPTY) / 2) / (FULL - EMPTY));
  }
  function c2(mv) { return Math.floor(mv / 1000) + "." + ("0" + Math.floor(mv % 1000 / 10)).slice(-2); } // "%lu.%02lu"
  function pad4(n) { return ("    " + n).slice(-4); }
  function svg(tag, attrs) { var e = document.createElementNS(SVGNS, tag); Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); return e; }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  EDC.register("t3-adc-divider", "АЦП і батарея 3S через дільник", function (body) {
    var P = ".wid-t3-adc-divider";
    body.classList.add("wid-t3-adc-divider");
    body.appendChild(h("style", null,
      P + " input[type=range]{width:100%}" +
      P + " select{font:15px var(--mono);padding:5px 7px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text)}" +
      P + " .ad-chain{display:flex;flex-wrap:wrap;gap:6px;align-items:stretch;margin:10px 0}" +
      P + " .ad-step{flex:1 1 130px;background:var(--surface-2);border-radius:8px;padding:6px 10px;position:relative}" +
      P + " .ad-step small{display:block;color:var(--muted);font-size:12px;line-height:1.3}" +
      P + " .ad-step b{font:600 17px var(--mono)}" +
      P + " .ad-step.bad{background:var(--bad-soft);outline:2px solid var(--bad)}" +
      P + " .ad-bar{height:14px;border-radius:7px;background:var(--surface-2);overflow:hidden;border:1px solid var(--line)}" +
      P + " .ad-bar i{display:block;height:100%;background:var(--good)} .wid-t3-adc-divider .ad-bar.low i{background:var(--bad)}" +
      P + " .ad-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .ad-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)} .wid-t3-adc-divider .ad-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      P + " .ad-box.ok{background:var(--good-soft)}" +
      P + " .ad-plot{background:var(--term-bg);border-radius:10px;padding:4px;overflow-x:auto}" +
      P + " .ad-plot svg{display:block;width:100%;min-width:320px;height:auto}" +
      P + " .ad-raw{fill:none;stroke:var(--term-text);opacity:.5;stroke-width:1}" +
      P + " .ad-avg{fill:none;stroke:var(--good);stroke-width:2.5}" +
      P + " .ad-t{fill:var(--term-text);font:11px var(--mono)}" +
      P + " .ad-term{min-height:0;padding:8px 12px;white-space:pre;overflow-x:auto}"));

    var st = EDC.store("t3-adc-divider", { v: 1220, r1: 33000, noise: 4, avg: 16 });
    var S = st.get();
    var lowWarn = false, seed = 7;

    body.appendChild(h("p", { class: "w-hint" },
      "Рухай напругу батареї — простеж увесь ланцюжок: дільник → напруга на піні A1 → сирий код АЦП → мілівольти → відсоток. " +
      "Нижче — шум АЦП і ковзне середнє з 16 відліків."));
    var vLab = h("label", { for: "ad-v", style: "font-weight:600" });
    var vIn = h("input", { type: "range", id: "ad-v", min: 0, max: 1500, step: 1, value: S.v });
    body.appendChild(h("div", null, vLab, vIn));
    var r1Sel = h("select", { id: "ad-r1" });
    R1S.forEach(function (r) { var o = h("option", { value: r.v }, r.t); if (r.v === S.r1) o.selected = true; r1Sel.appendChild(o); });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "ad-r1" }, "R1 (верхній), R2 = 10 кОм:"), r1Sel));

    var chain = h("div", { class: "ad-chain", "aria-live": "polite" });
    var barBox = h("div");
    var boxes = h("div");
    var term = h("div", { class: "w-term ad-term" });
    body.appendChild(chain); body.appendChild(barBox); body.appendChild(boxes);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:6px" }, "Вивід прикладу (printf у main.c)"));
    body.appendChild(term);

    body.appendChild(h("div", { style: "font-weight:600;margin-top:12px" }, "Шум і усереднення"));
    var nIn = h("input", { type: "range", id: "ad-n", min: 0, max: 40, step: 1, value: S.noise });
    var nLab = h("label", { for: "ad-n" });
    var avgSel = h("select", { id: "ad-avg" });
    [1, 4, 16].forEach(function (n) { var o = h("option", { value: n }, n === 1 ? "без фільтра" : "ковзне середнє з " + n); if (n === S.avg) o.selected = true; avgSel.appendChild(o); });
    body.appendChild(h("div", null, nLab, nIn));
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "ad-avg" }, "Фільтр:"), avgSel,
      h("button", { type: "button", class: "btn", onclick: function () { seed = (seed * 48271) % 2147483647; render(); } }, "Нові вимірювання")));
    var plot = h("div", { class: "ad-plot", role: "img" });
    var plotInfo = h("div", { class: "w-hint" });
    body.appendChild(plot); body.appendChild(plotInfo);

    [vIn, nIn].forEach(function (e) { e.addEventListener("input", render); });
    [r1Sel, avgSel].forEach(function (e) { e.addEventListener("change", render); });

    function step(label, val, note, bad) { return h("div", { class: "ad-step" + (bad ? " bad" : "") }, h("small", null, label), h("b", null, val), note ? h("small", null, note) : null); }

    function render() {
      var vbat = +vIn.value / 100, r1 = +r1Sel.value, noise = +nIn.value, avgN = +avgSel.value;
      st.set({ v: +vIn.value, r1: r1, noise: noise, avg: avgN });
      vLab.textContent = "Напруга батареї: " + vbat.toFixed(2) + " В (" + (vbat / 3).toFixed(2) + " В на банку)";
      var vpin = vbat * R2 / (r1 + R2);
      var over = vpin > 3.3;
      var raw = Math.min(ADC_MAX, Math.floor(vpin * 1000 * ADC_MAX / VREF_MV)); // ідеальний АЦП
      var mv = adcToMv(raw), bat = batteryMv(raw, r1), cell = Math.floor(bat / CELLS), pct = percent(bat);
      chain.textContent = "";
      chain.appendChild(step("U піна = Uбат × R2/(R1+R2)", vpin.toFixed(3) + " В", r1 ? "× " + (R2 / (r1 + R2)).toFixed(4) : "дільника немає!", over));
      chain.appendChild(step("raw = U × 4095 / 3.3 В", String(raw), over ? "впирається в 4095" : "0…4095 (12 біт)"));
      chain.appendChild(step("mv = raw × 3300 / 4095", mv + " мВ", "adc_to_mv()"));
      chain.appendChild(step("bat = mv × (R1+R2) / R2", bat + " мВ", "battery_mv(): × " + ((r1 + R2) / R2).toFixed(1)));
      chain.appendChild(step("на банку = bat / 3", cell + " мВ", "3.50 В → 0 %, 4.20 В → 100 %"));
      chain.appendChild(step("battery_percent()", pct + " %", "лінійно між 3500 і 4200 мВ"));

      // гістерезис попередження: вмикаємо при 3.5 В на банку, вимикаємо при 3.6 В
      if (!lowWarn && cell <= 3500) lowWarn = true; else if (lowWarn && cell >= 3600) lowWarn = false;
      barBox.textContent = "";
      barBox.appendChild(h("div", { class: "ad-bar" + (lowWarn ? " low" : ""), role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": "Заряд" },
        h("i", { style: "width:" + pct + "%" })));

      boxes.textContent = "";
      if (over) boxes.appendChild(h("div", { class: "ad-box bad" }, h("b", null, "⚠ Небезпечно: "),
        "на пін A1 іде " + vpin.toFixed(2) + " В > 3.3 В — вхід може згоріти. АЦП показує 4095 і не бачить, наскільки більше. " +
        (r1 === 0 ? "Без дільника батарею до піна підключати НЕ можна." : "Цей дільник замалий для 3S: з R1 = 33 кОм максимум 12.6 × 10/43 = 2.93 В.")));
      if (lowWarn) boxes.appendChild(h("div", { class: "ad-box warn" }, "Попередження «батарея сіла» (гістерезис: увімкнулося при ≤ 3.50 В на банку, вимкнеться лише при ≥ 3.60 В). " +
        (cell < 3000 && vbat > 0.5 ? "Нижче 3.0 В на банку — пошкодження батареї!" : "")));
      if (vbat > 12.6 && !over) boxes.appendChild(h("div", { class: "ad-box warn" }, "Більше 12.6 В — 3S LiPo заряджена максимум до 4.2 В на банку. Така напруга — не від 3S."));
      if (Math.abs(bat - vbat * 1000) > 20 && !over) boxes.appendChild(h("div", { class: "ad-box ok" },
        "Різниця " + (vbat * 1000 - bat).toFixed(0) + " мВ між справжньою напругою і розрахованою — це крок АЦП: 1 одиниця raw = 0.8 мВ на піні = ≈ " +
        (0.806 * (r1 + R2) / R2).toFixed(1) + " мВ батареї, і цілочисельне ділення відкидає дріб."));
      term.textContent = "BAT raw=" + pad4(raw) + " U=" + c2(bat) + " В (" + cell + " мВ/банка) " + pct + "%";

      // шум: 64 відліки, ковзне середнє як avg_add() (до заповнення — з тих, що є)
      var r = rng(seed + raw), raws = [], avgs = [], buf = [], sum = 0, idx = 0, cnt = 0;
      for (var i = 0; i < 64; i++) {
        var n = Math.round((r() + r() + r() - 1.5) * noise / 1.5 * 2);
        var x = Math.max(0, Math.min(ADC_MAX, raw + n));
        raws.push(x);
        if (cnt === avgN) sum -= buf[idx]; else cnt++;
        buf[idx] = x; sum += x; idx = (idx + 1) % avgN;
        avgs.push(Math.floor(sum / cnt));
      }
      plot.textContent = "";
      var W = 640, H = 150, lo = Math.min.apply(null, raws) - 2, hi = Math.max.apply(null, raws) + 2;
      if (hi - lo < 10) { lo -= 5; hi += 5; }
      var s = svg("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
      function pts(a) { return a.map(function (v, k) { return (40 + k * (W - 50) / 63).toFixed(1) + "," + (10 + (hi - v) * (H - 30) / (hi - lo)).toFixed(1); }).join(" "); }
      s.appendChild(svg("polyline", { points: pts(raws), class: "ad-raw" }));
      s.appendChild(svg("polyline", { points: pts(avgs), class: "ad-avg" }));
      var t1 = svg("text", { x: 2, y: 16, class: "ad-t" }); t1.textContent = String(hi); s.appendChild(t1);
      var t2 = svg("text", { x: 2, y: H - 18, class: "ad-t" }); t2.textContent = String(lo); s.appendChild(t2);
      var t3 = svg("text", { x: 40, y: H - 4, class: "ad-t" }); t3.textContent = "64 відліки по 10 мс; сірий — сирі, зелений — після фільтра"; s.appendChild(t3);
      plot.appendChild(s);
      plot.setAttribute("aria-label", "Графік шуму АЦП");
      function spread(a) { var tail = a.slice(20); return Math.max.apply(null, tail) - Math.min.apply(null, tail); }
      nLab.textContent = "Шум: ± приблизно " + noise + " одиниць raw";
      plotInfo.textContent = "Розкид сирих: " + spread(raws) + " од., після фільтра: " + spread(avgs) + " од. (останні 44 відліки). " +
        "Ковзне середнє з 16 підтримує суму: додали нове, відняли найстаріше — без циклу по буферу. Ціна — затримка: нове значення «доходить» за 16 × 10 мс = 160 мс.";
    }
    render();
  });
})();
