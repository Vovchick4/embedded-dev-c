/* Віджет теми 2, урок 9: Піфагор проти гаверсинуса, курс (bearing) і ETA. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";

  /* core:begin — формули example.c уроку 9 */
  var PI = 3.14159265358979323846, EARTH_RADIUS_M = 6371000.0, METERS_PER_DEG_LAT = 111320.0;
  function degToRad(d) { return d * PI / 180.0; }
  function radToDeg(r) { return r * 180.0 / PI; }
  function fmod(a, b) { return a % b; }   /* для додатного b у JS % поводиться як fmod */
  function distanceFlat(a, b) {
    var north = (b.lat - a.lat) * METERS_PER_DEG_LAT;
    var east = (b.lon - a.lon) * METERS_PER_DEG_LAT * Math.cos(degToRad(a.lat));
    return Math.sqrt(north * north + east * east);
  }
  function haversine(a, b) {
    var lat1 = degToRad(a.lat), lat2 = degToRad(b.lat), dLat = lat2 - lat1, dLon = degToRad(b.lon - a.lon);
    var hh = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    var c = 2 * Math.atan2(Math.sqrt(hh), Math.sqrt(1 - hh));
    return EARTH_RADIUS_M * c;
  }
  function bearing(a, b) {
    var lat1 = degToRad(a.lat), lat2 = degToRad(b.lat), dLon = degToRad(b.lon - a.lon);
    var y = Math.sin(dLon) * Math.cos(lat2);
    var x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
    return fmod(radToDeg(Math.atan2(y, x)) + 360.0, 360.0);
  }
  /* core:end */

  var P = {
    home: { lat: 50.450100, lon: 30.523400 }, wp: { lat: 50.454600, lon: 30.529800 },
    lviv: { lat: 49.839700, lon: 24.029700 }, north: { lat: 50.46, lon: 30.5234 }, end: { lat: 50.453100, lon: 30.527400 }
  };
  var PRESETS = [
    ["Home → WP", "home", "wp", 11.8], ["WP → Home", "wp", "home", 11.8], ["Home → Львів", "home", "lviv", 15],
    ["Рівно на північ", "home", "north", 10], ["Кінець треку → WP (ETA)", "end", "wp", 11.8]
  ];
  var DIRS = ["Пн", "Пн-Сх", "Сх", "Пд-Сх", "Пд", "Пд-Зх", "Зх", "Пн-Зх"];
  function f1(x) { return x.toFixed(1); }
  function dist(m) { return m >= 10000 ? f1(m / 1000) + " км" : f1(m) + " м"; }
  function sv(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function dur(s) {
    if (s < 120) return f1(s) + " с";
    if (s < 7200) return Math.floor(s / 60) + " хв " + Math.round(s % 60) + " с";
    return Math.floor(s / 3600) + " год " + Math.round((s % 3600) / 60) + " хв";
  }

  EDC.register("t2-haversine", "відстань, курс і час прибуття між двома точками", function (body) {
    body.classList.add("wid-t2-haversine");
    body.appendChild(h("style", null,
      ".wid-t2-haversine input{font:inherit;font-family:var(--mono);padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text);width:120px}" +
      ".wid-t2-haversine .hv-pts{display:grid;grid-template-columns:auto auto auto;gap:6px 10px;align-items:center}" +
      ".wid-t2-haversine .hv-wrap{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start;margin-top:8px}" +
      ".wid-t2-haversine svg{width:100%;height:auto;background:var(--bg);border:1px solid var(--line);border-radius:10px}" +
      ".wid-t2-haversine .hv-map{flex:1 1 260px;max-width:300px;cursor:crosshair}" +
      ".wid-t2-haversine .hv-cmp{flex:0 1 200px;max-width:200px}" +
      ".wid-t2-haversine .hv-g{stroke:var(--line);stroke-width:1;fill:none}" +
      ".wid-t2-haversine .hv-t{fill:var(--muted);font:11px var(--mono)}" +
      ".wid-t2-haversine .hv-tb{fill:var(--text);font:700 14px var(--mono);text-anchor:middle;dominant-baseline:middle}" +
      ".wid-t2-haversine .hv-a{fill:var(--accent)}.wid-t2-haversine .hv-b{fill:var(--bad)}" +
      ".wid-t2-haversine .hv-l{stroke:var(--accent);stroke-width:2.5}" +
      ".wid-t2-haversine .hv-arrow{fill:var(--bad)}" +
      ".wid-t2-haversine .hv-res{flex:1 1 260px;min-width:0}" +
      ".wid-t2-haversine .hv-out{font:14px/1.75 var(--mono);background:var(--surface-2);border-radius:10px;padding:8px 12px;overflow-x:auto}" +
      ".wid-t2-haversine .hv-out b{color:var(--accent)}" +
      ".wid-t2-haversine .hv-warn{color:var(--bad);font-weight:600}" +
      ".wid-t2-haversine .hv-pre .btn{font-size:13px;padding:5px 9px}"));

    var st = EDC.store("t2-haversine", { a: P.home, b: P.wp, v: 11.8 });
    var S = st.get();
    function okP(p) { return p && typeof p.lat === "number" && typeof p.lon === "number" && Math.abs(p.lat) <= 89 && Math.abs(p.lon) <= 180; }
    var A = okP(S.a) ? S.a : P.home, B = okP(S.b) ? S.b : P.wp, speed = typeof S.v === "number" && S.v >= 0 ? S.v : 11.8;

    body.appendChild(h("p", { class: "w-hint" },
      "Обери приклад з уроку або введи координати A і B (градуси, + північ / + схід). Клік на схемі переставляє B. " +
      "Порівняй пласку формулу з гаверсинусом: на сотнях метрів різниця мізерна, на сотнях кілометрів — кілометри."));
    var pre = h("div", { class: "w-row hv-pre" });
    PRESETS.forEach(function (p, i) {
      pre.appendChild(h("button", { type: "button", class: "btn", "data-pre": String(i), onclick: function () { A = P[p[1]]; B = P[p[2]]; speed = p[3]; render(); } }, p[0]));
    });
    body.appendChild(pre);

    var inp = {};
    var grid = h("div", { class: "hv-pts" });
    grid.appendChild(h("span")); grid.appendChild(h("span", { class: "w-hint" }, "lat")); grid.appendChild(h("span", { class: "w-hint" }, "lon"));
    ["A", "B"].forEach(function (k) {
      grid.appendChild(h("b", null, k));
      ["lat", "lon"].forEach(function (f) {
        var i = h("input", { type: "number", step: "0.000001", id: "hv-" + k + f, "aria-label": k + " " + f });
        i.addEventListener("input", function () {
          var v = parseFloat(i.value);
          if (isNaN(v) || Math.abs(v) > (f === "lat" ? 89 : 180)) { i.setAttribute("aria-invalid", "true"); return; }
          i.setAttribute("aria-invalid", "false");
          var p = k === "A" ? A : B, np = { lat: p.lat, lon: p.lon }; np[f] = v;
          if (k === "A") A = np; else B = np;
          render(i);
        });
        inp[k + f] = i; grid.appendChild(i);
      });
    });
    body.appendChild(grid);
    var spIn = h("input", { type: "number", id: "hv-v", step: "0.1", min: "0", style: "width:90px" });
    spIn.addEventListener("input", function () { var v = parseFloat(spIn.value); if (isNaN(v) || v < 0) { spIn.setAttribute("aria-invalid", "true"); return; } spIn.setAttribute("aria-invalid", "false"); speed = v; render(spIn); });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "hv-v" }, "Швидкість, м/с:"), spIn,
      h("button", { type: "button", class: "btn", "data-act": "swap", onclick: function () { var t = A; A = B; B = t; render(); } }, "A ⇄ B"),
      h("button", { type: "button", class: "btn", "data-act": "hover", onclick: function () { speed = 0; render(); } }, "Дрон висить (0 м/с)")));

    var wrap = h("div", { class: "hv-wrap" });
    var map = sv("svg", { viewBox: "0 0 300 300", class: "hv-map", role: "img" });
    var cmp = sv("svg", { viewBox: "0 0 200 200", class: "hv-cmp", role: "img" });
    var res = h("div", { class: "hv-res" });
    var out = h("div", { class: "hv-out", "aria-live": "polite", "data-out": "res" });
    res.appendChild(out);
    wrap.appendChild(map); wrap.appendChild(cmp); wrap.appendChild(res);
    body.appendChild(wrap);
    var code = h("div", { class: "w-code", style: "margin-top:10px" });
    body.appendChild(code);

    var span = 1000;
    map.addEventListener("click", function (e) {
      var r = map.getBoundingClientRect(), x = (e.clientX - r.left) * 300 / r.width, y = (e.clientY - r.top) * 300 / r.height;
      var sc = 130 / span, east = (x - 150) / sc, north = (150 - y) / sc;
      B = { lat: Math.round((A.lat + north / METERS_PER_DEG_LAT) * 1e6) / 1e6,
        lon: Math.round((A.lon + east / (METERS_PER_DEG_LAT * Math.cos(degToRad(A.lat)))) * 1e6) / 1e6 };
      render();
    });

    function render(src) {
      st.set({ a: A, b: B, v: speed });
      ["A", "B"].forEach(function (k) { ["lat", "lon"].forEach(function (f) { var i = inp[k + f]; if (i !== src) i.value = (k === "A" ? A : B)[f].toFixed(6); }); });
      if (spIn !== src) spIn.value = String(speed);
      var fl = distanceFlat(A, B), hv = haversine(A, B), br = bearing(A, B), back = bearing(B, A);
      var diff = hv > 0 ? (fl - hv) / hv * 100 : 0;

      out.textContent = "";
      out.appendChild(h("div", null, "пласка (Піфагор): ", h("b", { "data-out": "flat" }, dist(fl))));
      out.appendChild(h("div", null, "гаверсинус:       ", h("b", { "data-out": "hav" }, dist(hv))));
      out.appendChild(h("div", { class: Math.abs(fl - hv) > 100 ? "hv-warn" : "" }, "різниця: " + dist(Math.abs(fl - hv)) + " (" + (diff >= 0 ? "+" : "") + diff.toFixed(2) + "%)"));
      out.appendChild(h("div", null, "курс A→B: ", h("b", { "data-out": "brg" }, f1(br) + "°"), "  (" + DIRS[Math.round(br / 45) % 8] + ")"));
      out.appendChild(h("div", null, "зворотний B→A: ", h("span", { "data-out": "back" }, f1(back) + "°")));
      var eta = speed > 0 ? hv / speed : null;
      out.appendChild(h("div", null, "ETA = " + f1(hv) + " / " + speed + " = ", eta === null ?
        h("span", { class: "hv-warn", "data-out": "eta" }, "не визначено") : h("b", { "data-out": "eta" }, dur(eta))));
      if (eta === null) out.appendChild(h("div", { class: "w-hint" }, "Швидкість 0: у C " + f1(hv) + " / 0.0 мовчки дає inf. Перевіряй speed перед діленням (у вправі 6 — код −1)."));
      else out.appendChild(h("div", { class: "w-hint" }, (speed * 3.6).toFixed(1) + " км/год"));
      if (Math.abs(br - back) > 180.5 || Math.abs(Math.abs(br - back) - 180) > 0.5) out.appendChild(h("div", { class: "w-hint" }, "На великих відстанях зворотний курс ≠ курс ± 180°: велике коло на кулі «вигинається»."));

      code.textContent = "";
      ["GeoPoint a = {" + A.lat.toFixed(6) + ", " + A.lon.toFixed(6) + "};", "GeoPoint b = {" + B.lat.toFixed(6) + ", " + B.lon.toFixed(6) + "};",
        "printf(\"пласка %.1f м, гаверсинус %.1f м\\n\", distance_flat(a, b), haversine(a, b));",
        "// → пласка " + f1(fl) + " м, гаверсинус " + f1(hv) + " м",
        "printf(\"курс %.1f град\\n\", bearing(a, b));   // → курс " + f1(br) + " град"].forEach(function (l, i) {
        code.appendChild(h("span", { class: "ln" + (i === 3 || i === 4 ? " cur" : "") }, l));
      });

      /* схема: A у центрі, B — у пласких метрах */
      var north = (B.lat - A.lat) * METERS_PER_DEG_LAT, east = (B.lon - A.lon) * METERS_PER_DEG_LAT * Math.cos(degToRad(A.lat));
      var r = Math.max(Math.abs(north), Math.abs(east), 1);
      var steps = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000, 2000000, 5000000];
      span = steps[steps.length - 1];
      for (var k = 0; k < steps.length; k++) if (r * 1.1 <= steps[k]) { span = steps[k]; break; }
      var sc = 130 / span;
      while (map.firstChild) map.removeChild(map.firstChild);
      [0.5, 1].forEach(function (q) { map.appendChild(sv("circle", { cx: 150, cy: 150, r: 130 * q, class: "hv-g" })); });
      map.appendChild(sv("line", { x1: 150, y1: 10, x2: 150, y2: 290, class: "hv-g" }));
      map.appendChild(sv("line", { x1: 10, y1: 150, x2: 290, y2: 150, class: "hv-g" }));
      map.appendChild(sv("text", { x: 155, y: 22, class: "hv-t" }, "N"));
      map.appendChild(sv("text", { x: 6, y: 296, class: "hv-t" }, "коло: " + (span >= 1000 ? span / 1000 + " км" : span + " м")));
      var bx = 150 + east * sc, by = 150 - north * sc;
      map.appendChild(sv("line", { x1: 150, y1: 150, x2: bx, y2: by, class: "hv-l" }));
      map.appendChild(sv("circle", { cx: 150, cy: 150, r: 6, class: "hv-a" }));
      map.appendChild(sv("circle", { cx: bx, cy: by, r: 6, class: "hv-b" }));
      map.appendChild(sv("text", { x: 140, y: 168, class: "hv-t" }, "A"));
      map.appendChild(sv("text", { x: bx + 8, y: by - 6, class: "hv-t" }, "B"));
      map.setAttribute("aria-label", "Схема: B на " + Math.round(north) + " м на північ і " + Math.round(east) + " м на схід від A");

      while (cmp.firstChild) cmp.removeChild(cmp.firstChild);
      cmp.appendChild(sv("circle", { cx: 100, cy: 100, r: 80, class: "hv-g" }));
      for (var d = 0; d < 360; d += 30) {
        var a = degToRad(d), r1 = d % 90 === 0 ? 68 : 74;
        cmp.appendChild(sv("line", { x1: 100 + r1 * Math.sin(a), y1: 100 - r1 * Math.cos(a), x2: 100 + 80 * Math.sin(a), y2: 100 - 80 * Math.cos(a), class: "hv-g" }));
      }
      [["N", 0], ["E", 90], ["S", 180], ["W", 270]].forEach(function (x) {
        var a2 = degToRad(x[1]); cmp.appendChild(sv("text", { x: 100 + 56 * Math.sin(a2), y: 100 - 56 * Math.cos(a2), class: "hv-tb" }, x[0]));
      });
      var g = sv("g", { transform: "rotate(" + br.toFixed(2) + " 100 100)" });
      g.appendChild(sv("path", { d: "M100 22 L108 46 L102 44 L102 110 L98 110 L98 44 L92 46 Z", class: "hv-arrow" }));
      cmp.appendChild(g);
      cmp.appendChild(sv("text", { x: 100, y: 192, class: "hv-tb", style: "font-size:13px" }, f1(br) + "°"));
      cmp.setAttribute("aria-label", "Компас: курс " + f1(br) + " градусів");
    }
    render();
  });
})();
