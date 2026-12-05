/* Урок 13. make: граф залежностей проєкту lesson13, часи зміни файлів і що саме перезбирається. */
(function () {
  "use strict";
  var h = EDC.h;
  var NS = "http://www.w3.org/2000/svg";

  var CSS =
    ".wid-make-rebuild .mr-svgw{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);margin:8px 0}" +
    ".wid-make-rebuild svg{display:block;min-width:600px;width:100%;height:auto}" +
    ".wid-make-rebuild svg .mr-src{cursor:pointer}" +
    ".wid-make-rebuild .mr-touch{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}" +
    ".wid-make-rebuild .mr-touch .btn{font:12px var(--mono);padding:4px 8px}" +
    ".wid-make-rebuild .w-term{min-height:110px;max-height:260px;font-size:12.5px}" +
    ".wid-make-rebuild .mr-why{font-size:14px;margin:8px 0;padding:8px 12px;border-radius:8px;background:var(--surface-2)}" +
    ".wid-make-rebuild .mr-why ul{margin:4px 0;padding-left:20px}" +
    ".wid-make-rebuild .mr-why code{font-size:12.5px}" +
    ".wid-make-rebuild .mr-leg{display:flex;flex-wrap:wrap;gap:12px;font-size:13px;color:var(--muted)}" +
    ".wid-make-rebuild .mr-leg i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;vertical-align:-1px;border:1.5px solid}";

  var CFLAGS = "-std=c11 -Wall -Wextra -Iinclude -MMD -MP";
  var B = "build-make";
  var SRCS = ["include/battery.h", "include/telemetry.h", "src/main.c", "src/battery.c", "src/telemetry.c", "tests/test_main.c"];
  // об'єктні файли: джерело і заголовки (ті, що реально підключає кожен .c через #include "...")
  var OBJS = [
    { t: B + "/main.o", src: "src/main.c", hdr: ["include/battery.h", "include/telemetry.h"] },
    { t: B + "/battery.o", src: "src/battery.c", hdr: ["include/battery.h"] },
    { t: B + "/telemetry.o", src: "src/telemetry.c", hdr: ["include/telemetry.h"] },
    { t: B + "/test_main.o", src: "tests/test_main.c", hdr: ["include/battery.h", "include/telemetry.h"] }
  ];
  var BINS = [
    { t: B + "/drone_app", deps: [B + "/main.o", B + "/battery.o", B + "/telemetry.o"] },
    { t: B + "/drone_tests", deps: [B + "/test_main.o", B + "/battery.o", B + "/telemetry.o"] }
  ];
  var INCL = {
    "include/battery.h": "src/main.c, src/battery.c і tests/test_main.c",
    "include/telemetry.h": "src/main.c, src/telemetry.c і tests/test_main.c"
  };

  function base(p) { return p.slice(p.lastIndexOf("/") + 1); }
  function clockStr(t) {
    var s = 12 * 3600 + 5 * 60 + t * 7;
    function two(n) { return (n < 10 ? "0" : "") + n; }
    return two(Math.floor(s / 3600) % 24) + ":" + two(Math.floor(s / 60) % 60) + ":" + two(s % 60);
  }

  EDC.register("make-rebuild", "що перезбере make після зміни файлу", function (body) {
    var wrap = h("div", { class: "wid-make-rebuild" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));

    wrap.appendChild(h("p", { class: "w-hint" },
      "Проєкт lesson13 і його справжній Makefile. Спершу натисни make — збереться все. Потім «зміни» якийсь файл " +
      "(кнопка touch або клік по файлу на схемі: його час зміни стане найновішим) і знову make: перезбереться лише те, що від нього залежить."));

    var M;
    function reset() {
      M = { clock: 1, mt: {}, dir: false, d: {}, last: {}, touched: {} };
      SRCS.forEach(function (s) { M.mt[s] = 1; });
    }
    reset();

    var svgW = h("div", { class: "mr-svgw" });
    var touchRow = h("div", { class: "mr-touch" }, h("span", { class: "w-hint" }, "Змінити файл:"));
    SRCS.forEach(function (s) {
      touchRow.appendChild(h("button", { type: "button", class: "btn", "data-touch": s, onclick: function () { touch(s); } }, "touch " + s));
    });
    var term = h("div", { class: "w-term", role: "log", "aria-live": "polite", "aria-label": "Вивід make" });
    var why = h("div", { class: "mr-why", "aria-live": "polite" });
    wrap.appendChild(svgW);
    wrap.appendChild(h("div", { class: "mr-leg" },
      h("span", null, h("i", { style: "background:var(--warn-soft);border-color:var(--warn)" }), "перезібрано щойно"),
      h("span", null, h("i", { style: "background:var(--good-soft);border-color:var(--good)" }), "up to date"),
      h("span", null, h("i", { style: "background:var(--accent-soft);border-color:var(--accent)" }), "змінений файл"),
      h("span", null, h("i", { style: "background:var(--surface);border-color:var(--muted);border-style:dashed" }), "ще не існує")));
    wrap.appendChild(touchRow);
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", "data-act": "make", onclick: make }, "make"),
      h("button", { type: "button", class: "btn", "data-act": "clean", onclick: clean }, "make clean"),
      h("button", { type: "button", class: "btn", "data-act": "reset", onclick: function () { reset(); lines = []; out("$ cd tema-1-c/code/lesson13"); flush(); why.hidden = true; render(); } }, "Почати заново")));
    wrap.appendChild(term);
    wrap.appendChild(why);
    why.hidden = true;

    var lines = [];
    function out(s) { lines.push(s); }
    function flush() { term.textContent = lines.join("\n"); term.scrollTop = term.scrollHeight; }
    out("$ cd tema-1-c/code/lesson13");

    function touch(s) {
      M.clock++;
      M.mt[s] = M.clock;
      M.touched[s] = true;
      out("$ touch " + s + "      # час зміни: " + clockStr(M.clock));
      flush();
      why.hidden = false;
      why.innerHTML = "";
      why.appendChild(h("div", null, "Файл " + s + " тепер новіший за все, що з нього зроблено. Натисни make."));
      if (INCL[s]) why.appendChild(h("div", null, "Це заголовок: його підключають (#include \"" + base(s) + "\") " + INCL[s] +
        ". Після make побачиш, що перекомпілюються всі вони — make знає про це з файлів " + B + "/*.d, які gcc записує завдяки ключам -MMD -MP."));
      render();
    }

    function make() {
      out("$ make");
      var reasons = [], did = {}, hdrs = {};
      M.last = {};
      function rebuild(t, cmd, why) {
        out(cmd);
        M.clock++;
        M.mt[t] = M.clock;
        M.last[t] = "new";
        did[t] = true;
        reasons.push([t, why]);
      }
      function newer(deps, t) {
        return deps.filter(function (d) { return M.mt[d] > M.mt[t]; });
      }
      OBJS.forEach(function (o) { M.last[o.t] = M.mt[o.t] ? "ok" : "none"; });
      BINS.forEach(function (o) { M.last[o.t] = M.mt[o.t] ? "ok" : "none"; });
      function buildObj(o) {
        if (did[o.t] || M.last[o.t] === "checked") return;
        var deps = [o.src].concat(M.d[o.t] ? o.hdr : []);
        var exists = !!M.mt[o.t];
        var nw = exists ? newer(deps, o.t) : [];
        nw.forEach(function (d) { if (INCL[d]) hdrs[d] = true; });
        if (!exists || nw.length) {
          if (!M.dir) { out("mkdir -p " + B); M.dir = true; }
          var src = o.src;
          rebuild(o.t, "gcc " + CFLAGS + " -c " + src + " -o " + o.t,
            !exists ? "файлу ще немає" : nw.map(function (d) { return base(d) + " (" + clockStr(M.mt[d]) + ")"; }).join(", ") +
              " новіший за " + base(o.t) + " → компілюємо");
          M.d[o.t] = true; // gcc -MMD записав .d
        } else { M.last[o.t] = "ok"; reasons.push([o.t, null]); did[o.t] = true; M.last[o.t] = "ok"; }
      }
      BINS.forEach(function (b) {
        b.deps.forEach(function (dep) { buildObj(OBJS.filter(function (o) { return o.t === dep; })[0]); });
        var exists = !!M.mt[b.t], nw = exists ? newer(b.deps, b.t) : [];
        if (!exists || nw.length) {
          rebuild(b.t, "gcc  " + b.deps.join(" ") + " -o " + b.t + " -lm",
            !exists ? "програми ще немає → лінкуємо" : nw.map(base).join(", ") + " новіший → перелінковуємо");
        } else reasons.push([b.t, null]);
      });
      OBJS.concat(BINS).forEach(function (o) { if (M.last[o.t] !== "new") M.last[o.t] = "ok"; });
      var any = reasons.some(function (r) { return r[1]; });
      if (!any) out("make: Nothing to be done for 'all'.");
      M.touched = {};
      flush();
      why.hidden = false;
      why.innerHTML = "";
      var ul = h("ul");
      reasons.forEach(function (r) {
        ul.appendChild(h("li", { "data-reason": base(r[0]) }, h("code", null, base(r[0])), ": ",
          r[1] ? h("span", { style: "color:var(--warn);font-weight:600" }, r[1]) : h("span", { class: "w-ok" }, "up to date — не чіпаємо")));
      });
      var cnt = reasons.filter(function (r) { return r[1]; }).length;
      why.appendChild(h("div", null, any ? "make виконав " + cnt + " команд(и). Ось чому:" :
        "Усі цілі новіші за свої залежності — робити нічого. Саме тому make швидкий на великих проєктах."));
      why.appendChild(ul);
      Object.keys(hdrs).forEach(function (hd) {
        why.appendChild(h("div", null, "Чому так багато через один " + base(hd) + "? Його підключають (#include \"" + base(hd) + "\") " + INCL[hd] +
          ": зміна типу чи прототипу в заголовку змінює їх усіх, тож make перекомпілює кожен такий .c. Про ці залежності make дізнався з файлів " +
          B + "/*.d, які gcc записав завдяки -MMD -MP (рядок -include $(wildcard $(BUILD)/*.d) у Makefile)."));
      });
      render();
    }

    function clean() {
      out("$ make clean");
      out("rm -rf " + B);
      OBJS.concat(BINS).forEach(function (o) { delete M.mt[o.t]; });
      M.dir = false; M.d = {}; M.last = {};
      flush();
      why.hidden = false;
      why.innerHTML = "";
      why.appendChild(h("div", null, "Папку " + B + " видалено разом з .o, .d і програмами. Наступний make збере все з нуля (і почне з mkdir -p " + B + ")."));
      render();
    }

    function el(tag, attrs, text) {
      var e = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text !== undefined) e.textContent = text;
      return e;
    }

    function render() {
      var W = 640, H = 300, NW = 150, NH = 34;
      var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "font-family": "ui-monospace, monospace", "font-size": "11.5" });
      var P = {};
      SRCS.forEach(function (s, i) { P[s] = [10, 14 + i * 46]; });
      OBJS.forEach(function (o, i) { P[o.t] = [245, 36 + i * 62]; });
      BINS.forEach(function (b, i) { P[b.t] = [480, 70 + i * 120]; });
      function edge(a, b, dashed, known) {
        var p = P[a], q = P[b];
        var x1 = p[0] + NW, y1 = p[1] + NH / 2, x2 = q[0], y2 = q[1] + NH / 2, mx = (x1 + x2) / 2;
        svg.appendChild(el("path", { d: "M" + x1 + "," + y1 + " C" + mx + "," + y1 + " " + mx + "," + y2 + " " + x2 + "," + y2,
          style: "fill:none;stroke-width:1.5;stroke:" + (known ? "var(--muted)" : "var(--line)") + (dashed ? ";stroke-dasharray:5 4" : "") }));
      }
      OBJS.forEach(function (o) {
        edge(o.src, o.t, false, true);
        o.hdr.forEach(function (hd) { edge(hd, o.t, true, !!M.d[o.t]); });
      });
      BINS.forEach(function (b) { b.deps.forEach(function (d) { edge(d, b.t, false, true); }); });
      function node(name, kind) {
        var p = P[name], exists = !!M.mt[name], st = M.last[name];
        var fill = "var(--surface)", stroke = "var(--muted)", dash = "";
        if (kind === "src") { if (M.touched[name]) { fill = "var(--accent-soft)"; stroke = "var(--accent)"; } else stroke = "var(--line)"; }
        else if (!exists) dash = ";stroke-dasharray:4 3";
        else if (st === "new") { fill = "var(--warn-soft)"; stroke = "var(--warn)"; }
        else { fill = "var(--good-soft)"; stroke = "var(--good)"; }
        var g = el("g", { "data-node": name, class: kind === "src" ? "mr-src" : "" });
        g.appendChild(el("title", {}, kind === "src" ? "Клікни, щоб змінити (touch) " + name : name));
        g.appendChild(el("rect", { x: p[0], y: p[1], width: NW, height: NH, rx: 7, style: "fill:" + fill + ";stroke:" + stroke + ";stroke-width:1.5" + dash }));
        g.appendChild(el("text", { x: p[0] + 8, y: p[1] + 14, style: "font-weight:700;fill:var(--text)" }, kind === "src" ? name : base(name)));
        g.appendChild(el("text", { x: p[0] + 8, y: p[1] + 28, "font-size": "10", style: "fill:var(--muted)" },
          exists ? "змінено " + clockStr(M.mt[name]) : "немає"));
        if (kind === "src") g.addEventListener("click", function () { touch(name); });
        svg.appendChild(g);
      }
      SRCS.forEach(function (s) { node(s, "src"); });
      OBJS.forEach(function (o) { node(o.t, "obj"); });
      BINS.forEach(function (b) { node(b.t, "bin"); });
      svg.appendChild(el("text", { x: 245, y: 290, "font-size": "10", style: "fill:var(--muted)" },
        Object.keys(M.d).length ? "пунктир: залежність від .h (з файлів .d)" : "пунктир .h → .o стане відомим make після першої збірки (.d)"));
      svg.setAttribute("aria-label", "Граф залежностей: .c і .h → .o → drone_app і drone_tests");
      svgW.innerHTML = "";
      svgW.appendChild(svg);
    }

    flush();
    render();
  });
})();
