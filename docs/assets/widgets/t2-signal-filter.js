/* Віджет теми 2, урок 7: ковзне середнє, медіана і EMA на шумній висоті з глітчем. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var F = Math.fround;

  var LESSON_RAW = [50.2, 49.8, 50.5, 50.1, 49.7, 50.3, 95.0, 50.0, 49.9, 50.4, 52.1, 54.0, 55.8, 58.1, 60.0];

  /* core:begin — фільтри з example.c уроку 7; кожна операція — у float (Math.fround), як на STM32 / gcc x86-64 */
  function movingAvg(raw, N) {
    var buf = [], head = 0, count = 0, sum = F(0), out = [];
    for (var k = 0; k < N; k++) buf.push(F(0));
    raw.forEach(function (v) {
      var x = F(v);
      if (count === N) sum = F(sum - buf[head]); else count++;
      buf[head] = x;
      sum = F(sum + x);
      head = (head + 1) % N;
      out.push(F(sum / count));
    });
    return out;
  }
  function median(raw, N) {
    var buf = [], head = 0, count = 0, out = [];
    for (var k = 0; k < N; k++) buf.push(F(0));
    raw.forEach(function (v) {
      buf[head] = F(v);
      head = (head + 1) % N;
      if (count < N) count++;
      var tmp = buf.slice();
      for (var i = 1; i < count; i++) {          /* вставки по перших count елементах */
        var cur = tmp[i], j = i;
        while (j > 0 && tmp[j - 1] > cur) { tmp[j] = tmp[j - 1]; j--; }
        tmp[j] = cur;
      }
      out.push(count % 2 === 1 ? tmp[(count - 1) / 2] : F(F(tmp[count / 2 - 1] + tmp[count / 2]) / 2));
    });
    return out;
  }
  function ema(raw, alpha) {
    var a = F(alpha), one = F(F(1) - a), value = F(0), first = true, out = [];
    raw.forEach(function (v) {
      var x = F(v);
      if (first) { value = x; first = false; }
      else value = F(F(a * x) + F(one * value));
      out.push(value);
    });
    return out;
  }
  /* printf("%7.1f") — округлення до 1 знака точно за двійковим значенням (половинки — до парного) */
  function cfix(x, d) {
    var p = Math.pow(10, d), y = x * p, fl = Math.floor(y);
    if (y - fl === 0.5) return ((fl % 2 === 0 ? fl : fl + 1) / p).toFixed(d);
    return x.toFixed(d);
  }
  /* core:end */

  function pad(s, w) { while (s.length < w) s = " " + s; return s; }
  var seed = 1;
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  function genLong() {
    var out = [], gl = [];
    for (var i = 0; i < 60; i++) {
      var base = i < 30 ? 50 : i < 45 ? 50 + (i - 30) * 0.8 : 62;
      var x = base + (rnd() - 0.5) * 1.6;
      if (i === 12) { x = 95; gl.push(i); }
      if (i === 21 || i === 22) { x = i === 21 ? 20 : 88; gl.push(i); }
      out.push(Math.round(x * 10) / 10);
    }
    return { raw: out, glitches: gl };
  }

  function sv(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  EDC.register("t2-signal-filter", "середнє, медіана й EMA проти шуму і глітча", function (body) {
    body.classList.add("wid-t2-signal-filter");
    body.appendChild(h("style", null,
      ".wid-t2-signal-filter svg{width:100%;height:auto;display:block;background:var(--bg);border:1px solid var(--line);border-radius:10px}" +
      ".wid-t2-signal-filter .sf-grid{stroke:var(--line);stroke-width:1}" +
      ".wid-t2-signal-filter .sf-ax{fill:var(--muted);font:11px var(--mono)}" +
      ".wid-t2-signal-filter .sf-raw{stroke:var(--muted);stroke-width:1.2;fill:none;stroke-dasharray:2 3}" +
      ".wid-t2-signal-filter .sf-pt{fill:var(--muted)}" +
      ".wid-t2-signal-filter .sf-pt.gl{fill:var(--bad)}" +
      ".wid-t2-signal-filter .sf-avg{stroke:var(--warn);stroke-width:2.5;fill:none}" +
      ".wid-t2-signal-filter .sf-med{stroke:var(--good);stroke-width:2.5;fill:none;stroke-dasharray:8 4}" +
      ".wid-t2-signal-filter .sf-ema{stroke:var(--text);stroke-width:2;fill:none;stroke-dasharray:1 3;stroke-linecap:round}" +
      ".wid-t2-signal-filter .sf-n{white-space:nowrap}" +
      ".wid-t2-signal-filter .sf-ctl{display:grid;grid-template-columns:auto auto minmax(0,1fr) auto;gap:6px 10px;align-items:center;margin:10px 0}" +
      ".wid-t2-signal-filter .sf-ctl input[type=range]{width:100%}" +
      ".wid-t2-signal-filter .sf-ctl b{font-family:var(--mono);min-width:3.5em;text-align:right}" +
      ".wid-t2-signal-filter .sf-sw{display:inline-block;width:26px;height:0;border-top:3px solid;vertical-align:middle}" +
      ".wid-t2-signal-filter .sf-data .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-t2-signal-filter .sf-msg{padding:8px 12px;border-radius:10px;background:var(--surface-2);margin:8px 0}" +
      ".wid-t2-signal-filter .sf-term{max-height:260px;padding:8px 12px;white-space:pre;overflow-x:auto}" +
      "@media (max-width:480px){.wid-t2-signal-filter .sf-ctl{grid-template-columns:auto minmax(0,1fr) auto}.wid-t2-signal-filter .sf-ctl .sf-n{grid-column:1/-1}}"));

    var st = EDC.store("t2-signal-filter", { data: "lesson", n: 5, m: 5, a: 0.3, show: { avg: true, med: true, ema: true } });
    var S = st.get();
    var dataMode = S.data === "long" ? "long" : "lesson";
    var N = S.n >= 1 && S.n <= 15 ? S.n : 5, M = S.m >= 1 && S.m <= 15 ? S.m : 5;
    var A = S.a >= 0.05 && S.a <= 1 ? S.a : 0.3;
    var show = S.show && typeof S.show === "object" ? S.show : { avg: true, med: true, ema: true };
    var longData = genLong();

    body.appendChild(h("p", { class: "w-hint" },
      "Сірі точки — сира висота з барометра, червона — глітч. Рухай повзунки: вікно середнього, вікно медіани і alpha для EMA. " +
      "Подивись, як медіана просто ігнорує викид, а середнє «розмазує» його на кілька кроків."));

    var dataRow = h("div", { class: "w-row sf-data", role: "group", "aria-label": "Дані" });
    var dBtns = [["lesson", "Дані з уроку (15)"], ["long", "Довгий запис із шумом (60)"]].map(function (x) {
      var b = h("button", { type: "button", class: "btn", "data-data": x[0], onclick: function () { dataMode = x[0]; render(); } }, x[1]);
      dataRow.appendChild(b); return b;
    });
    var noiseBtn = h("button", { type: "button", class: "btn", "data-act": "noise", onclick: function () { longData = genLong(); dataMode = "long"; render(); } }, "Новий шум");
    dataRow.appendChild(noiseBtn);
    body.appendChild(dataRow);

    var svg = sv("svg", { viewBox: "0 0 640 280", role: "img" });
    body.appendChild(svg);

    var ctl = h("div", { class: "sf-ctl" });
    function mkCtl(key, label, color, cls, min, max, step, get, set) {
      var cb = h("input", { type: "checkbox", id: "sf-cb-" + key });
      cb.checked = !!show[key];
      cb.addEventListener("change", function () { show[key] = cb.checked; render(); });
      var rg = h("input", { type: "range", id: "sf-r-" + key, min: String(min), max: String(max), step: String(step), value: String(get()), "aria-label": label });
      var out = h("b", { "data-out": key });
      rg.addEventListener("input", function () { set(+rg.value); render(); });
      ctl.appendChild(h("span", { class: "sf-n" }, cb, " ", h("label", { for: "sf-cb-" + key }, h("span", { class: "sf-sw", style: "border-top-color:" + color + ";border-top-style:" + cls }), " " + label)));
      ctl.appendChild(h("label", { for: "sf-r-" + key, class: "w-hint" }, key === "ema" ? "alpha" : "N"));
      ctl.appendChild(rg); ctl.appendChild(out);
      return out;
    }
    var outAvg = mkCtl("avg", "ковзне середнє", "var(--warn)", "solid", 1, 15, 1, function () { return N; }, function (v) { N = v; });
    var outMed = mkCtl("med", "медіана", "var(--good)", "dashed", 1, 15, 1, function () { return M; }, function (v) { M = v; });
    var outEma = mkCtl("ema", "EMA", "var(--text)", "dotted", 0.05, 1, 0.05, function () { return A; }, function (v) { A = Math.round(v * 100) / 100; });
    body.appendChild(ctl);
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", "data-act": "defaults", onclick: function () {
        N = 5; M = 5; A = 0.3; body.querySelector("#sf-r-avg").value = "5"; body.querySelector("#sf-r-med").value = "5"; body.querySelector("#sf-r-ema").value = "0.3"; render();
      } }, "Як в уроці: N = 5, alpha = 0.3")));

    var msg = h("div", { class: "sf-msg", "aria-live": "polite", "data-out": "msg" });
    body.appendChild(msg);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Вивід програми (printf(\"%2d%7.1f%7.1f%7.1f%7.1f\"))"));
    var term = h("div", { class: "w-term sf-term", "data-out": "table" });
    body.appendChild(term);
    body.appendChild(h("p", { class: "w-hint" },
      "Обчислення — у float, як у прикладі (ma_add, med_add, ema_add). З N = 5 і alpha = 0.3 таблиця збігається з виводом example.c. " +
      "Пам'ять: середнє — N значень + сума, медіана — N значень, EMA — одне число."));

    function render() {
      st.set({ data: dataMode, n: N, m: M, a: A, show: show });
      dBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-data") === dataMode ? "true" : "false"); });
      noiseBtn.style.display = dataMode === "long" ? "" : "none";
      outAvg.textContent = "N=" + N; outMed.textContent = "N=" + M; outEma.textContent = A.toFixed(2);
      var raw = dataMode === "lesson" ? LESSON_RAW : longData.raw;
      var gls = dataMode === "lesson" ? [6] : longData.glitches;
      var av = movingAvg(raw, N), md = median(raw, M), em = ema(raw, A);

      var lo = Math.min.apply(null, raw), hi = Math.max.apply(null, raw);
      lo = Math.floor(lo / 10) * 10; hi = Math.ceil(hi / 10) * 10; if (hi - lo < 20) hi = lo + 20;
      var VW = Math.max(320, Math.min(640, Math.round(svg.getBoundingClientRect().width) || 640)), VH = VW < 500 ? 240 : 280;
      svg.setAttribute("viewBox", "0 0 " + VW + " " + VH);
      var X0 = 44, X1 = VW - 12, Y0 = 16, Y1 = VH - 26, n = raw.length;
      function px(i) { return X0 + (X1 - X0) * (n === 1 ? 0 : i / (n - 1)); }
      function py(v) { return Y1 - (Y1 - Y0) * (v - lo) / (hi - lo); }
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      for (var g = lo; g <= hi; g += 10) {
        svg.appendChild(sv("line", { x1: X0, x2: X1, y1: py(g), y2: py(g), class: "sf-grid" }));
        svg.appendChild(sv("text", { x: 6, y: py(g) + 4, class: "sf-ax" }, g + " м"));
      }
      var tstep = n > 20 ? 10 : VW < 500 ? 3 : 2;
      for (var t = 0; t < n; t += tstep) svg.appendChild(sv("text", { x: px(t) - 4, y: VH - 8, class: "sf-ax" }, String(t)));
      function line(arr, cls) { svg.appendChild(sv("polyline", { class: cls, points: arr.map(function (v, i) { return px(i).toFixed(1) + "," + py(v).toFixed(1); }).join(" ") })); }
      line(raw, "sf-raw");
      if (show.avg) line(av, "sf-avg");
      if (show.med) line(md, "sf-med");
      if (show.ema) line(em, "sf-ema");
      raw.forEach(function (v, i) { svg.appendChild(sv("circle", { cx: px(i), cy: py(v), r: gls.indexOf(i) >= 0 ? 5 : 3, class: "sf-pt" + (gls.indexOf(i) >= 0 ? " gl" : "") })); });
      svg.setAttribute("aria-label", "Графік висоти: " + n + " вимірів, глітч на кроці " + gls.join(", "));

      var gi = gls[0];
      var base = raw[gi - 1];
      var avgTail = 0;
      for (var k = gi; k < Math.min(n, gi + N); k++) if (Math.abs(av[k] - base) > 2) avgTail++;
      msg.textContent = "";
      msg.appendChild(h("b", null, "Крок " + gi + ": сире " + cfix(raw[gi], 1) + " м. "));
      msg.appendChild(document.createTextNode(
        "Середнє(N=" + N + ") = " + cfix(av[gi], 1) + (N > 1 ? " — глітч «розмазано»: зсув більше 2 м тримається " + avgTail + " крок(и), доки викид не вийде з вікна. " : " — N = 1 це взагалі не фільтр. ") +
        "Медіана(N=" + M + ") = " + cfix(md[gi], 1) + (Math.abs(md[gi] - base) < 2 ? " — викид просто відкинуто. " : " — вікно " + (M < 3 ? "замале: медіана з 1–2 значень викид не прибере. " : "не впоралось. ")) +
        "EMA(alpha=" + A.toFixed(2) + ") = " + cfix(em[gi], 1) + " і далі поступово «забуває» глітч. " +
        "Що більше вікно чи менша alpha — то гладше, але більше запізнення на справжньому наборі висоти."));

      var lines = [" i   raw" + pad("avg" + N, 8) + pad("med" + M, 7) + pad("ema", 6)];
      raw.forEach(function (v, i) {
        lines.push(pad(String(i), 2) + pad(cfix(F(v), 1), 7) + pad(cfix(av[i], 1), 7) + pad(cfix(md[i], 1), 7) + pad(cfix(em[i], 1), 7) + (gls.indexOf(i) >= 0 ? "   <- глітч" : ""));
      });
      term.textContent = lines.join("\n");
    }
    var rt = null;
    window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(render, 150); });
    render();
  });
})();
