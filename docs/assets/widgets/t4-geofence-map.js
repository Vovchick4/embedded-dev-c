/* Тема 4, урок 6. Карта в локальних метрах навколо дому: маршрут, кругова геозона (FENCE_RADIUS),
 * заборонений полігон; «точка в колі» і ray casting (як geo_in_circle / geo_in_polygon з уроку) з
 * візуалізацією променя; політ по маршруту, порушення → FENCE_ACTION, RTL по прямій. */
(function () {
  "use strict";
  var h = EDC.h;
  var NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    for (var i = 2; i < arguments.length; i++) if (arguments[i]) el.appendChild(arguments[i]);
    return el;
  }

  var CSS =
    ".wid-t4-geofence-map .gm-grid{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:14px;align-items:start}" +
    "@media (max-width:860px){.wid-t4-geofence-map .gm-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-t4-geofence-map svg{width:100%;max-width:520px;display:block;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;touch-action:manipulation;cursor:crosshair}" +
    ".wid-t4-geofence-map .gm-modes .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-t4-geofence-map .gm-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:14px;margin:6px 0}" +
    ".wid-t4-geofence-map .gm-row input[type=number]{width:5em;font:14px var(--mono)}" +
    ".wid-t4-geofence-map .gm-row select{font-size:14px}" +
    ".wid-t4-geofence-map .gm-box{padding:8px 12px;border-radius:8px;background:var(--surface-2);font-size:14px;margin:6px 0;line-height:1.5}" +
    ".wid-t4-geofence-map .gm-tw{overflow-x:auto}" +
    ".wid-t4-geofence-map table{display:table;width:auto;font:12.5px var(--mono);margin:4px 0}" +
    ".wid-t4-geofence-map td,.wid-t4-geofence-map th{padding:2px 7px;white-space:nowrap}" +
    ".wid-t4-geofence-map tr.gm-hit td{background:var(--warn-soft)}" +
    ".wid-t4-geofence-map .w-term{min-height:90px;max-height:200px;overflow-y:auto;white-space:pre-wrap;font-size:13px}" +
    ".wid-t4-geofence-map .gm-leg{font-size:12.5px;color:var(--muted);display:flex;flex-wrap:wrap;gap:4px 12px;margin:4px 0}" +
    ".wid-t4-geofence-map .gm-sw{display:inline-block;width:14px;height:4px;vertical-align:middle;margin-right:4px;border-radius:2px}";

  var LIM = 125;
  var DEF_ROUTE = [[20, -30], [60, 20], [95, 60]];
  var POLY_RECT = [[30, 10], [30, 40], [50, 40], [50, 10]];
  var POLY_L = [[-20, -70], [-20, -10], [-40, -10], [-40, -50], [-70, -50], [-70, -70]];

  function inCircle(p, c, r) { var dn = p[0] - c[0], de = p[1] - c[1]; return dn * dn + de * de <= r * r; }
  /* Те саме, що geo_in_polygon у уроці 6; trace — кроки для показу */
  function inPoly(p, poly, trace) {
    if (!poly || poly.length < 3) return false;
    var inside = false, j = poly.length - 1;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[j], row = { i: i, j: j, straddle: (a[0] > p[0]) !== (b[0] > p[0]), cross: null, flip: false };
      if (row.straddle) {
        row.cross = a[1] + (p[0] - a[0]) * (b[1] - a[1]) / (b[0] - a[0]);
        if (p[1] < row.cross) { inside = !inside; row.flip = true; }
      }
      row.inside = inside;
      if (trace) trace.push(row);
      j = i;
    }
    return inside;
  }
  function f1(x) { return (Math.round(x * 10) / 10).toFixed(1); }

  EDC.register("t4-geofence-map", "маршрут, геозона, ray casting і RTL по прямій", function (body) {
    var wrap = h("div", { class: "wid-t4-geofence-map" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("t4-geofence-map", null);
    var S0 = st.get() || {};
    var route = Array.isArray(S0.route) ? S0.route : DEF_ROUTE.map(function (p) { return p.slice(); });
    var poly = Array.isArray(S0.poly) ? S0.poly : POLY_RECT.map(function (p) { return p.slice(); });
    var radius = S0.radius || 80, action = S0.action === undefined ? 1 : S0.action;
    var probe = S0.probe || [40, 25];
    var mode = "route", fly = null, newPoly = null;

    wrap.appendChild(h("p", { class: "w-hint" },
      "Клікни по карті: додається точка маршруту (або вершина полігона, або точка перевірки — обери режим). " +
      "Промінь на схід від точки перевірки показує ray casting. «Летіти» — дрон пройде маршрут; вихід за коло вмикає FENCE_ACTION."));

    var modeBtns = [["route", "Клік: точка маршруту"], ["poly", "Клік: вершина полігона"], ["probe", "Клік: точка перевірки"]].map(function (m) {
      return h("button", { type: "button", class: "btn", "data-m": m[0], onclick: function () { mode = m[0]; if (m[0] === "poly") { newPoly = []; } paint(); } }, m[1]);
    });
    wrap.appendChild(h("div", { class: "w-row gm-modes", role: "group", "aria-label": "Що додає клік" }, modeBtns));

    var svg = s("svg", { viewBox: (-LIM) + " " + (-LIM) + " " + (2 * LIM) + " " + (2 * LIM), role: "img", "aria-label": "Карта: дім у центрі, північ угорі, схід праворуч, сітка 20 м" });
    var info = h("div", { "aria-live": "polite" });
    var trace = h("div", { class: "gm-tw" });
    var term = h("div", { class: "w-term", "aria-label": "Журнал польоту", "aria-live": "polite" });

    var rIn = h("input", { type: "range", min: 30, max: 120, step: 5, value: radius, id: "gm-r" });
    var rV = h("b", { style: "font-family:var(--mono)" });
    rIn.addEventListener("input", function () { radius = +rIn.value; paint(); });
    var actSel = h("select", { id: "gm-act" }, h("option", { value: 0 }, "0 — лише повідомити"), h("option", { value: 1 }, "1 — RTL (або LAND)"), h("option", { value: 2 }, "2 — завжди LAND"));
    actSel.value = String(action);
    actSel.addEventListener("change", function () { action = +actSel.value; paint(); });
    var nIn = h("input", { type: "number", id: "gm-n", value: 0, step: 5, "aria-label": "північ, м" });
    var eIn = h("input", { type: "number", id: "gm-e", value: 0, step: 5, "aria-label": "схід, м" });
    var flyBtn = h("button", { type: "button", class: "btn primary", onclick: startFly }, "Летіти ▶");

    var left = h("div", null, svg,
      h("div", { class: "gm-leg" },
        h("span", null, h("span", { class: "gm-sw", style: "background:var(--accent)" }), "маршрут"),
        h("span", null, h("span", { class: "gm-sw", style: "background:var(--bad)" }), "заборонена зона / RTL"),
        h("span", null, h("span", { class: "gm-sw", style: "background:var(--warn)" }), "промінь і перетини"),
        h("span", null, "H — дім, сітка 20 м")));
    var right = h("div", null,
      h("div", { class: "gm-row" }, h("label", { for: "gm-r" }, "FENCE_RADIUS = ", rV, " м"), rIn),
      h("div", { class: "gm-row" }, h("label", { for: "gm-act" }, "FENCE_ACTION:"), actSel),
      h("div", { class: "gm-row" }, h("span", null, "Точка (м):"), h("label", { for: "gm-n" }, "пн"), nIn, h("label", { for: "gm-e" }, "сх"), eIn,
        h("button", { type: "button", class: "btn", onclick: function () { addPoint([+nIn.value || 0, +eIn.value || 0]); } }, "Додати")),
      h("div", { class: "gm-row" },
        h("button", { type: "button", class: "btn", onclick: function () { stop(); route.pop(); paint(); } }, "← прибрати точку"),
        h("button", { type: "button", class: "btn", onclick: function () { stop(); route = []; paint(); } }, "Очистити маршрут"),
        h("button", { type: "button", class: "btn", onclick: function () { stop(); route = DEF_ROUTE.map(function (p) { return p.slice(); }); poly = POLY_RECT.map(function (p) { return p.slice(); }); radius = 80; rIn.value = 80; probe = [40, 25]; paint(); } }, "Приклад уроку")),
      h("div", { class: "gm-row" },
        h("button", { type: "button", class: "btn", onclick: function () { poly = POLY_RECT.map(function (p) { return p.slice(); }); newPoly = null; paint(); } }, "Полігон: прямокутник 30..50 пн / 10..40 сх"),
        h("button", { type: "button", class: "btn", onclick: function () { poly = POLY_L.map(function (p) { return p.slice(); }); newPoly = null; probe = [-30, -30]; paint(); } }, "Г-подібний (увігнутий)")),
      h("div", { class: "gm-row" }, flyBtn, h("button", { type: "button", class: "btn", onclick: function () { stop(); paint(); } }, "Стоп")),
      info);
    wrap.appendChild(h("div", { class: "gm-grid" }, left, right));
    wrap.appendChild(h("div", { class: "w-hint", style: "margin-top:8px" }, "Ray casting для точки перевірки — кроки циклу geo_in_polygon():"));
    wrap.appendChild(trace);
    wrap.appendChild(h("div", { class: "w-hint", style: "margin-top:8px" }, "Журнал польоту:"));
    wrap.appendChild(term);

    function toLocal(ev) {
      var pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      var m = svg.getScreenCTM(); if (!m) return null;
      var q = pt.matrixTransform(m.inverse());
      return [Math.round(-q.y), Math.round(q.x)];
    }
    svg.addEventListener("click", function (ev) { var p = toLocal(ev); if (p) addPoint(p); });
    function addPoint(p) {
      p = [Math.max(-LIM + 5, Math.min(LIM - 5, p[0])), Math.max(-LIM + 5, Math.min(LIM - 5, p[1]))];
      if (mode === "route") { stop(); route.push(p); }
      else if (mode === "probe") probe = p;
      else {
        if (!newPoly) newPoly = [];
        newPoly.push(p);
        if (newPoly.length >= 3) poly = newPoly.slice();
      }
      nIn.value = p[0]; eIn.value = p[1];
      paint();
    }

    // ---------- Політ ----------
    function stop() { if (fly && fly.raf) cancelAnimationFrame(fly.raf); fly = null; flyBtn.disabled = false; }
    function startFly() {
      stop();
      if (!route.length) { term.textContent = "Маршрут порожній: додай точки кліком по карті."; return; }
      fly = { pos: [0, 0], wp: 0, phase: "route", t: 0, alt: 10, path: [[0, 0]], rtl: null, log: ["Зліт на 10 м. Маршрут: " + route.length + " точ."], last: null, repC: false, repZ: false, rtlThroughZone: false };
      flyBtn.disabled = true;
      fly.last = performance.now();
      fly.raf = requestAnimationFrame(step);
    }
    var V = 10, SPEEDUP = 5; // 10 м/с (WPNAV_SPEED 1000), анімація ×5
    function step(now) {
      if (!fly) return;
      var dt = Math.min(0.1, (now - fly.last) / 1000) * SPEEDUP;
      fly.last = now;
      advance(dt);
      paint();
      if (fly && fly.phase !== "done") fly.raf = requestAnimationFrame(step);
      else if (fly) { flyBtn.disabled = false; }
    }
    function moveTo(tgt, dt) {
      var dn = tgt[0] - fly.pos[0], de = tgt[1] - fly.pos[1], d = Math.sqrt(dn * dn + de * de), stp = V * dt;
      if (d <= stp) { fly.pos = tgt.slice(); return true; }
      fly.pos = [fly.pos[0] + dn / d * stp, fly.pos[1] + de / d * stp];
      return false;
    }
    function L(msg) { fly.log.push(f1(fly.t).padStart(5) + " с  " + msg); }
    function advance(dt) {
      fly.t += dt;
      if (fly.phase === "route") {
        if (moveTo(route[fly.wp], dt)) { L("точка " + (fly.wp + 1) + " (" + route[fly.wp].join(", ") + ")"); fly.wp++; if (fly.wp >= route.length) { L("маршрут пройдено → RTL"); beginRTL(); } }
        checkFence();
      } else if (fly.phase === "rtl-climb") {
        fly.alt = Math.min(15, fly.alt + 2.5 * dt);
        if (fly.alt >= 15) { fly.phase = "rtl"; L("RTL: висота RTL_ALT 15 м, летимо додому ПО ПРЯМІЙ"); }
      } else if (fly.phase === "rtl") {
        if (!fly.rtlThroughZone && inPoly(fly.pos, poly)) { fly.rtlThroughZone = true; L("RTL летить КРІЗЬ заборонену зону — він про неї не знає!"); }
        if (moveTo([0, 0], dt)) { fly.phase = "land"; L("над домом, посадка"); }
      } else if (fly.phase === "land") {
        fly.alt = Math.max(0, fly.alt - 1.5 * dt);
        if (fly.alt <= 0) { fly.phase = "done"; L("сіли, DISARM"); }
      }
      if (fly.phase !== "land" && fly.phase !== "done") {
        var lp = fly.path[fly.path.length - 1];
        if (Math.abs(lp[0] - fly.pos[0]) + Math.abs(lp[1] - fly.pos[1]) > 2) fly.path.push(fly.pos.slice());
      }
    }
    function beginRTL() {
      fly.phase = fly.alt < 15 ? "rtl-climb" : "rtl"; fly.rtl = fly.pos.slice();
      var thru = false;
      for (var k = 0; k <= 100; k++) { var p = [fly.rtl[0] * (1 - k / 100), fly.rtl[1] * (1 - k / 100)]; if (inPoly(p, poly)) thru = true; }
      if (thru) L("пряма додому перетинає заборонену зону!");
      L("RTL: набираємо RTL_ALT 15 м");
    }
    function checkFence() {
      if (fly.phase !== "route") return;
      var outC = !inCircle(fly.pos, [0, 0], radius), inZ = inPoly(fly.pos, poly);
      if (outC && !fly.repC) {
        fly.repC = true;
        var d = Math.sqrt(fly.pos[0] * fly.pos[0] + fly.pos[1] * fly.pos[1]);
        L("[автопілот] Fence Breach: " + f1(d) + " м > FENCE_RADIUS " + radius + " м");
        if (action === 0) L("FENCE_ACTION = 0: лише повідомлення, політ триває");
        else if (action === 2) { L("FENCE_ACTION = 2: LAND тут, за межею"); fly.phase = "land"; }
        else { L("FENCE_ACTION = 1: RTL"); beginRTL(); }
        return;
      }
      if (inZ && !fly.repZ) {
        fly.repZ = true;
        L("наша перевірка (lesson06_geofence_check --act): У ЗАБОРОНЕНІЙ ЗОНІ → RTL");
        beginRTL();
      }
    }

    // ---------- Малювання ----------
    function P(p) { return p[1] + "," + (-p[0]); }
    function paint() {
      modeBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.m === mode ? "true" : "false"); });
      rV.textContent = radius;
      st.set({ route: route, poly: poly, radius: radius, action: action, probe: probe });
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      for (var g = -LIM + 20; g < LIM; g += 20) {
        svg.appendChild(s("line", { x1: g, y1: -LIM, x2: g, y2: LIM, stroke: "var(--line)", "stroke-width": g === 0 ? 0.8 : 0.4 }));
        svg.appendChild(s("line", { x1: -LIM, y1: g, x2: LIM, y2: g, stroke: "var(--line)", "stroke-width": g === 0 ? 0.8 : 0.4 }));
      }
      svg.appendChild(txt(-LIM + 4, -LIM + 11, "пн ↑", "var(--muted)", 9));
      svg.appendChild(txt(LIM - 26, -4, "сх →", "var(--muted)", 9));
      svg.appendChild(s("circle", { cx: 0, cy: 0, r: radius, fill: "var(--good-soft)", "fill-opacity": 0.5, stroke: "var(--good)", "stroke-width": 1.2, "stroke-dasharray": "4 3" }));
      svg.appendChild(txt(4, -radius + 10, "FENCE_RADIUS " + radius + " м", "var(--good)", 8));
      var pp = newPoly && newPoly.length && newPoly.length < 3 ? newPoly : poly;
      if (pp.length >= 3) svg.appendChild(s("polygon", { points: pp.map(P).join(" "), fill: "var(--bad-soft)", "fill-opacity": 0.85, stroke: "var(--bad)", "stroke-width": 1.2 }));
      pp.forEach(function (p, i) { svg.appendChild(s("circle", { cx: p[1], cy: -p[0], r: 2, fill: "var(--bad)" })); svg.appendChild(txt(p[1] + 3, -p[0] - 3, "v" + i, "var(--bad)", 7)); });
      // маршрут
      var rp = [[0, 0]].concat(route);
      if (route.length) svg.appendChild(s("polyline", { points: rp.map(P).join(" "), fill: "none", stroke: "var(--accent)", "stroke-width": 1.6 }));
      route.forEach(function (p, i) {
        var bad = !inCircle(p, [0, 0], radius) || inPoly(p, poly);
        svg.appendChild(s("circle", { cx: p[1], cy: -p[0], r: 4.5, fill: bad ? "var(--bad)" : "var(--accent)", stroke: "var(--surface)", "stroke-width": 1 }));
        svg.appendChild(txt(p[1] + 6, -p[0] + 3, String(i + 1), "var(--text)", 9, 700));
      });
      // промінь ray casting
      var tr = [], ins = inPoly(probe, poly, tr);
      svg.appendChild(s("line", { x1: probe[1], y1: -probe[0], x2: LIM, y2: -probe[0], stroke: "var(--warn)", "stroke-width": 1.2, "stroke-dasharray": "5 3" }));
      tr.forEach(function (r) {
        if (r.straddle) svg.appendChild(s("circle", { cx: r.cross, cy: -probe[0], r: r.flip ? 3.5 : 2.5, fill: r.flip ? "var(--warn)" : "none", stroke: "var(--warn)", "stroke-width": 1 }));
      });
      svg.appendChild(s("rect", { x: probe[1] - 3.5, y: -probe[0] - 3.5, width: 7, height: 7, fill: ins ? "var(--bad)" : "var(--warn)", stroke: "var(--text)", "stroke-width": 0.8 }));
      // дім
      svg.appendChild(s("circle", { cx: 0, cy: 0, r: 6, fill: "var(--surface)", stroke: "var(--text)", "stroke-width": 1.2 }));
      svg.appendChild(txt(-3.4, 3.4, "H", "var(--text)", 9, 700));
      // політ
      if (fly) {
        svg.appendChild(s("polyline", { points: fly.path.map(P).join(" ") + " " + P(fly.pos), fill: "none", stroke: "var(--text)", "stroke-width": 1, "stroke-opacity": 0.6 }));
        if (fly.rtl) svg.appendChild(s("line", { x1: fly.rtl[1], y1: -fly.rtl[0], x2: 0, y2: 0, stroke: "var(--bad)", "stroke-width": 1.6, "stroke-dasharray": "6 3" }));
        if (fly.rtl) svg.appendChild(txt(fly.rtl[1] + 6, -fly.rtl[0] + 12, "RTL — по прямій", "var(--bad)", 8, 700));
        var d = s("g", { transform: "translate(" + fly.pos[1] + "," + (-fly.pos[0]) + ")" });
        d.appendChild(s("circle", { cx: 0, cy: 0, r: 5, fill: "var(--text)" }));
        [[-6, -6], [6, -6], [-6, 6], [6, 6]].forEach(function (q) { d.appendChild(s("circle", { cx: q[0], cy: q[1], r: 3, fill: "none", stroke: "var(--text)", "stroke-width": 1 })); });
        svg.appendChild(d);
        term.textContent = fly.log.join("\n") + "\n" + "фаза: " + ({ route: "маршрут", "rtl-climb": "RTL: набір висоти", rtl: "RTL: додому", land: "посадка", done: "завершено" })[fly.phase] + ", висота " + f1(fly.alt) + " м, від дому " + f1(Math.sqrt(fly.pos[0] * fly.pos[0] + fly.pos[1] * fly.pos[1])) + " м";
        term.scrollTop = term.scrollHeight;
      }
      // інфо
      info.innerHTML = "";
      var dn = probe[0], de = probe[1], d2 = dn * dn + de * de, inC = d2 <= radius * radius;
      var nCross = tr.filter(function (r) { return r.flip; }).length;
      info.appendChild(h("div", { class: "gm-box" },
        h("div", null, h("b", null, "Точка перевірки: "), "пн " + dn + " м, сх " + de + " м ≈ " + latlon(probe)),
        h("div", null, "Коло: dn² + de² = " + d2 + (inC ? " ≤ " : " > ") + "r² = " + radius * radius + " → ", h("span", { class: inC ? "w-ok" : "w-bad" }, inC ? "всередині" : "ЗА МЕЖЕЮ")),
        h("div", null, "Полігон: промінь на схід перетнув " + nCross + " сторін" + (nCross === 1 ? "у" : nCross > 1 && nCross < 5 ? "и" : "") + " → " + (nCross % 2 ? "непарна" : "парна") + " → ",
          h("span", { class: ins ? "w-bad" : "w-ok" }, ins ? "всередині (заборонено!)" : "зовні")),
        poly.length < 3 ? h("div", { class: "w-bad" }, "Менше трьох вершин — не полігон (функція поверне false).") : null,
        mode === "poly" ? h("div", { class: "w-hint" }, "Режим полігона: кожен клік — нова вершина; від трьох вершин полігон замінює старий.") : null));
      var outside = route.filter(function (p) { return !inCircle(p, [0, 0], radius); }).length, inzone = route.filter(function (p) { return inPoly(p, poly); }).length;
      if (route.length) info.appendChild(h("p", { class: outside || inzone ? "w-bad" : "w-ok", style: "font-size:14px;margin:4px 0" },
        outside || inzone ? "Перевірка маршруту ДО польоту: " + (outside ? outside + " точ. за колом " : "") + (inzone ? inzone + " точ. у забороненій зоні" : "") + " — краще перепланувати, ніж ловити порушення в польоті."
          : "Усі точки маршруту в колі й поза зоною (але відрізки між ними теж можуть зачепити зону!)."));
      // таблиця трасування
      trace.innerHTML = "";
      if (poly.length >= 3) {
        var rows = tr.map(function (r) {
          var a = poly[r.i], b = poly[r.j];
          return h("tr", { class: r.flip ? "gm-hit" : "" },
            h("td", null, String(r.i)), h("td", null, String(r.j)),
            h("td", null, "(" + a[0] + " > " + dn + ") != (" + b[0] + " > " + dn + ") → " + (r.straddle ? "1" : "0")),
            h("td", null, r.straddle ? f1(r.cross) : "—"),
            h("td", null, r.straddle ? de + " < " + f1(r.cross) + " → " + (r.flip ? "1" : "0") : "—"),
            h("td", null, r.inside ? "true" : "false"));
        });
        trace.appendChild(h("table", null, h("thead", null, h("tr", null, ["i", "j", "сторона перетинає горизонталь?", "east_at_cross", "p.east < cross?", "inside"].map(function (x) { return h("th", null, x); }))), h("tbody", null, rows)));
      }
      if (!fly) term.textContent = term.textContent || "Натисни «Летіти ▶». Швидкість 10 м/с (WPNAV_SPEED 1000), анімація прискорена ×5.";
    }
    function txt(x, y, t, fill, size, w) { var e = s("text", { x: x, y: y, fill: fill, "font-size": size, "font-weight": w || 400, "font-family": "system-ui,sans-serif" }); e.textContent = t; return e; }
    function latlon(p) { var d = Math.PI / 180, R = 6371000, la = 50.4501 + (p[0] / R) / d, lo = 30.5234 + (p[1] / (R * Math.cos(50.4501 * d))) / d; return la.toFixed(6) + ", " + lo.toFixed(6); }
    paint();
  });
})();
