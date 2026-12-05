/* Віджет теми 2, урок 6: редактор карти і BFS-хвиля покроково (Cell{row,col}, верх = північ, N,S,W,E). */
(function () {
  "use strict";
  var h = EDC.h;

  var ROWS = 6, COLS = 10;
  var LESSON_MAP = ["S...#.....", ".##.#.###.", "..#...#...", "..####.#..", "......#.#.", ".####....G"];

  /* core:begin — BFS рівно як bfs() і restore_path() з example.c уроку 6 */
  var DR = [-1, 1, 0, 0], DC = [0, 0, -1, 1], DIR_NAME = ["N", "S", "W", "E"];
  function parseMap(lines) {
    var m = { walls: [], start: null, goal: null };
    for (var r = 0; r < ROWS; r++) {
      m.walls.push([]);
      for (var c = 0; c < COLS; c++) {
        var ch = lines[r].charAt(c);
        m.walls[r].push(ch === "#");
        if (ch === "S") m.start = { row: r, col: c };
        if (ch === "G") m.goal = { row: r, col: c };
      }
    }
    return m;
  }
  function isFree(m, r, c) { return r >= 0 && r < ROWS && c >= 0 && c < COLS && !m.walls[r][c]; }
  function bfsInit(m) {
    var s = { dist: [], parent: [], queue: [], head: 0, tail: 0, cur: null, added: [] };
    for (var r = 0; r < ROWS; r++) {
      s.dist.push([]); s.parent.push([]);
      for (var c = 0; c < COLS; c++) { s.dist[r].push(-1); s.parent[r].push({ row: -1, col: -1 }); }
    }
    s.dist[m.start.row][m.start.col] = 0;
    s.queue[s.tail++] = m.start;
    return s;
  }
  /* один крок = взяти клітинку з черги і переглянути 4 сусіди */
  function bfsStep(m, s) {
    if (s.head >= s.tail) return false;
    var cur = s.queue[s.head++];
    s.cur = cur; s.added = [];
    for (var d = 0; d < 4; d++) {
      var nr = cur.row + DR[d], nc = cur.col + DC[d];
      if (isFree(m, nr, nc) && s.dist[nr][nc] === -1) {
        s.dist[nr][nc] = s.dist[cur.row][cur.col] + 1;
        s.parent[nr][nc] = cur;
        s.queue[s.tail++] = { row: nr, col: nc };
        s.added.push({ row: nr, col: nc, d: d });
      }
    }
    return true;
  }
  function restorePath(s, start, goal) {
    if (s.dist[goal.row][goal.col] === -1) return [];
    var path = [], cur = goal;
    while (!(cur.row === start.row && cur.col === start.col)) { path.push(cur); cur = s.parent[cur.row][cur.col]; }
    path.push(start);
    return path.reverse();
  }
  function directions(path) {
    var out = "";
    for (var i = 1; i < path.length; i++) {
      var dr = path[i].row - path[i - 1].row, dc = path[i].col - path[i - 1].col;
      for (var d = 0; d < 4; d++) if (DR[d] === dr && DC[d] === dc) out += DIR_NAME[d];
    }
    return out;
  }
  /* core:end */

  function cellStr(c) { return "(" + c.row + "," + c.col + ")"; }
  function same(a, b) { return a && b && a.row === b.row && a.col === b.col; }

  EDC.register("t2-bfs-grid", "BFS-хвиля на карті: dist, parent, черга", function (body) {
    body.classList.add("wid-t2-bfs-grid");
    body.appendChild(h("style", null,
      ".wid-t2-bfs-grid .bf-scroll{overflow-x:auto;padding:2px}" +
      ".wid-t2-bfs-grid .bf-grid{display:grid;grid-template-columns:18px repeat(10,minmax(22px,1fr));gap:3px;user-select:none;touch-action:none;width:100%;max-width:470px}" +
      "@media (max-width:480px){.wid-t2-bfs-grid .bf-grid{gap:2px}.wid-t2-bfs-grid .bf-c{font-size:11px;min-height:22px}}" +
      ".wid-t2-bfs-grid .bf-h{font:11px var(--mono);color:var(--muted);text-align:center;align-self:center}" +
      ".wid-t2-bfs-grid .bf-c{aspect-ratio:1;min-height:24px;min-width:0;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text);font:600 13px var(--mono);padding:0;cursor:pointer;display:flex;align-items:center;justify-content:center}" +
      ".wid-t2-bfs-grid .bf-c:focus-visible{outline:3px solid var(--accent);outline-offset:1px}" +
      ".wid-t2-bfs-grid .bf-c.wall{background:var(--text);border-color:var(--text);color:var(--bg)}" +
      ".wid-t2-bfs-grid .bf-c.vis{background:var(--surface-2);border-color:var(--muted)}" +
      ".wid-t2-bfs-grid .bf-c.unr{color:var(--muted);font-weight:400}" +
      ".wid-t2-bfs-grid .bf-c.inq{background:var(--warn-soft);border-color:var(--warn)}" +
      ".wid-t2-bfs-grid .bf-c.cur{outline:3px solid var(--bad);outline-offset:-2px}" +
      ".wid-t2-bfs-grid .bf-c.path{background:var(--good-soft);border-color:var(--good);box-shadow:inset 0 0 0 2px var(--good);font-weight:800}" +
      ".wid-t2-bfs-grid .bf-c.sg{background:var(--good);border-color:var(--good);color:var(--surface);font-size:15px;cursor:grab}" +
      ".wid-t2-bfs-grid .bf-c .d{font-size:11px}" +
      ".wid-t2-bfs-grid .bf-tools .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-t2-bfs-grid .bf-q{font:13px/1.6 var(--mono);background:var(--surface-2);border-radius:10px;padding:8px 12px;overflow-x:auto;white-space:nowrap}" +
      ".wid-t2-bfs-grid .bf-q span{display:inline-block;padding:0 4px;margin:0 2px;border-radius:4px;background:var(--warn-soft)}" +
      ".wid-t2-bfs-grid .bf-q span.done{background:transparent;color:var(--muted);text-decoration:line-through}" +
      ".wid-t2-bfs-grid .bf-msg{padding:8px 12px;border-radius:10px;background:var(--surface-2);margin:8px 0;min-height:1.5em}" +
      ".wid-t2-bfs-grid .bf-msg.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      ".wid-t2-bfs-grid .bf-msg.ok{background:var(--good-soft)}" +
      ".wid-t2-bfs-grid .bf-legend{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:13px;color:var(--muted)}" +
      ".wid-t2-bfs-grid .bf-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:4px;vertical-align:-1px;border:1px solid var(--line)}" +
      ".wid-t2-bfs-grid .bf-term{min-height:0;padding:8px 12px}"));

    var st = EDC.store("t2-bfs-grid", { map: LESSON_MAP });
    var saved = st.get().map;
    var okSaved = Array.isArray(saved) && saved.length === ROWS && saved.every(function (l) { return typeof l === "string" && l.length === COLS; }) &&
      saved.join("").split("S").length === 2 && saved.join("").split("G").length === 2;
    var m = parseMap(okSaved ? saved : LESSON_MAP);
    var s = null, timer = null, tool = "wall", drag = null;

    body.appendChild(h("p", { class: "w-hint" },
      "Клікни клітинку — стіна/вільно. S і G перетягуй мишкою (або обери інструмент «S»/«G» і клікни). «Крок» бере одну клітинку з черги " +
      "і дивиться сусідів у порядку N, S, W, E. Число в клітинці — dist (кроків від S). Верх карти — північ."));

    var tools = h("div", { class: "w-row bf-tools", role: "group", "aria-label": "Інструмент" });
    var toolBtns = [["wall", "Стіна ▦"], ["S", "Старт S"], ["G", "Ціль G"]].map(function (x) {
      var b = h("button", { type: "button", class: "btn", "data-tool": x[0], onclick: function () { tool = x[0]; paintTools(); } }, x[1]);
      tools.appendChild(b); return b;
    });
    body.appendChild(tools);

    var grid = h("div", { class: "bf-grid", role: "grid", "aria-label": "Карта 6 на 10, рядок 0 — північ" });
    body.appendChild(h("div", { class: "bf-scroll" }, grid));
    var btns = [];
    grid.appendChild(h("span", { class: "bf-h" }, ""));
    for (var c0 = 0; c0 < COLS; c0++) grid.appendChild(h("span", { class: "bf-h" }, String(c0)));
    for (var r = 0; r < ROWS; r++) {
      grid.appendChild(h("span", { class: "bf-h" }, String(r)));
      btns.push([]);
      for (var c = 0; c < COLS; c++) {
        (function (rr, cc) {
          var b = h("button", { type: "button", class: "bf-c", "data-r": String(rr), "data-c": String(cc) });
          b.addEventListener("click", function () { if (!drag || !drag.moved) applyTool(rr, cc); drag = null; });
          b.addEventListener("pointerdown", function (e) {
            if (same(m.start, { row: rr, col: cc })) drag = { what: "S", moved: false };
            else if (same(m.goal, { row: rr, col: cc })) drag = { what: "G", moved: false };
            else drag = null;
            if (drag) { e.preventDefault(); }
          });
          b.addEventListener("keydown", function (e) {
            var k = e.key, nr = rr, nc = cc;
            if (k === "ArrowUp") nr--; else if (k === "ArrowDown") nr++; else if (k === "ArrowLeft") nc--; else if (k === "ArrowRight") nc++; else return;
            e.preventDefault();
            if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) btns[nr][nc].focus();
          });
          btns[rr].push(b); grid.appendChild(b);
        })(r, c);
      }
    }
    grid.addEventListener("pointermove", function (e) {
      if (!drag) return;
      var t = document.elementFromPoint(e.clientX, e.clientY);
      if (!t || !t.classList || !t.classList.contains("bf-c")) t = t && t.closest ? t.closest(".bf-c") : null;
      if (!t) return;
      var rr = +t.getAttribute("data-r"), cc = +t.getAttribute("data-c");
      if (moveSG(drag.what, rr, cc)) drag.moved = true;
    });
    document.addEventListener("pointerup", function () { if (drag && drag.moved) setTimeout(function () { drag = null; }, 0); else if (drag && !drag.moved) drag = null; });

    var stepBtn = h("button", { type: "button", class: "btn primary", "data-act": "step", onclick: function () { stop(); step(); } }, "Крок ▶");
    var playBtn = h("button", { type: "button", class: "btn", "data-act": "play", onclick: function () { if (timer) stop(); else play(); } }, "Хвиля (авто)");
    var allBtn = h("button", { type: "button", class: "btn", "data-act": "all", onclick: function () { stop(); while (bfsStep(m, s)); render(); } }, "До кінця");
    var rstBtn = h("button", { type: "button", class: "btn", "data-act": "reset", onclick: function () { stop(); s = bfsInit(m); render(); } }, "Скинути BFS");
    body.appendChild(h("div", { class: "w-row" }, stepBtn, playBtn, allBtn, rstBtn));
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", "data-act": "lesson", onclick: function () { setMap(parseMap(LESSON_MAP)); } }, "Карта з уроку"),
      h("button", { type: "button", class: "btn bad", "data-act": "closed", onclick: function () { var mm = parseMap(LESSON_MAP); mm.walls[4][9] = true; mm.walls[5][8] = true; setMap(mm); } }, "Закрита ціль (немає шляху)"),
      h("button", { type: "button", class: "btn", "data-act": "empty", onclick: function () { var mm = parseMap(LESSON_MAP); mm.walls.forEach(function (row) { for (var i = 0; i < COLS; i++) row[i] = false; }); setMap(mm); } }, "Порожня карта")));
    body.appendChild(h("div", { class: "bf-legend", "aria-hidden": "true" },
      h("span", null, h("i", { style: "background:var(--warn-soft);border-color:var(--warn)" }), "у черзі"),
      h("span", null, h("i", { style: "background:var(--surface-2);border-color:var(--muted)" }), "відвідана (dist ≥ 0)"),
      h("span", null, h("i", { style: "outline:2px solid var(--bad)" }), "поточна cur"),
      h("span", null, h("i", { style: "background:var(--good-soft);border:2px solid var(--good)" }), "шлях")));

    var msg = h("div", { class: "bf-msg", "aria-live": "polite" });
    var q = h("div", { class: "bf-q", "data-out": "queue" });
    var code = h("div", { class: "w-code" });
    var term = h("div", { class: "w-term bf-term", "data-out": "term" });
    body.appendChild(msg);
    body.appendChild(h("div", { style: "font-weight:600" }, "Черга queue[] (head → tail)"));
    body.appendChild(q);
    body.appendChild(code);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Результат (як друкує example.c)"));
    body.appendChild(term);

    function paintTools() { toolBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-tool") === tool ? "true" : "false"); }); }
    function serialize() {
      var out = [];
      for (var r2 = 0; r2 < ROWS; r2++) {
        var l = "";
        for (var c2 = 0; c2 < COLS; c2++) l += same(m.start, { row: r2, col: c2 }) ? "S" : same(m.goal, { row: r2, col: c2 }) ? "G" : m.walls[r2][c2] ? "#" : ".";
        out.push(l);
      }
      return out;
    }
    function setMap(mm) { stop(); m = mm; st.set({ map: serialize() }); s = bfsInit(m); render(); }
    function moveSG(what, rr, cc) {
      var other = what === "S" ? m.goal : m.start;
      if (same(other, { row: rr, col: cc })) return false;
      var curP = what === "S" ? m.start : m.goal;
      if (same(curP, { row: rr, col: cc })) return false;
      m.walls[rr][cc] = false;
      if (what === "S") m.start = { row: rr, col: cc }; else m.goal = { row: rr, col: cc };
      setMap(m); btns[rr][cc].focus();
      return true;
    }
    function applyTool(rr, cc) {
      if (tool === "S" || tool === "G") { moveSG(tool, rr, cc); return; }
      if (same(m.start, { row: rr, col: cc }) || same(m.goal, { row: rr, col: cc })) return;
      m.walls[rr][cc] = !m.walls[rr][cc];
      setMap(m); btns[rr][cc].focus();
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } playBtn.textContent = "Хвиля (авто)"; playBtn.setAttribute("aria-pressed", "false"); }
    function play() {
      if (s.head >= s.tail) s = bfsInit(m);
      playBtn.textContent = "Пауза"; playBtn.setAttribute("aria-pressed", "true");
      timer = setInterval(function () { if (!step()) stop(); }, 260);
    }
    function step() { var ok = bfsStep(m, s); render(); return ok && s.head < s.tail; }

    function render() {
      paintTools();
      var done = s.head >= s.tail, path = done ? restorePath(s, m.start, m.goal) : [];
      var inQ = {}, pi = {};
      for (var k = s.head; k < s.tail; k++) inQ[s.queue[k].row * COLS + s.queue[k].col] = true;
      path.forEach(function (p) { pi[p.row * COLS + p.col] = true; });
      for (var r2 = 0; r2 < ROWS; r2++) for (var c2 = 0; c2 < COLS; c2++) {
        var b = btns[r2][c2], id = r2 * COLS + c2, d = s.dist[r2][c2], cls = "bf-c", txt = "", lab;
        var isS = same(m.start, { row: r2, col: c2 }), isG = same(m.goal, { row: r2, col: c2 });
        if (m.walls[r2][c2]) { cls += " wall"; txt = "#"; lab = "стіна"; }
        else {
          if (inQ[id]) cls += " inq"; else if (d >= 0) cls += " vis";
          if (pi[id]) cls += " path";
          if (isS || isG) cls += " sg";
          txt = isS ? "S" : isG ? "G" : d >= 0 ? String(d) : done ? "-1" : "";
          if (d < 0 && done && !isS && !isG) cls += " unr";
          lab = (isS ? "старт, " : isG ? "ціль, " : "") + (d >= 0 ? "dist " + d : "не відвідано");
        }
        if (same(s.cur, { row: r2, col: c2 }) && !done) cls += " cur";
        b.className = cls;
        b.textContent = txt;
        if ((isS || isG) && d > 0) b.appendChild(h("span", { class: "d" }, String(d)));
        b.setAttribute("aria-label", "row " + r2 + ", col " + c2 + ": " + lab);
        b.setAttribute("data-dist", String(d));
      }

      q.textContent = "";
      q.appendChild(document.createTextNode("head=" + s.head + " tail=" + s.tail + ":  "));
      var from = Math.max(0, s.head - 3);
      if (from > 0) q.appendChild(document.createTextNode("… "));
      for (var j = from; j < s.tail; j++) q.appendChild(h("span", { class: j < s.head ? "done" : "" }, cellStr(s.queue[j])));
      if (s.head === s.tail) q.appendChild(document.createTextNode("  — порожня"));
      q.scrollLeft = q.scrollWidth;

      msg.className = "bf-msg"; msg.textContent = "";
      var gd = s.dist[m.goal.row][m.goal.col];
      if (!s.cur) msg.textContent = "dist[S] = 0, S у черзі. Решта dist = -1 («ще не відвідано»). Натисни «Крок».";
      else if (!done) {
        msg.textContent = "cur = " + cellStr(s.cur) + " (dist " + s.dist[s.cur.row][s.cur.col] + "). " +
          (s.added.length ? "Додали в чергу: " + s.added.map(function (a) { return DIR_NAME[a.d] + " " + cellStr(a); }).join(", ") + " з dist " + (s.dist[s.cur.row][s.cur.col] + 1) + "." :
            "Нових сусідів немає (стіни, межа карти або вже відвідані).");
      } else if (gd >= 0) {
        msg.className = "bf-msg ok";
        msg.textContent = "Черга порожня — хвиля дійшла всюди, куди могла. Шлях відновлено через parent від G до S і розвернуто: " + gd + " кроків, " + path.length + " клітинок.";
      } else {
        msg.className = "bf-msg bad";
        msg.textContent = "Черга порожня, а dist[G] = -1 — хвиля до цілі не дійшла. Шляху немає: restore_path() повертає 0.";
      }

      code.textContent = "";
      var lines = ["while (head < tail) {", "    Cell cur = queue[head++];", "    for (int d = 0; d < 4; d++) {   /* N, S, W, E */",
        "        int nr = cur.row + DR[d], nc = cur.col + DC[d];", "        if (is_free(map, nr, nc) && dist[nr][nc] == -1) {",
        "            dist[nr][nc] = dist[cur.row][cur.col] + 1;", "            parent[nr][nc] = cur;", "            queue[tail++] = (Cell){nr, nc};", "        }", "    }", "}"];
      lines.forEach(function (l, i) {
        var c3 = "";
        if (s.cur && !done) c3 = i === 1 ? " cur" : (i >= 5 && i <= 7 && s.added.length) ? " hit" : "";
        code.appendChild(h("span", { class: "ln" + c3 }, l));
      });

      if (!done) term.textContent = "BFS ще йде… (" + s.head + " клітинок оброблено)";
      else if (gd >= 0) {
        term.textContent = "Довжина шляху: " + gd + " кроків, клітинок у шляху: " + path.length + "\n" +
          "Клітинки (row,col): " + path.map(cellStr).join(" ") + "\nНапрямки: " + directions(path);
      } else term.textContent = "Закрита ціль: dist = -1, клітинок у шляху: 0";
      stepBtn.disabled = done;
    }
    s = bfsInit(m);
    render();
  });
})();
