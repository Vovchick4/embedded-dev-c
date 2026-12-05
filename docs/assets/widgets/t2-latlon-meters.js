/* Віджет теми 2, урок 8: зсув у метрах ↔ широта/довгота, точність float і double. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";

  /* core:begin — формули example.c уроку 8 */
  var PI = 3.14159265358979323846, METERS_PER_DEG_LAT = 111320.0;
  function degToRad(d) { return d * PI / 180.0; }
  function metersPerDegLon(lat) { return METERS_PER_DEG_LAT * Math.cos(degToRad(lat)); }
  function offsetMeters(p, north, east) {
    return { lat: p.lat + north / METERS_PER_DEG_LAT, lon: p.lon + east / metersPerDegLon(p.lat) };
  }
  function toNorthEast(home, p) {
    return { north: (p.lat - home.lat) * METERS_PER_DEG_LAT, east: (p.lon - home.lon) * metersPerDegLon(home.lat) };
  }
  /* nextafterf(x, +inf) - x : крок float біля x (x > 0) */
  function floatStepUp(x) {
    var f = new Float32Array(1), u = new Uint32Array(f.buffer);
    f[0] = x; var a = f[0]; u[0] = u[0] + 1; return f[0] - a;
  }
  /* core:end */

  var HOME0 = { lat: 50.450100, lon: 30.523400 };
  function f6(x) { return x.toFixed(6); }
  function f2(x) { return (Math.abs(x) < 0.005 ? 0 : x).toFixed(2); }
  function cm(m) { return Math.abs(m) < 1 ? (m * 100).toFixed(1) + " см" : m.toFixed(2) + " м"; }
  function sv(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  EDC.register("t2-latlon-meters", "метри ↔ широта і довгота біля home", function (body) {
    body.classList.add("wid-t2-latlon-meters");
    body.appendChild(h("style", null,
      ".wid-t2-latlon-meters input{font:inherit;font-family:var(--mono);padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text);width:130px}" +
      ".wid-t2-latlon-meters .ll-wrap{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}" +
      ".wid-t2-latlon-meters svg{width:100%;max-width:320px;height:auto;background:var(--bg);border:1px solid var(--line);border-radius:10px;cursor:crosshair;flex:0 0 auto}" +
      ".wid-t2-latlon-meters .ll-side{flex:1 1 280px;min-width:0}" +
      ".wid-t2-latlon-meters .ll-g{stroke:var(--line);stroke-width:1}" +
      ".wid-t2-latlon-meters .ll-ax{fill:var(--muted);font:10px var(--mono)}" +
      ".wid-t2-latlon-meters .ll-home{fill:var(--accent)}" +
      ".wid-t2-latlon-meters .ll-tgt{fill:var(--bad)}" +
      ".wid-t2-latlon-meters .ll-v{stroke:var(--bad);stroke-width:2;stroke-dasharray:5 3}" +
      ".wid-t2-latlon-meters .ll-n{fill:var(--text);font:700 13px var(--mono)}" +
      ".wid-t2-latlon-meters .ll-out{font:14px/1.7 var(--mono);background:var(--surface-2);border-radius:10px;padding:8px 12px;overflow-x:auto}" +
      ".wid-t2-latlon-meters .ll-out b{color:var(--accent)}" +
      ".wid-t2-latlon-meters .ll-sec{font-weight:600;margin:12px 0 4px}" +
      ".wid-t2-latlon-meters .ll-tbl{overflow-x:auto}.wid-t2-latlon-meters table{display:table;font-size:14px;margin:6px 0}.wid-t2-latlon-meters th{white-space:normal}" +
      ".wid-t2-latlon-meters td,.wid-t2-latlon-meters th{padding:4px 8px;border-bottom:1px solid var(--line);text-align:left}" +
      ".wid-t2-latlon-meters td.r{text-align:right;font-family:var(--mono)}" +
      ".wid-t2-latlon-meters .ll-bad{color:var(--bad);font-weight:600}"));

    var st = EDC.store("t2-latlon-meters", { north: 100, east: 200 });
    var S = st.get();
    var home = { lat: HOME0.lat, lon: HOME0.lon };
    var north = typeof S.north === "number" ? S.north : 100, east = typeof S.east === "number" ? S.east : 200;

    body.appendChild(h("p", { class: "w-hint" },
      "Home — точка з уроку (Київ, 50.450100, 30.523400). Введи зсув на північ і схід у метрах (або клікни на сітці) — " +
      "отримаєш нові lat/lon. Нижче — зворотна задача і скільки точності губить float."));

    var wrap = h("div", { class: "ll-wrap" });
    var svg = sv("svg", { viewBox: "0 0 320 320", role: "img", tabindex: "-1" });
    var side = h("div", { class: "ll-side" });
    wrap.appendChild(svg); wrap.appendChild(side); body.appendChild(wrap);

    var inN = h("input", { type: "number", id: "ll-n", step: "1" });
    var inE = h("input", { type: "number", id: "ll-e", step: "1" });
    [inN, inE].forEach(function (i) { i.addEventListener("input", function () {
      var a = parseFloat(inN.value), b = parseFloat(inE.value);
      if (isNaN(a) || isNaN(b) || Math.abs(a) > 1e6 || Math.abs(b) > 1e6) { i.setAttribute("aria-invalid", "true"); return; }
      i.setAttribute("aria-invalid", "false"); north = a; east = b; render("ne");
    }); });
    side.appendChild(h("div", { class: "ll-sec" }, "Метри → координати: offset_meters()"));
    side.appendChild(h("div", { class: "w-row" }, h("label", { for: "ll-n" }, "north, м"), inN));
    side.appendChild(h("div", { class: "w-row" }, h("label", { for: "ll-e" }, "east, м"), inE));
    var presets = h("div", { class: "w-row" });
    [[100, 200, "100 N, 200 E (урок)"], [1000, 0, "1 км на північ"], [0, 1000, "1 км на схід"], [-300, -150, "на південний захід"]].forEach(function (p) {
      presets.appendChild(h("button", { type: "button", class: "btn", "data-pre": p[0] + "," + p[1], onclick: function () { north = p[0]; east = p[1]; render("all"); } }, p[2]));
    });
    side.appendChild(presets);
    var out1 = h("div", { class: "ll-out", "aria-live": "polite", "data-out": "fwd" });
    side.appendChild(out1);

    body.appendChild(h("div", { class: "ll-sec" }, "Координати → метри: to_north_east()"));
    var inLat = h("input", { type: "number", id: "ll-lat", step: "0.000001" });
    var inLon = h("input", { type: "number", id: "ll-lon", step: "0.000001" });
    [inLat, inLon].forEach(function (i) { i.addEventListener("input", function () {
      var la = parseFloat(inLat.value), lo = parseFloat(inLon.value);
      if (isNaN(la) || isNaN(lo) || Math.abs(la) > 89 || Math.abs(lo) > 180) { i.setAttribute("aria-invalid", "true"); return; }
      i.setAttribute("aria-invalid", "false");
      var ne = toNorthEast(home, { lat: la, lon: lo }); north = ne.north; east = ne.east; render("ll");
    }); });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "ll-lat" }, "lat"), inLat, h("label", { for: "ll-lon" }, "lon"), inLon));
    var out2 = h("div", { class: "ll-out", "data-out": "back" });
    body.appendChild(out2);

    body.appendChild(h("div", { class: "ll-sec" }, "Скільки метрів у малих частках градуса"));
    var tbl = h("tbody");
    body.appendChild(h("div", { class: "ll-tbl" }, h("table", null, h("thead", null, h("tr", null, h("th", null, "Частка градуса"), h("th", null, "по широті (N–S)"), h("th", null, "по довготі (E–W) тут"))), tbl)));

    body.appendChild(h("div", { class: "ll-sec" }, "float проти double для цієї точки"));
    var out3 = h("div", { class: "ll-out", "data-out": "float" });
    body.appendChild(out3);
    var code = h("div", { class: "w-code", style: "margin-top:8px" });
    body.appendChild(code);

    svg.addEventListener("click", function (e) {
      var r = svg.getBoundingClientRect(), x = (e.clientX - r.left) * 320 / r.width, y = (e.clientY - r.top) * 320 / r.height;
      var sc = scale();
      east = Math.round((x - 160) / sc); north = Math.round((160 - y) / sc); render("all");
    });
    function scale() { var m = Math.max(500, Math.abs(north) * 1.15, Math.abs(east) * 1.15); return 140 / m; }
    function niceStep(m) { var s = [100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000]; for (var i = 0; i < s.length; i++) if (m / s[i] <= 6) return s[i]; return 200000; }

    function render(src) {
      st.set({ north: north, east: east });
      var tgt = offsetMeters(home, north, east), back = toNorthEast(home, tgt), mlon = metersPerDegLon(home.lat);
      if (src !== "ne" || document.activeElement !== inN) inN.value = String(Math.round(north * 100) / 100);
      if (src !== "ne" || document.activeElement !== inE) inE.value = String(Math.round(east * 100) / 100);
      if (src !== "ll") { inLat.value = f6(tgt.lat); inLon.value = f6(tgt.lon); }

      out1.textContent = "";
      out1.appendChild(h("div", null, "Δlat = " + f2(north) + " / 111320 = " + (north / METERS_PER_DEG_LAT).toFixed(6) + "°"));
      out1.appendChild(h("div", null, "1° довготи тут = 111320 · cos(" + home.lat.toFixed(4) + "°) = " + mlon.toFixed(1) + " м"));
      out1.appendChild(h("div", null, "Δlon = " + f2(east) + " / " + mlon.toFixed(1) + " = " + (east / mlon).toFixed(6) + "°"));
      out1.appendChild(h("div", null, "Ціль: ", h("b", { "data-out": "target" }, f6(tgt.lat) + ", " + f6(tgt.lon))));

      out2.textContent = "";
      var la = parseFloat(inLat.value), lo = parseFloat(inLon.value);
      if (src !== "ll") { la = tgt.lat; lo = tgt.lon; }
      var ne2 = toNorthEast(home, { lat: la, lon: lo });
      out2.appendChild(h("div", null, "north = (" + f6(la) + " − " + f6(home.lat) + ") · 111320 = ", h("b", { "data-out": "bn" }, f2(ne2.north) + " м")));
      out2.appendChild(h("div", null, "east  = (" + f6(lo) + " − " + f6(home.lon) + ") · " + mlon.toFixed(1) + " = ", h("b", { "data-out": "be" }, f2(ne2.east) + " м")));
      if (src !== "ll") {
        var r6 = toNorthEast(home, { lat: +f6(tgt.lat), lon: +f6(tgt.lon) }), dd = Math.sqrt(Math.pow(r6.north - ne2.north, 2) + Math.pow(r6.east - ne2.east, 2));
        out2.appendChild(h("div", { class: "w-hint" }, "Це з точного double. Якщо взяти координати, округлені до 6 знаків (як у полях), вийде north = " + f2(r6.north) + ", east = " + f2(r6.east) + " — різниця " + cm(dd) + "."));
      }
      out2.appendChild(h("div", { class: "w-hint" }, "Пласке наближення: точне до кількох кілометрів. Для далеких точок — гаверсинус (урок 9)."));

      tbl.textContent = "";
      [[1e-2, "0.01°"], [1e-4, "0.0001°"], [1e-6, "0.000001° (6 знаків, %.6f)"], [1e-7, "1e-7° (одиниця MAVLink, int32 × 10⁷)"]].forEach(function (r) {
        tbl.appendChild(h("tr", null, h("td", null, r[1]), h("td", { class: "r", "data-deg": String(r[0]) }, cm(r[0] * METERS_PER_DEG_LAT)), h("td", { class: "r" }, cm(r[0] * mlon))));
      });

      var lf = Math.fround(tgt.lat), lof = Math.fround(tgt.lon);
      var errN = (lf - tgt.lat) * METERS_PER_DEG_LAT, errE = (lof - tgt.lon) * mlon;
      var stepLat = floatStepUp(tgt.lat), stepLon = floatStepUp(Math.abs(tgt.lon));
      var i7lat = Math.round(tgt.lat * 1e7), i7lon = Math.round(tgt.lon * 1e7);
      out3.textContent = "";
      out3.appendChild(h("div", null, "double lat = " + tgt.lat.toFixed(9) + "   lon = " + tgt.lon.toFixed(9)));
      out3.appendChild(h("div", null, "float  lat = " + lf.toFixed(9) + "   lon = " + lof.toFixed(9)));
      out3.appendChild(h("div", null, "Похибка float: ", h("span", { class: "ll-bad", "data-out": "ferr" }, cm(Math.sqrt(errN * errN + errE * errE))), " (" + cm(Math.abs(errN)) + " по N, " + cm(Math.abs(errE)) + " по E)"));
      out3.appendChild(h("div", null, "Крок float біля lat: " + stepLat.toFixed(7) + "° = ", h("b", { "data-out": "fstep" }, (stepLat * METERS_PER_DEG_LAT).toFixed(2) + " м"), "; біля lon: " + stepLon.toFixed(7) + "° = " + (stepLon * mlon).toFixed(2) + " м"));
      out3.appendChild(h("div", null, "MAVLink int32: lat = " + i7lat + ", lon = " + i7lon + " → похибка ≤ 0.5·10⁻⁷° ≈ " + cm(0.5e-7 * METERS_PER_DEG_LAT)));
      out3.appendChild(h("div", { class: "w-hint" }, "У float ~7 значущих цифр: на «50.45…» на дробову частину лишається 5 — тобто крок ~0.4 м. Тому координати — у double або в цілих int32 (градуси × 10⁷)."));

      code.textContent = "";
      ["GeoPoint home = {" + f6(home.lat) + ", " + f6(home.lon) + "};",
        "GeoPoint target = offset_meters(home, " + f2(north) + ", " + f2(east) + ");",
        "printf(\"%.6f, %.6f\\n\", target.lat, target.lon);   // " + f6(tgt.lat) + ", " + f6(tgt.lon),
        "Vec2 back = to_north_east(home, target);           // north=" + f2(back.north) + " east=" + f2(back.east),
        "float lat_f = (float)target.lat;                    // " + lf.toFixed(7) + " — зсув " + cm(Math.abs(errN))].forEach(function (l, i) {
        code.appendChild(h("span", { class: "ln" + (i === 2 ? " cur" : i === 4 ? " hit" : "") }, l));
      });

      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var sc = scale(), stp = niceStep(140 / sc);
      for (var g = -Math.floor(160 / sc / stp) * stp; g * sc <= 160; g += stp) {
        var p = 160 + g * sc;
        svg.appendChild(sv("line", { x1: p, x2: p, y1: 0, y2: 320, class: "ll-g" }));
        svg.appendChild(sv("line", { y1: p, y2: p, x1: 0, x2: 320, class: "ll-g" }));
      }
      svg.appendChild(sv("text", { x: 6, y: 314, class: "ll-ax" }, "клітинка " + (stp >= 1000 ? stp / 1000 + " км" : stp + " м")));
      svg.appendChild(sv("text", { x: 152, y: 16, class: "ll-n" }, "N"));
      svg.appendChild(sv("text", { x: 304, y: 156, class: "ll-n" }, "E"));
      var tx = 160 + east * sc, ty = 160 - north * sc;
      svg.appendChild(sv("line", { x1: 160, y1: 160, x2: tx, y2: ty, class: "ll-v" }));
      svg.appendChild(sv("circle", { cx: 160, cy: 160, r: 6, class: "ll-home" }));
      svg.appendChild(sv("text", { x: 168, y: 176, class: "ll-ax" }, "home"));
      svg.appendChild(sv("circle", { cx: tx, cy: ty, r: 6, class: "ll-tgt" }));
      svg.setAttribute("aria-label", "Сітка навколо home, ціль " + f2(north) + " м на північ і " + f2(east) + " м на схід");
    }
    render("all");
  });
})();
