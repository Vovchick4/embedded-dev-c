/* Урок 12. Пісочниця git: коміти, гілки, switch, merge (fast-forward і коміт злиття) + граф і місії. */
(function () {
  "use strict";
  var h = EDC.h;
  var NS = "http://www.w3.org/2000/svg";

  var CSS =
    ".wid-git-graph .gg-svgw{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--surface-2);margin:8px 0}" +
    ".wid-git-graph .w-term{min-height:150px;max-height:260px;font-size:13px}" +
    ".wid-git-graph .gg-in{display:flex;gap:6px;align-items:center;background:var(--term-bg);color:var(--term-text);border-radius:10px;padding:6px 10px;margin-top:6px;font:14px var(--mono)}" +
    ".wid-git-graph .gg-in input{flex:1;min-width:0;background:transparent;border:0;color:var(--term-text);font:14px var(--mono);padding:4px 0;outline:none}" +
    ".wid-git-graph .gg-in:focus-within{outline:2px solid var(--accent);outline-offset:2px}" +
    ".wid-git-graph .gg-chips{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}" +
    ".wid-git-graph .gg-chips .btn{font:12px var(--mono);padding:4px 8px}" +
    ".wid-git-graph .gg-m{list-style:none;padding:0;margin:8px 0}" +
    ".wid-git-graph .gg-m li{padding:5px 8px;border-radius:8px;margin:3px 0;font-size:14px;border:1px solid var(--line)}" +
    ".wid-git-graph .gg-m li.done{background:var(--good-soft);border-color:var(--good)}" +
    ".wid-git-graph .gg-m li.now{border-color:var(--accent);background:var(--accent-soft)}" +
    ".wid-git-graph .gg-m li::before{content:'○ ';color:var(--muted)}" +
    ".wid-git-graph .gg-m li.done::before{content:'✓ ';color:var(--good);font-weight:700}" +
    ".wid-git-graph .gg-m code{font-size:13px}";

  var START = [
    { id: "82c91ff", msg: "Додано ліміт висоти" },
    { id: "fac43f9", msg: "Мінімальний заряд" }
  ];

  EDC.register("git-graph", "пісочниця git: гілки і злиття", function (body) {
    var wrap = h("div", { class: "wid-git-graph" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));

    wrap.appendChild(h("p", { class: "w-hint" },
      "Це репозиторій drone-config з уроку: у main уже є 2 коміти. Вводь команди git — граф нижче оновиться. " +
      "Спрощення: перед кожним git commit вважаємо, що ти змінив файл і зробив git add (тому коміт завжди вдається), а конфліктів немає — гілки змінюють різні файли."));

    var G, seq, missionsDone;
    function reset() {
      G = { commits: {}, order: [], branches: { main: null }, head: "main", lanes: { main: 0 }, laneCount: 1 };
      seq = 7;
      START.forEach(function (c, i) {
        G.commits[c.id] = { id: c.id, msg: c.msg, parents: i ? [START[i - 1].id] : [], lane: 0, n: i };
        G.order.push(c.id);
      });
      G.branches.main = START[1].id;
      missionsDone = [false, false, false, false];
    }
    reset();

    function newHash() {
      // детерміновані «хеші», схожі на справжні
      seq = (seq * 1103515245 + 12345) % 2147483648;
      var x = ((seq >>> 3) ^ (seq * 2654435761 >>> 0)) >>> 0;
      return ("0000000" + x.toString(16)).slice(-7);
    }
    function headCommit() { return G.branches[G.head]; }
    function ancestors(id) {
      var seen = {}, st = id ? [id] : [];
      while (st.length) { var c = st.pop(); if (seen[c]) continue; seen[c] = true; G.commits[c].parents.forEach(function (p) { st.push(p); }); }
      return seen;
    }
    function isAnc(a, b) { return !!ancestors(b)[a]; } // a — предок b (або той самий)
    function laneOf(br) {
      if (G.lanes[br] === undefined) G.lanes[br] = G.laneCount++;
      return G.lanes[br];
    }
    function addCommit(msg, parents) {
      var id = newHash();
      G.commits[id] = { id: id, msg: msg, parents: parents, lane: laneOf(G.head), n: G.order.length };
      G.order.push(id);
      G.branches[G.head] = id;
      return id;
    }

    var svgW = h("div", { class: "gg-svgw", role: "img" });
    var term = h("div", { class: "w-term", role: "log", "aria-live": "polite", "aria-label": "Вивід git" });
    var input = h("input", { type: "text", id: "gg-cmd", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "Команда git" });
    var chips = h("div", { class: "gg-chips" });
    var mlist = h("ol", { class: "gg-m", "aria-label": "Місії" });
    wrap.appendChild(h("div", { class: "w-hint" }, "Граф комітів (новіші — праворуч; HEAD — де ти зараз):"));
    wrap.appendChild(svgW);
    wrap.appendChild(term);
    wrap.appendChild(h("div", { class: "gg-in" }, h("label", { for: "gg-cmd" }, "$"), input));
    wrap.appendChild(chips);
    wrap.appendChild(h("div", { class: "w-hint" }, "Місії (перевіряються автоматично):"));
    wrap.appendChild(mlist);
    wrap.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn", "data-act": "reset", onclick: function () {
      reset(); lines = ["$ cd drone-config"]; flush(); render(); input.focus();
    } }, "Почати заново")));

    ["git status", "git branch", "git switch -c feature/battery", 'git commit -m "Перевірка заряду"', "git switch main",
      "git merge feature/battery", "git log --oneline"].forEach(function (c) {
      chips.appendChild(h("button", { type: "button", class: "btn", "data-cmd": c, onclick: function () { input.value = c; input.focus(); } }, c));
    });

    var MISSIONS = [
      "Створи гілку feature/battery і перейди на неї (git switch -c feature/battery).",
      "Зроби в ній 2 коміти (git commit -m \"...\").",
      "Повернись у main і влий гілку: git switch main, git merge feature/battery. Подивись: це fast-forward — main просто «переїхав» вперед, нового коміту немає.",
      "Справжнє злиття: створи гілку fix/rtl, зроби в ній коміт, потім коміт у main і злий fix/rtl у main — з'явиться коміт злиття з двома батьками."
    ];
    function checkMissions() {
      var m = missionsDone;
      if (!m[0] && G.branches["feature/battery"] !== undefined && G.head === "feature/battery") m[0] = true;
      if (m[0] && !m[1] && G.branches["feature/battery"]) {
        var a = ancestors(G.branches["feature/battery"]), b = ancestors(G.branches.main), cnt = 0;
        Object.keys(a).forEach(function (k) { if (!b[k]) cnt++; });
        if (cnt >= 2) m[1] = true;
      }
      if (m[1] && !m[2] && G.head === "main" && G.branches["feature/battery"] && isAnc(G.branches["feature/battery"], G.branches.main)) m[2] = true;
      if (m[2] && !m[3] && G.head === "main" && G.branches["fix/rtl"] && isAnc(G.branches["fix/rtl"], G.branches.main) &&
        G.commits[G.branches.main].parents.length === 2) m[3] = true;
      mlist.innerHTML = "";
      var nowSet = false;
      MISSIONS.forEach(function (t, i) {
        var cls = m[i] ? "done" : (!nowSet ? (nowSet = true, "now") : "");
        mlist.appendChild(h("li", { class: cls, "data-mission": i }, t));
      });
      if (m.every(Boolean)) mlist.appendChild(h("li", { class: "done" }, "Усі місії виконано! Тепер те саме — у справжньому терміналі (практичне завдання уроку)."));
    }

    var lines = ["$ cd drone-config"];
    function out(s) { if (s !== "") lines.push(s); }
    function flush() { term.textContent = lines.join("\n"); term.scrollTop = term.scrollHeight; }

    function parse(cmd) {
      // токени з урахуванням лапок
      var t = [], re = /"([^"]*)"|'([^']*)'|(\S+)/g, m;
      while ((m = re.exec(cmd))) t.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
      return t;
    }
    function validName(n) { return /^[A-Za-z0-9._\/-]+$/.test(n) && !/^[-\/.]|\/$|\.\.|\/\//.test(n); }
    function short(id) { return id; }

    function branchCreate(name, switchTo) {
      if (!validName(name)) { out("fatal: '" + name + "' is not a valid branch name"); return false; }
      if (G.branches[name] !== undefined) { out("fatal: a branch named '" + name + "' already exists"); return false; }
      G.branches[name] = headCommit();
      if (switchTo) { G.head = name; out("Switched to a new branch '" + name + "'"); }
      return true;
    }
    function doSwitch(name, viaCheckout) {
      if (G.branches[name] === undefined) {
        out(viaCheckout ? "error: pathspec '" + name + "' did not match any file(s) known to git" : "fatal: invalid reference: " + name);
        return;
      }
      if (G.head === name) { out("Already on '" + name + "'"); return; }
      G.head = name;
      out("Switched to branch '" + name + "'");
    }
    function doMerge(name, noff) {
      if (!name) { out("fatal: No remote for the current branch."); return; }
      if (G.branches[name] === undefined) { out("merge: " + name + " - not something we can merge"); return; }
      var cur = headCommit(), other = G.branches[name];
      if (isAnc(other, cur)) { out("Already up to date."); return; }
      if (isAnc(cur, other) && !noff) {
        out("Updating " + short(cur) + ".." + short(other));
        out("Fast-forward");
        var n = 0; Object.keys(ancestors(other)).forEach(function (k) { if (!ancestors(cur)[k]) n++; });
        out(" config.h | " + n + " " + "+".repeat(Math.min(n, 20)));
        out(" 1 file changed, " + n + " insertion" + (n > 1 ? "s" : "") + "(+)");
        G.branches[G.head] = other;
        return;
      }
      addCommit("Merge branch '" + name + "'" + (G.head === "main" ? "" : " into " + G.head), [cur, other]);
      out("Merge made by the 'ort' strategy.");
      out(" battery.c | 1 +");
      out(" 1 file changed, 1 insertion(+)");
      out("(справжній git спершу відкриє редактор з повідомленням «Merge branch '" + name + "'» — збережи і закрий його)");
    }
    function logLines(all) {
      var reach = {};
      if (all) Object.keys(G.branches).forEach(function (b) { if (G.branches[b]) Object.assign(reach, ancestors(G.branches[b])); });
      else reach = ancestors(headCommit());
      var ids = G.order.filter(function (id) { return reach[id]; }).reverse();
      ids.forEach(function (id) {
        var dec = [];
        if (G.branches[G.head] === id) dec.push("HEAD -> " + G.head);
        Object.keys(G.branches).sort().forEach(function (b) { if (b !== G.head && G.branches[b] === id) dec.push(b); });
        out(id + (dec.length ? " (" + dec.join(", ") + ")" : "") + " " + G.commits[id].msg);
      });
    }

    function exec(raw) {
      var cmd = raw.trim();
      out("$ " + cmd);
      if (!cmd) { flush(); return; }
      var t = parse(cmd);
      if (t[0] === "clear") { lines = []; flush(); return; }
      if (t[0] !== "git") { out("(у пісочниці працюють лише команди git: commit, branch, switch, checkout, merge, log, status)"); flush(); return; }
      var sub = t[1], a = t.slice(2);
      switch (sub) {
        case "commit": {
          var mi = a.indexOf("-m"), am = a.indexOf("-am");
          var k = mi >= 0 ? mi : am;
          if (k < 0) { out("(без -m справжній git відкриє редактор; у пісочниці пиши: git commit -m \"опис\")"); break; }
          var msg = a[k + 1];
          if (!msg) { out("error: switch `m' requires a value"); break; }
          var parent = headCommit();
          var id = addCommit(msg, parent ? [parent] : []);
          out("[" + G.head + " " + id + "] " + msg);
          out(" 1 file changed, 1 insertion(+)");
          break;
        }
        case "add": if (!a.length) out("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?"); break;
        case "branch":
          if (!a.length) {
            Object.keys(G.branches).sort().forEach(function (b) { out((b === G.head ? "* " : "  ") + b); });
          } else if (a[0] === "-d" || a[0] === "-D") {
            var nm = a[1];
            if (G.branches[nm] === undefined) out("error: branch '" + nm + "' not found");
            else if (nm === G.head) out("error: cannot delete branch '" + nm + "' used by worktree at '/home/student/drone-config'");
            else if (a[0] === "-d" && !isAnc(G.branches[nm], headCommit())) out("error: the branch '" + nm + "' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D " + nm + "'");
            else { out("Deleted branch " + nm + " (was " + G.branches[nm] + ")."); delete G.branches[nm]; }
          } else branchCreate(a[0], false);
          break;
        case "switch":
          if (a[0] === "-c" || a[0] === "--create") { if (!a[1]) out("error: switch `c' requires a value"); else branchCreate(a[1], true); }
          else if (!a[0]) out("fatal: missing branch or commit argument");
          else doSwitch(a[0], false);
          break;
        case "checkout":
          if (a[0] === "-b") { if (!a[1]) out("error: switch `b' requires a value"); else branchCreate(a[1], true); }
          else if (!a[0]) out("Your branch is up to date.");
          else doSwitch(a[0], true);
          break;
        case "merge": doMerge(a.filter(function (x) { return x[0] !== "-"; })[0], a.indexOf("--no-ff") >= 0); break;
        case "log":
          if (a.indexOf("--oneline") < 0) out("(у пісочниці: git log --oneline, можна з --all)");
          else { logLines(a.indexOf("--all") >= 0); if (a.indexOf("--graph") >= 0) out("(малюнок гілок — у графі вище)"); }
          break;
        case "status":
          out("On branch " + G.head);
          out("nothing to commit, working tree clean");
          break;
        case "init": out("Reinitialized existing Git repository in /home/student/drone-config/.git/"); break;
        case "push": case "pull": out("(у пісочниці немає GitHub — це тема розділу «GitHub і віддалені репозиторії»)"); break;
        default: out("git: '" + (sub || "") + "' is not a git command. See 'git --help'.");
      }
      flush();
      render();
    }

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); var v = input.value; input.value = ""; exec(v); }
    });

    function el(tag, attrs, text) {
      var e = document.createElementNS(NS, tag);
      Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
      if (text !== undefined) e.textContent = text;
      return e;
    }

    function render() {
      var DX = 78, DY = 62, X0 = 40, Y0 = 46;
      var n = G.order.length, lanes = G.laneCount;
      var W = X0 + (n - 1) * DX + 140, H = Y0 + (lanes - 1) * DY + 54;
      var svg = el("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, "font-family": "ui-monospace, monospace", "font-size": "11" });
      function pos(id) { var c = G.commits[id]; return [X0 + c.n * DX, Y0 + c.lane * DY]; }
      // ребра
      G.order.forEach(function (id) {
        var p2 = pos(id);
        G.commits[id].parents.forEach(function (pid) {
          var p1 = pos(pid), d;
          if (p1[1] === p2[1]) d = "M" + p1[0] + "," + p1[1] + " L" + p2[0] + "," + p2[1];
          else d = "M" + p1[0] + "," + p1[1] + " C" + (p1[0] + DX * 0.6) + "," + p1[1] + " " + (p2[0] - DX * 0.6) + "," + p2[1] + " " + p2[0] + "," + p2[1];
          svg.appendChild(el("path", { d: d, style: "fill:none;stroke:var(--muted);stroke-width:2" }));
        });
      });
      // коміти
      var hc = headCommit();
      G.order.forEach(function (id) {
        var p = pos(id), c = G.commits[id], merge = c.parents.length > 1;
        var g = el("g", {});
        g.appendChild(el("title", {}, id + " " + c.msg));
        g.appendChild(el("circle", { cx: p[0], cy: p[1], r: merge ? 9 : 8, "data-commit": id,
          style: "stroke-width:2;stroke:" + (merge ? "var(--warn)" : "var(--accent)") + ";fill:" + (id === hc ? (merge ? "var(--warn)" : "var(--accent)") : "var(--surface)") }));
        g.appendChild(el("text", { x: p[0], y: p[1] + 22, "text-anchor": "middle", style: "fill:var(--muted)" }, id));
        svg.appendChild(g);
      });
      // мітки гілок: стосом над комітом
      var stack = {};
      Object.keys(G.branches).sort(function (a, b) { return a === G.head ? -1 : b === G.head ? 1 : a < b ? -1 : 1; }).forEach(function (b) {
        var id = G.branches[b]; if (!id) return;
        var p = pos(id), k = stack[id] || 0; stack[id] = k + 1;
        var label = (b === G.head ? "HEAD → " : "") + b;
        var w = label.length * 6.8 + 10, x = p[0] - 10, y = p[1] - 22 - k * 17;
        var cur = b === G.head;
        svg.appendChild(el("rect", { x: x, y: y - 11, width: w, height: 15, rx: 4, "data-branch": b,
          style: "fill:" + (cur ? "var(--accent)" : "var(--accent-soft)") + ";stroke:var(--accent)" }));
        svg.appendChild(el("text", { x: x + 5, y: y, style: "font-weight:700;fill:" + (cur ? "var(--surface)" : "var(--accent-text)") }, label));
      });
      // зсуваємо все вниз, якщо міток багато
      var maxStack = 0; Object.keys(stack).forEach(function (k) { maxStack = Math.max(maxStack, stack[k]); });
      if (maxStack > 1) {
        var extra = (maxStack - 1) * 17;
        svg.setAttribute("height", H + extra);
        svg.setAttribute("viewBox", "0 " + (-extra) + " " + W + " " + (H + extra));
      }
      svgW.innerHTML = "";
      svgW.appendChild(svg);
      svgW.setAttribute("aria-label", "Граф: " + n + " комітів, гілки " + Object.keys(G.branches).join(", ") + "; HEAD на " + G.head);
      svgW.scrollLeft = svgW.scrollWidth;
      checkMissions();
    }

    flush();
    render();
  });
})();
