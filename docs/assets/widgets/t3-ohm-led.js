/* Віджет теми 3, урок 1: закон Ома — резистор для світлодіода (E12/E24, потужність, ліміт піна) і дільник напруги. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var LEDS = [
    { id: "red", name: "червоний", uf: 2.0, cls: "r" },
    { id: "green", name: "зелений", uf: 2.2, cls: "g" },
    { id: "blue", name: "синій", uf: 3.0, cls: "b" },
    { id: "white", name: "білий", uf: 3.2, cls: "w" }
  ];
  var E12 = [10, 12, 15, 18, 22, 27, 33, 39, 47, 56, 68, 82];
  var E24 = [10, 11, 12, 13, 15, 16, 18, 20, 22, 24, 27, 30, 33, 36, 39, 43, 47, 51, 56, 62, 68, 75, 82, 91];
  var PIN_MAX_MA = 20; // урок 1: не більше ~20 мА на пін STM32F446

  // pick_standard_resistor(): найближчий БІЛЬШИЙ або рівний номінал ряду (з усіма декадами)
  function pick(need, series) {
    for (var dec = 1; dec <= 1e6; dec *= 10) {
      for (var i = 0; i < series.length; i++) { var v = series[i] * dec; if (v >= need * (1 - 1e-9)) return v; }
    }
    return 0;
  }
  function n(x, d) { return String(+x.toFixed(d === undefined ? 2 : d)).replace(".", ","); }
  function ohm(r) { return r >= 1e6 ? n(r / 1e6, 2) + " МОм" : r >= 1000 ? n(r / 1000, 2) + " кОм" : n(r, 1) + " Ом"; }
  function svg(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  EDC.register("t3-ohm-led", "резистор для світлодіода і дільник напруги", function (body) {
    var P = ".wid-t3-ohm-led";
    body.classList.add("wid-t3-ohm-led");
    body.appendChild(h("style", null,
      P + " .ol-grp .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      P + " input[type=range]{width:100%}" +
      P + " input[type=text]{font:15px var(--mono);padding:5px 7px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text);width:90px}" +
      P + " input[aria-invalid=true]{border-color:var(--bad);background:var(--bad-soft)}" +
      P + " .ol-sch{overflow-x:auto;background:var(--surface-2);border-radius:10px;padding:6px;margin:8px 0}" +
      P + " .ol-sch svg{display:block;width:100%;min-width:330px;max-width:640px;height:auto}" +
      P + " .ol-w{stroke:var(--text);stroke-width:2;fill:none} .wid-t3-ohm-led .ol-rb{fill:var(--surface);stroke:var(--text);stroke-width:2}" +
      P + " .ol-t{fill:var(--text);font:13px var(--mono)} .wid-t3-ohm-led .ol-m{fill:var(--muted);font:12px var(--mono)}" +
      P + " .ol-led{stroke:var(--text);stroke-width:2} .wid-t3-ohm-led .ol-led.r{fill:var(--bad)} .wid-t3-ohm-led .ol-led.g{fill:var(--good)}" +
      P + " .ol-led.b{fill:var(--accent)} .wid-t3-ohm-led .ol-led.w{fill:var(--surface)} .wid-t3-ohm-led .ol-led.off{fill:none}" +
      P + " .ol-cur{fill:var(--accent);font:600 13px var(--mono)}" +
      P + " .ol-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:8px 0}" +
      P + " .ol-res div{background:var(--surface-2);border-radius:8px;padding:6px 10px} .wid-t3-ohm-led .ol-res small{display:block;color:var(--muted);font-size:12px;line-height:1.3}" +
      P + " .ol-res b{font:600 17px var(--mono)}" +
      P + " .ol-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .ol-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)} .wid-t3-ohm-led .ol-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      P + " .ol-box.ok{background:var(--good-soft)}" +
      P + " h4.ol-h{margin:18px 0 4px;font-size:16px}"));

    var st = EDC.store("t3-ohm-led", { u: 3.3, led: "red", ma: 10, series: "E12", vin: "12.6", r1: "33", r2: "10" });
    var S = st.get();

    body.appendChild(h("p", { class: "w-hint" },
      "Обери живлення, колір світлодіода і бажаний струм — віджет порахує резистор R = (Uживлення − Uf) / I, " +
      "підбере найближчий БІЛЬШИЙ номінал із ряду і перевірить струм піна та потужність."));

    function group(label, items, key, fmt) {
      var row = h("div", { class: "w-row ol-grp", role: "group", "aria-label": label }, h("span", { style: "min-width:110px" }, label));
      var btns = items.map(function (it) {
        var b = h("button", { type: "button", class: "btn", onclick: function () { S[key] = it.v; render(); } }, fmt(it));
        b._v = it.v; row.appendChild(b); return b;
      });
      body.appendChild(row);
      return btns;
    }
    var uBtns = group("Живлення:", [{ v: 3.3 }, { v: 5 }], "u", function (it) { return it.v === 5 ? "5 В (шина 5V)" : "3,3 В (пін STM32)"; });
    var ledBtns = group("Світлодіод:", LEDS.map(function (l) { return { v: l.id, l: l }; }), "led", function (it) { return it.l.name + " ≈ " + n(it.l.uf, 1) + " В"; });
    var serBtns = group("Ряд номіналів:", [{ v: "E12" }, { v: "E24" }], "series", function (it) { return it.v; });
    var maLab = h("label", { for: "ol-ma", style: "font-weight:600" });
    var maIn = h("input", { type: "range", id: "ol-ma", min: 1, max: 30, step: 1, value: S.ma });
    maIn.addEventListener("input", function () { S.ma = +maIn.value; render(); });
    body.appendChild(h("div", null, maLab, maIn));

    var sch = h("div", { class: "ol-sch", role: "img" });
    var res = h("div", { class: "ol-res", "aria-live": "polite" });
    var boxes = h("div");
    var code = h("div", { class: "w-code" });
    body.appendChild(sch); body.appendChild(res); body.appendChild(boxes); body.appendChild(code);

    // ---- дільник ----
    body.appendChild(h("h4", { class: "ol-h" }, "Дільник напруги: Uвих = Uвх × R2 / (R1 + R2)"));
    var inV = h("input", { type: "text", id: "ol-vin", inputmode: "decimal", value: S.vin, autocomplete: "off" });
    var inR1 = h("input", { type: "text", id: "ol-r1", inputmode: "decimal", value: S.r1, autocomplete: "off" });
    var inR2 = h("input", { type: "text", id: "ol-r2", inputmode: "decimal", value: S.r2, autocomplete: "off" });
    body.appendChild(h("div", { class: "w-row" },
      h("label", { for: "ol-vin" }, "Uвх, В "), inV, h("label", { for: "ol-r1" }, "R1, кОм "), inR1, h("label", { for: "ol-r2" }, "R2, кОм "), inR2));
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", onclick: function () { inV.value = "12.6"; inR1.value = "33"; inR2.value = "10"; render(); } }, "3S LiPo: 12.6 В, 33к / 10к"),
      h("button", { type: "button", class: "btn", onclick: function () { inV.value = "12.6"; inR1.value = "10"; inR2.value = "10"; render(); } }, "Помилка: 10к / 10к")));
    var divOut = h("div", { "aria-live": "polite" });
    body.appendChild(divOut);
    [inV, inR1, inR2].forEach(function (e) { e.addEventListener("input", render); });

    function cell(label, val, note) { return h("div", null, h("small", null, label), h("b", null, val), note ? h("small", null, note) : null); }
    function num(s) { s = String(s).trim().replace(",", "."); return /^\d+(\.\d+)?$/.test(s) ? parseFloat(s) : NaN; }

    function drawSch(u, led, rStd, iA, lit) {
      sch.textContent = "";
      var s = svg("svg", { viewBox: "0 0 640 150", "aria-hidden": "true" });
      s.appendChild(svg("path", { d: "M60 40 H210 M330 40 H420 M470 40 H560 V120 H60 V40", class: "ol-w" }));
      s.appendChild(svg("circle", { cx: 60, cy: 40, r: 5, class: "ol-rb" }));
      s.appendChild(svg("text", { x: 20, y: 25, class: "ol-t" }, n(u, 1) + " В"));
      s.appendChild(svg("text", { x: 280, y: 142, class: "ol-t" }, "GND"));
      s.appendChild(svg("rect", { x: 210, y: 28, width: 120, height: 24, rx: 3, class: "ol-rb" }));
      s.appendChild(svg("text", { x: 270, y: 45, class: "ol-t", "text-anchor": "middle" }, rStd ? ohm(rStd) : "R = ?"));
      s.appendChild(svg("text", { x: 270, y: 75, class: "ol-m", "text-anchor": "middle" }, "U на R = " + n(Math.max(0, u - led.uf), 2) + " В"));
      s.appendChild(svg("path", { d: "M420 22 V58 L470 40 Z", class: "ol-led " + (lit ? led.cls : "off") }));
      s.appendChild(svg("line", { x1: 470, y1: 22, x2: 470, y2: 58, class: "ol-w" }));
      s.appendChild(svg("text", { x: 445, y: 75, class: "ol-m", "text-anchor": "middle" }, "Uf = " + n(led.uf, 1) + " В"));
      s.appendChild(svg("text", { x: 400, y: 15, class: "ol-m" }, "анод +   катод −"));
      s.appendChild(svg("text", { x: 100, y: 32, class: "ol-cur" }, "I = " + n(iA * 1000, 1) + " мА →"));
      sch.appendChild(s);
      sch.setAttribute("aria-label", "Схема: " + n(u, 1) + " В, резистор " + (rStd ? ohm(rStd) : "?") + ", світлодіод " + led.name + ", GND");
    }

    function render() {
      var led = LEDS.filter(function (l) { return l.id === S.led; })[0] || LEDS[0];
      var u = S.u === 5 ? 5 : 3.3, ma = S.ma, series = S.series === "E24" ? E24 : E12;
      uBtns.forEach(function (b) { b.setAttribute("aria-pressed", b._v === u ? "true" : "false"); });
      ledBtns.forEach(function (b) { b.setAttribute("aria-pressed", b._v === led.id ? "true" : "false"); });
      serBtns.forEach(function (b) { b.setAttribute("aria-pressed", b._v === S.series ? "true" : "false"); });
      maLab.textContent = "Бажаний струм: " + ma + " мА";
      res.textContent = ""; boxes.textContent = ""; code.textContent = "";
      var headroom = u - led.uf;
      var rNeed = headroom > 0 ? headroom / (ma / 1000) : 0;
      var rStd = rNeed ? pick(rNeed, series) : 0;
      var iA = rStd ? headroom / rStd : 0, pW = iA * iA * rStd;
      drawSch(u, led, rStd, iA, headroom > 0.25);
      if (headroom <= 0) {
        boxes.appendChild(h("div", { class: "ol-box bad" }, "Напруги не вистачає: " + n(u, 1) + " В ≤ Uf " + n(led.uf, 1) + " В — " + led.name + " світлодіод не засвітиться. led_resistor_ohms() поверне 0."));
      } else {
        res.appendChild(cell("R = (U − Uf) / I", ohm(rNeed), "(" + n(u, 1) + " − " + n(led.uf, 1) + ") / " + n(ma / 1000, 3) + " А"));
        res.appendChild(cell("номінал " + S.series + " (≥ R)", ohm(rStd), rStd !== Math.round(rNeed) ? "такого, як " + ohm(rNeed) + ", не продають" : "точно є в ряду"));
        res.appendChild(cell("реальний струм", n(iA * 1000, 2) + " мА", "трохи менший — безпечно"));
        res.appendChild(cell("P = I² × R", n(pW, 3) + " Вт", pW <= 0.25 ? "≤ 0,25 Вт — резистор не гріється" : "> 0,25 Вт — згорить!"));
        if (u === 3.3 && iA * 1000 > PIN_MAX_MA) boxes.appendChild(h("div", { class: "ol-box bad" },
          h("b", null, "⚠ Забагато для піна: "), n(iA * 1000, 1) + " мА > ~20 мА. Пін STM32F446 — сигнал, а не джерело живлення (і сумарно на всі піни ≈ 120 мА). Візьми більший резистор."));
        else if (u === 3.3 && ma > 5) boxes.appendChild(h("div", { class: "ol-box ok" },
          "Для індикатора вистачає 2–5 мА — тому на заняттях ставлять 330 Ом – 1 кОм. З 330 Ом червоний LED від 3,3 В: (3,3 − 2,0) / 330 ≈ 4 мА."));
        if (u === 5) boxes.appendChild(h("div", { class: "ol-box warn" },
          "Пін Nucleo видає лише ≈ 3,3 В. Схема на 5 В — це живлення від шини 5V (як на Arduino Uno); з STM32 таким LED керують через транзистор. На пін STM32 більше 3,3 В не подаємо."));
        if (headroom < 0.5) boxes.appendChild(h("div", { class: "ol-box warn" },
          "Запас напруги лише " + n(headroom, 2) + " В: Uf «гуляє» від екземпляра до екземпляра (синій/білий — 3,0–3,4 В), тож струм буде непередбачуваним або LED ледь світитиме."));
        if (pW > 0.25) boxes.appendChild(h("div", { class: "ol-box bad" }, "Потужність " + n(pW, 2) + " Вт більша за 0,25 Вт звичайного резистора — він перегріється."));
        [["led_resistor_ohms(" + u + ", " + led.uf.toFixed(1) + ", " + ma + ".0)", "/* → " + (+rNeed.toFixed(1)) + " Ом */"],
          ["pick_standard_resistor(" + (+rNeed.toFixed(1)) + ", " + S.series + ", n)", "/* → " + rStd + " Ом */"],
          ["current_amps(" + (+headroom.toFixed(2)) + ", " + rStd + ".0)", "/* → " + (+iA.toFixed(5)) + " А */"],
          ["resistor_power_ok(" + (+iA.toFixed(5)) + ", " + rStd + ".0, 0.25)", "/* → " + (pW <= 0.25 ? "true" : "false") + " */"]].forEach(function (l) {
          code.appendChild(h("span", { class: "ln" }, l[0] + ";   " + l[1]));
        });
      }

      // дільник
      var vin = num(inV.value), r1 = num(inR1.value), r2 = num(inR2.value);
      [[inV, vin], [inR1, r1], [inR2, r2]].forEach(function (p) { p[0].setAttribute("aria-invalid", isNaN(p[1]) ? "true" : "false"); });
      st.set({ u: u, led: led.id, ma: ma, series: S.series, vin: inV.value, r1: inR1.value, r2: inR2.value });
      divOut.textContent = "";
      if (isNaN(vin) || isNaN(r1) || isNaN(r2) || r1 + r2 <= 0) { divOut.appendChild(h("div", { class: "ol-box warn" }, "Введи числа: напругу у вольтах і опори в кілоомах.")); return; }
      var vout = vin * r2 / (r1 + r2), iDiv = vin / ((r1 + r2) * 1000);
      var safe = vout >= 0 && vout <= 3.3 + 0.05;
      var g = h("div", { class: "ol-res" });
      g.appendChild(cell("Uвих = " + n(vin) + " × " + n(r2) + " / " + n(r1 + r2), n(vout, 2) + " В"));
      g.appendChild(cell("струм через дільник", n(iDiv * 1000, 2) + " мА", "великі опори — батарея не розряджається"));
      g.appendChild(cell("множник для програми", "× " + n((r1 + r2) / r2, 2), "Uбат = Uвих × (R1+R2)/R2"));
      divOut.appendChild(g);
      divOut.appendChild(h("div", { class: "ol-box " + (safe ? "ok" : "bad") }, safe ?
        "divider_safe_for_3v3(" + vin + ", " + r1 * 1000 + ", " + r2 * 1000 + ") → true: " + n(vout, 2) + " В можна подавати на АЦП (урок 6)." :
        "divider_safe_for_3v3(...) → false: " + n(vout, 2) + " В > 3,3 В — пін Nucleo може згоріти! Збільш R1 або зменш R2."));
    }
    render();
  });
})();
