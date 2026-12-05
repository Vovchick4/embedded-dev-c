/* Віджет уроку 2: тренажер терміналу bash з віртуальною файловою системою і перевіркою завдань. */
(function () {
  "use strict";
  var h = EDC.h;
  var HOME = "/home/student";
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function F(data, t) { return { t: "f", d: data, m: t || "Dec  1 09:00" }; }
  function D(c, t) { return { t: "d", c: c || {}, m: t || "Dec  1 09:00" }; }
  function initialFs() {
    return D({
      home: D({
        student: D({
          ".bashrc": F("# налаштування bash\nalias ll='ls -l'\n"),
          "notes.txt": F("Купити пропелери 5 дюймів\nЗарядити батарею 4S\nПрочитати урок 2\n"),
          "telemetry.log": F("12:00:01 INFO arm\n12:00:05 INFO takeoff alt=10\n12:01:10 ERROR GPS lost\n" +
            "12:01:15 INFO GPS fix sats=9\n12:02:30 ERROR battery low 14.1V\n12:03:00 INFO land\n"),
          "old_build": D({ "main.o": F("\u007fELF...\n"), "test.o": F("\u007fELF...\n") }),
          "embedded-dev-c": D({ "README.md": F("# Embedded Dev C\nКурс програмування мікроконтролерів на C.\n") })
        })
      }),
      usr: D({ bin: D({ gcc: F("(програма)\n"), git: F("(програма)\n") }),
        include: D({ "stdio.h": F("/* фрагмент */\nextern int printf (const char *__restrict __format, ...);\n") }) }),
      etc: D({ hostname: F("drone\n") }),
      tmp: D({})
    });
  }
  function fresh() { return { fs: initialFs(), cwd: HOME, hist: [], flags: {}, code: 0 }; }

  // ---- Перевірка завдань (за станом ФС) ----
  var TASKS = [
    ["Створи папку ~/practice", "mkdir ~/practice", function (S) { return isDir(S, HOME + "/practice"); }],
    ["Запиши у ~/practice/flight.log щонайменше 2 рядки зі словом ERROR", "echo \"12:01 ERROR GPS lost\" > flight.log, потім >> для наступних рядків",
      function (S) { var n = get(S, HOME + "/practice/flight.log"); return !!n && n.t === "f" && countMatch(n.d, "ERROR") >= 2; }],
    ["Порахуй рядки з ERROR у flight.log", "grep -c ERROR flight.log", function (S) { return !!S.flags.grepc; }],
    ["Створи ~/practice/logs/2026/flight1 однією командою", "mkdir -p logs/2026/flight1",
      function (S) { return isDir(S, HOME + "/practice/logs/2026/flight1"); }],
    ["Скопіюй flight.log у flight1 і перейменуй копію на day1.log", "cp, потім mv (оригінал має лишитися в ~/practice)",
      function (S) {
        var d = get(S, HOME + "/practice/logs/2026/flight1/day1.log");
        return !!d && d.t === "f" && countMatch(d.d, "ERROR") >= 2 && !!get(S, HOME + "/practice/flight.log") &&
          !get(S, HOME + "/practice/logs/2026/flight1/flight.log");
      }],
    ["Видали папку ~/old_build разом із вмістом", "rm -r ~/old_build", function (S) { return !get(S, HOME + "/old_build"); }]
  ];
  function countMatch(text, pat) { return text.split("\n").filter(function (l) { return l.indexOf(pat) >= 0; }).length; }

  // ---- Шляхи ----
  function parts(S, p) {
    if (p === "~" || p.indexOf("~/") === 0) p = HOME + p.slice(1);
    var base = p.charAt(0) === "/" ? [] : S.cwd.split("/").filter(Boolean);
    p.split("/").forEach(function (seg) {
      if (!seg || seg === ".") return;
      if (seg === "..") base.pop(); else base.push(seg);
    });
    return base;
  }
  function abs(S, p) { return "/" + parts(S, p).join("/"); }
  function getP(S, arr) {
    var n = S.fs;
    for (var i = 0; i < arr.length; i++) {
      if (!n || n.t !== "d" || !Object.prototype.hasOwnProperty.call(n.c, arr[i])) return null;
      n = n.c[arr[i]];
    }
    return n;
  }
  function get(S, p) { return getP(S, parts(S, p)); }
  function isDir(S, p) { var n = get(S, p); return !!n && n.t === "d"; }
  function now() {
    var d = new Date();
    return MON[d.getMonth()] + " " + (d.getDate() < 10 ? " " : "") + d.getDate() + " " +
      ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2);
  }
  function clone(n) { return JSON.parse(JSON.stringify(n)); }
  function u8len(s) { return new TextEncoder().encode(s).length; }
  function shortCwd(S) { return S.cwd === HOME ? "~" : S.cwd.indexOf(HOME + "/") === 0 ? "~" + S.cwd.slice(HOME.length) : S.cwd; }

  // ---- Розбір рядка ----
  function tokenize(line) {
    var out = [], cur = "", has = false, q = null, glob = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (q) { if (ch === q) q = null; else cur += ch; continue; }
      if (ch === "\"" || ch === "'") { q = ch; has = true; continue; }
      if (ch === " " || ch === "\t") { if (has) { out.push({ v: cur, g: glob }); cur = ""; has = false; glob = false; } continue; }
      if (ch === ">" || ch === "|") {
        if (has) { out.push({ v: cur, g: glob }); cur = ""; has = false; glob = false; }
        if (ch === ">" && line.charAt(i + 1) === ">") { out.push({ op: ">>" }); i++; } else out.push({ op: ch });
        continue;
      }
      if (ch === "*" ) glob = true;
      if (ch === "~" && !has && (i + 1 === line.length || line.charAt(i + 1) === "/" || line.charAt(i + 1) === " ")) { cur += HOME; has = true; continue; }
      cur += ch; has = true;
    }
    if (q) return { err: "bash: незакриті лапки " + q + " (у справжньому bash з'явиться запрошення > для продовження)" };
    if (has) out.push({ v: cur, g: glob });
    return { toks: out };
  }
  function expandGlob(S, t) {
    if (!t.g) return [t.v];
    var i = t.v.lastIndexOf("/");
    var dir = i >= 0 ? t.v.slice(0, i + 1) : "";
    var pat = t.v.slice(i + 1);
    var node = get(S, dir || ".");
    if (!node || node.t !== "d") return [t.v];
    var re = new RegExp("^" + pat.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
    var m = Object.keys(node.c).filter(function (n) { return n.charAt(0) !== "." && re.test(n); }).sort();
    return m.length ? m.map(function (n) { return dir + n; }) : [t.v];
  }

  // ---- Команди: повертають { out:[рядки], err:[рядки], code } ----
  function opts(args, allowed, cmd, R) {
    var o = {}, rest = [];
    for (var i = 0; i < args.length; i++) {
      var a = args[i];
      if (a.length > 1 && a.charAt(0) === "-" && a !== "--") {
        for (var k = 1; k < a.length; k++) {
          var c = a.charAt(k);
          if (allowed.indexOf(c) < 0) { R.err.push(cmd + ": invalid option -- '" + c + "'", "Try '" + cmd + " --help' for more information."); R.code = 2; return null; }
          o[c] = true;
        }
      } else rest.push(a);
    }
    o._ = rest;
    return o;
  }
  function parentOf(S, p) {
    var arr = parts(S, p);
    var name = arr.pop();
    return { dir: getP(S, arr), name: name, path: "/" + arr.join("/") };
  }

  var CMDS = {
    help: function () {
      return { out: ["Команди тренажера:",
        "  pwd                     де я",
        "  ls [-l] [-a] [шлях]     список файлів",
        "  cd [шлях]               перейти (cd .., cd ~, cd /usr/include)",
        "  mkdir [-p] папка        створити папку",
        "  touch файл              створити порожній файл",
        "  cat файл                показати вміст",
        "  echo \"текст\" > файл     записати (>> — дописати в кінець)",
        "  cp [-r] що куди         копіювати",
        "  mv що куди              перемістити або перейменувати",
        "  rm [-r] шлях            видалити (назавжди!)",
        "  grep [-c] [-n] [-i] слово файл   знайти рядки",
        "  clear, history, whoami, help",
        "Стрілки ↑/↓ — попередні команди, Tab — доповнити ім'я файлу."], code: 0 };
    },
    pwd: function (S) { return { out: [S.cwd], code: 0 }; },
    whoami: function () { return { out: ["student"], code: 0 }; },
    clear: function () { return { clear: true, code: 0 }; },
    history: function (S) {
      return { out: S.hist.map(function (c, i) { return ("     " + (i + 1)).slice(-5) + "  " + c; }), code: 0 };
    },
    echo: function (S, args) { return { out: [args.join(" ")], code: 0 }; },
    cd: function (S, args, R) {
      if (args.length > 1) { R.err.push("bash: cd: too many arguments"); R.code = 1; return R; }
      var p = args.length ? args[0] : HOME;
      if (p === "-") p = S.oldpwd || S.cwd;
      var n = get(S, p);
      if (!n) { R.err.push("bash: cd: " + p + ": No such file or directory"); R.code = 1; return R; }
      if (n.t !== "d") { R.err.push("bash: cd: " + p + ": Not a directory"); R.code = 1; return R; }
      S.oldpwd = S.cwd;
      S.cwd = abs(S, p);
      return R;
    },
    ls: function (S, args, R) {
      var o = opts(args, "laA1", "ls", R); if (!o) return R;
      var list = o._.length ? o._ : ["."];
      var files = [], dirs = [];
      list.forEach(function (p) {
        var n = get(S, p);
        if (!n) { R.err.push("ls: cannot access '" + p + "': No such file or directory"); R.code = 2; }
        else if (n.t === "d") dirs.push([p, n]); else files.push([p, n]);
      });
      function fmt(name, n) {
        if (!o.l) return { name: name, dir: n.t === "d" };
        var size = n.t === "d" ? 4096 : u8len(n.d);
        return { name: name, dir: n.t === "d", pre: (n.t === "d" ? "drwxr-xr-x 2" : "-rw-r--r-- 1") + " student student " +
          ("      " + size).slice(-6) + " " + n.m + " " };
      }
      var blocks = [];
      if (files.length) blocks.push({ items: files.map(function (f) { return fmt(f[0], f[1]); }) });
      dirs.forEach(function (d) {
        var names = Object.keys(d[1].c).filter(function (k) { return o.a || o.A || k.charAt(0) !== "."; });
        names.sort(function (a, b) { return a.replace(/^\./, "").localeCompare(b.replace(/^\./, "")); });
        var items = names.map(function (k) { return fmt(k, d[1].c[k]); });
        if (o.a) items = [fmt(".", d[1]), fmt("..", d[1])].concat(items);
        blocks.push({ title: (list.length > 1 ? d[0] + ":" : null), items: items, total: o.l ? "total " + items.length * 4 : null });
      });
      blocks.forEach(function (b, i) {
        if (i > 0) R.out.push("");
        if (b.title) R.out.push(b.title);
        if (b.total) R.out.push(b.total);
        if (o.l || o["1"]) b.items.forEach(function (it) { R.out.push({ parts: [it.pre || "", it] }); });
        else if (b.items.length) R.out.push({ parts: b.items.reduce(function (acc, it, j) { if (j) acc.push("  "); acc.push(it); return acc; }, []) });
      });
      return R;
    },
    mkdir: function (S, args, R) {
      var o = opts(args, "p", "mkdir", R); if (!o) return R;
      if (!o._.length) { R.err.push("mkdir: missing operand", "Try 'mkdir --help' for more information."); R.code = 1; return R; }
      o._.forEach(function (p) {
        var arr = parts(S, p);
        if (o.p) {
          var n = S.fs;
          for (var i = 0; i < arr.length; i++) {
            if (!n.c[arr[i]]) n.c[arr[i]] = D({}, now());
            n = n.c[arr[i]];
            if (n.t !== "d") { R.err.push("mkdir: cannot create directory ‘" + p + "’: Not a directory"); R.code = 1; return; }
          }
          return;
        }
        var pr = parentOf(S, p);
        if (getP(S, arr)) { R.err.push("mkdir: cannot create directory ‘" + p + "’: File exists"); R.code = 1; return; }
        if (!pr.dir || pr.dir.t !== "d") { R.err.push("mkdir: cannot create directory ‘" + p + "’: No such file or directory"); R.code = 1; return; }
        pr.dir.c[pr.name] = D({}, now());
      });
      return R;
    },
    touch: function (S, args, R) {
      if (!args.length) { R.err.push("touch: missing file operand", "Try 'touch --help' for more information."); R.code = 1; return R; }
      args.forEach(function (p) {
        var n = get(S, p);
        if (n) { n.m = now(); return; }
        var pr = parentOf(S, p);
        if (!pr.dir || pr.dir.t !== "d") { R.err.push("touch: cannot touch '" + p + "': No such file or directory"); R.code = 1; return; }
        pr.dir.c[pr.name] = F("", now());
      });
      return R;
    },
    cat: function (S, args, R) {
      if (!args.length) { R.err.push("cat: у тренажері потрібно вказати файл, наприклад cat notes.txt"); R.code = 1; return R; }
      args.forEach(function (p) {
        var n = get(S, p);
        if (!n) { R.err.push("cat: " + p + ": No such file or directory"); R.code = 1; return; }
        if (n.t === "d") { R.err.push("cat: " + p + ": Is a directory"); R.code = 1; return; }
        var lines = n.d.split("\n");
        if (lines[lines.length - 1] === "") lines.pop();
        R.out = R.out.concat(lines);
      });
      return R;
    },
    grep: function (S, args, R) {
      var o = opts(args, "cni", "grep", R); if (!o) return R;
      if (o._.length < 2) { R.err.push("Usage: grep [OPTION]... PATTERNS [FILE]...", "Try 'grep --help' for more information."); R.code = 2; return R; }
      var pat = o._[0], files = o._.slice(1), found = false;
      files.forEach(function (p) {
        var n = get(S, p);
        if (!n) { R.err.push("grep: " + p + ": No such file or directory"); R.code = 2; return; }
        if (n.t === "d") { R.err.push("grep: " + p + ": Is a directory"); return; }
        var pre = files.length > 1 ? p + ":" : "";
        var lines = n.d.split("\n"); if (lines[lines.length - 1] === "") lines.pop();
        var cnt = 0;
        lines.forEach(function (l, i) {
          var hit = o.i ? l.toLowerCase().indexOf(pat.toLowerCase()) >= 0 : l.indexOf(pat) >= 0;
          if (!hit) return;
          cnt++;
          if (!o.c) R.out.push(pre + (o.n ? (i + 1) + ":" : "") + l);
        });
        if (o.c) R.out.push(pre + cnt);
        if (cnt) found = true;
        if (o.c && cnt >= 2 && pat === "ERROR" && /(^|\/)flight\.log$/.test(p)) S.flags.grepc = true;
      });
      if (!R.code) R.code = found ? 0 : 1;
      return R;
    },
    cp: function (S, args, R) { return copyMove(S, args, R, "cp"); },
    mv: function (S, args, R) { return copyMove(S, args, R, "mv"); },
    rm: function (S, args, R) {
      var o = opts(args, "rRf", "rm", R); if (!o) return R;
      if (!o._.length) { if (!o.f) { R.err.push("rm: missing operand", "Try 'rm --help' for more information."); R.code = 1; } return R; }
      o._.forEach(function (p) {
        var arr = parts(S, p);
        if (!arr.length && (o.r || o.R)) { R.err.push("rm: it is dangerous to operate recursively on '/'", "rm: use --no-preserve-root to override this failsafe"); R.code = 1; return; }
        var n = getP(S, arr);
        if (!n) { if (!o.f) { R.err.push("rm: cannot remove '" + p + "': No such file or directory"); R.code = 1; } return; }
        if (n.t === "d" && !(o.r || o.R)) { R.err.push("rm: cannot remove '" + p + "': Is a directory"); R.code = 1; return; }
        var pr = parentOf(S, p);
        delete pr.dir.c[pr.name];
      });
      return R;
    },
    rmdir: function (S, args, R) {
      args.forEach(function (p) {
        var n = get(S, p);
        if (!n) { R.err.push("rmdir: failed to remove '" + p + "': No such file or directory"); R.code = 1; return; }
        if (n.t !== "d") { R.err.push("rmdir: failed to remove '" + p + "': Not a directory"); R.code = 1; return; }
        if (Object.keys(n.c).length) { R.err.push("rmdir: failed to remove '" + p + "': Directory not empty"); R.code = 1; return; }
        var pr = parentOf(S, p); delete pr.dir.c[pr.name];
      });
      return R;
    }
  };
  ["nano", "less", "man", "vim"].forEach(function (c) {
    CMDS[c] = function (S, args, R) {
      if (c === "less") return CMDS.cat(S, args, R);
      R.err.push(c + ": у тренажері цієї програми немає. " + (c === "man" ? "Спробуй help." : "Запиши текст так: echo \"рядок\" > файл"));
      R.code = 1; return R;
    };
  });

  function copyMove(S, args, R, cmd) {
    var o = opts(args, cmd === "cp" ? "rRf" : "f", cmd, R); if (!o) return R;
    var a = o._;
    if (!a.length) { R.err.push(cmd + ": missing file operand", "Try '" + cmd + " --help' for more information."); R.code = 1; return R; }
    if (a.length === 1) { R.err.push(cmd + ": missing destination file operand after '" + a[0] + "'", "Try '" + cmd + " --help' for more information."); R.code = 1; return R; }
    var dest = a[a.length - 1], srcs = a.slice(0, -1);
    var dn = get(S, dest);
    if (srcs.length > 1 && !(dn && dn.t === "d")) { R.err.push(cmd + ": target '" + dest + "': Not a directory"); R.code = 1; return R; }
    srcs.forEach(function (sp) {
      var sn = get(S, sp);
      if (!sn) { R.err.push(cmd + ": cannot stat '" + sp + "': No such file or directory"); R.code = 1; return; }
      if (cmd === "cp" && sn.t === "d" && !(o.r || o.R)) { R.err.push("cp: -r not specified; omitting directory '" + sp + "'"); R.code = 1; return; }
      var sAbs = abs(S, sp), tPath, tDir, tName;
      if (dn && dn.t === "d") { tDir = dn; tName = parts(S, sp).pop(); tPath = abs(S, dest) + "/" + tName; }
      else { var pr = parentOf(S, dest); tDir = pr.dir; tName = pr.name; tPath = abs(S, dest); }
      if (!tDir || tDir.t !== "d") {
        R.err.push(cmd === "cp" ? "cp: cannot create regular file '" + dest + "': No such file or directory" :
          "mv: cannot move '" + sp + "' to '" + dest + "': No such file or directory"); R.code = 1; return;
      }
      if (tPath === sAbs) { R.err.push(cmd + ": '" + sp + "' and '" + dest + "' are the same file"); R.code = 1; return; }
      if (sn.t === "d" && (tPath + "/").indexOf(sAbs + "/") === 0) {
        R.err.push(cmd === "cp" ? "cp: cannot copy a directory, '" + sp + "', into itself, '" + dest + "'" :
          "mv: cannot move '" + sp + "' to a subdirectory of itself, '" + dest + "'"); R.code = 1; return;
      }
      var ex = tDir.c[tName];
      if (ex && ex.t === "d" && sn.t !== "d") { R.err.push(cmd + ": cannot overwrite directory '" + tPath + "' with non-directory"); R.code = 1; return; }
      var copy = clone(sn);
      if (cmd === "cp") copy.m = now();
      tDir.c[tName] = copy;
      if (cmd === "mv") { var sp2 = parentOf(S, sp); delete sp2.dir.c[sp2.name]; }
    });
    return R;
  }

  function run(S, line) {
    var R = { out: [], err: [], code: 0 };
    var tk = tokenize(line.replace(/\$\?/g, String(S.code)).replace(/\$HOME/g, HOME));
    if (tk.err) { R.err.push(tk.err); R.code = 2; return R; }
    var toks = tk.toks;
    if (!toks.length) return null;
    var redir = null, words = [];
    for (var i = 0; i < toks.length; i++) {
      var t = toks[i];
      if (t.op === "|") { R.err.push("Конвеєр | у тренажері не підтримується — у справжньому bash він працює (урок 2, «Корисні прийоми»)."); R.code = 2; return R; }
      if (t.op) {
        var f = toks[i + 1];
        if (!f || f.op) { R.err.push("bash: syntax error near unexpected token `newline'"); R.code = 2; return R; }
        redir = { op: t.op, file: f.v }; i++; continue;
      }
      words = words.concat(expandGlob(S, t));
    }
    if (!words.length) return R;
    var name = words[0];
    var fn = Object.prototype.hasOwnProperty.call(CMDS, name) ? CMDS[name] : null;
    if (!fn) {
      R.err.push(/^\.?\//.test(name) ? "bash: " + name + ": No such file or directory" : "bash: " + name + ": command not found");
      if (/^[A-Z]/.test(name) && CMDS[name.toLowerCase()]) R.err.push("Підказка: у Linux регістр важливий — пиши " + name.toLowerCase());
      R.code = 127; return R;
    }
    var res = fn(S, words.slice(1), R) || R;
    res.out = res.out || []; res.err = res.err || [];
    if (redir) {
      var pr = parentOf(S, redir.file), ex = get(S, redir.file);
      if (ex && ex.t === "d") { res.err.push("bash: " + redir.file + ": Is a directory"); res.code = 1; res.out = []; return res; }
      if (!pr.dir || pr.dir.t !== "d") { res.err.push("bash: " + redir.file + ": No such file or directory"); res.code = 1; res.out = []; return res; }
      var text = res.out.map(plain).join("\n") + (res.out.length ? "\n" : "");
      if (redir.op === ">>" && ex) { ex.d += text; ex.m = now(); }
      else pr.dir.c[pr.name] = F(text, now());
      res.out = [];
    }
    return res;
  }
  function plain(l) { return typeof l === "string" ? l : l.parts.map(function (p) { return typeof p === "string" ? p : p.name; }).join(""); }

  function complete(S, line) {
    var m = /(\S*)$/.exec(line), word = m[1];
    var i = word.lastIndexOf("/");
    var dirPart = i >= 0 ? word.slice(0, i + 1) : "", pre = word.slice(i + 1);
    if (line.trim() === word) return null; // ім'я команди не доповнюємо
    var node = get(S, dirPart || ".");
    if (!node || node.t !== "d") return null;
    var c = Object.keys(node.c).filter(function (n) { return n.indexOf(pre) === 0 && (pre.charAt(0) === "." || n.charAt(0) !== "."); });
    if (!c.length) return null;
    var common = c.reduce(function (a, b) { var k = 0; while (k < a.length && a.charAt(k) === b.charAt(k)) k++; return a.slice(0, k); });
    if (c.length === 1) common = c[0] + (node.c[c[0]].t === "d" ? "/" : " ");
    return { line: line.slice(0, line.length - word.length) + dirPart + common, options: c.length > 1 ? c : null };
  }

  EDC.register("terminal-sim", "тренажер терміналу", function (body) {
    body.classList.add("wid-terminal-sim");
    body.appendChild(h("style", null,
      ".wid-terminal-sim .ts-term{cursor:text;min-height:220px}" +
      ".wid-terminal-sim .ts-p{color:color-mix(in srgb,var(--accent) 45%,var(--term-text));font-weight:600}" +
      ".wid-terminal-sim .ts-e{color:color-mix(in srgb,var(--bad) 55%,var(--term-text))}" +
      ".wid-terminal-sim .ts-d{color:color-mix(in srgb,var(--accent) 45%,var(--term-text));font-weight:700}" +
      ".wid-terminal-sim .ts-in{display:flex;gap:0;align-items:baseline}" +
      ".wid-terminal-sim .ts-in input{flex:1;min-width:40px;background:transparent;border:0;outline:0;color:var(--term-text);font:inherit;padding:0;margin:0 0 0 1ch;border-radius:0}" +
      ".wid-terminal-sim .ts-tasks{list-style:none;padding:0;margin:8px 0}" +
      ".wid-terminal-sim .ts-tasks li{padding:6px 8px;border-radius:8px;margin:3px 0;display:flex;gap:8px}" +
      ".wid-terminal-sim .ts-tasks li.ok{background:var(--good-soft)}" +
      ".wid-terminal-sim .ts-mark{flex:none;width:20px;font-weight:700}" +
      ".wid-terminal-sim .ts-tasks li.ok .ts-mark{color:var(--good)}" +
      ".wid-terminal-sim .ts-tasks small{display:block;color:var(--muted);font-family:var(--mono);font-size:12px}" +
      ".wid-terminal-sim .ts-tasks summary{cursor:pointer;font-size:12px;width:max-content}"));

    var store = EDC.store("terminal-sim", null);
    var S = store.get();
    if (!S || !S.fs || !S.cwd) S = fresh();
    S.flags = S.flags || {}; S.hist = S.hist || [];
    var hpos = S.hist.length;

    body.appendChild(h("p", { class: "w-hint" },
      "Клацни в чорне вікно і вводь команди з уроку, Enter — виконати. Ти — користувач student, домашня папка ~ = /home/student. " +
      "Почни з pwd і ls. Виконуй завдання нижче — вони відмічаються самі. help — список команд."));

    var term = h("div", { class: "w-term ts-term", role: "log", "aria-live": "polite" });
    var outBox = h("div");
    var prompt = h("span", { class: "ts-p" });
    var inp = h("input", { type: "text", "aria-label": "Команда терміналу", autocomplete: "off", autocapitalize: "off", spellcheck: "false" });
    term.appendChild(outBox);
    term.appendChild(h("div", { class: "ts-in" }, prompt, inp));
    term.addEventListener("click", function () { if (!window.getSelection || !String(window.getSelection())) inp.focus(); });
    body.appendChild(term);

    var taskHead = h("div", { style: "font-weight:600;margin-top:12px" });
    var taskList = h("ul", { class: "ts-tasks" });
    var reset = h("button", { type: "button", class: "btn", onclick: function () {
      S = fresh(); hpos = 0; outBox.textContent = ""; welcome(); save(); inp.focus();
    } }, "Почати заново");
    body.appendChild(taskHead);
    body.appendChild(taskList);
    body.appendChild(h("div", { class: "w-row" }, reset,
      h("span", { class: "w-hint" }, "Стан файлів запам'ятовується в браузері.")));

    function promptText() { return "student@drone:" + shortCwd(S) + "$"; }
    function line(content, cls) {
      var el = h("div", { class: cls || null });
      if (typeof content === "string") el.textContent = content || " ";
      else content.parts.forEach(function (p) {
        if (typeof p === "string") el.appendChild(document.createTextNode(p));
        else el.appendChild(h("span", { class: p.dir ? "ts-d" : null }, p.name));
      });
      outBox.appendChild(el);
    }
    function welcome() {
      line("Тренажер bash. Введи help, щоб побачити команди.");
    }
    function save() {
      prompt.textContent = promptText();
      store.set(S);
      paintTasks();
      term.scrollTop = term.scrollHeight;
    }
    var openHints = {};
    function hint(i, text) {
      var d = h("details", { open: !!openHints[i] }, h("summary", { class: "w-hint" }, "підказка"), h("small", null, text));
      d.addEventListener("toggle", function () { openHints[i] = d.open; });
      return d;
    }
    function paintTasks() {
      var done = 0;
      taskList.textContent = "";
      TASKS.forEach(function (t, i) {
        var ok = t[2](S);
        if (ok) done++;
        taskList.appendChild(h("li", { class: ok ? "ok" : null, "data-task": String(i + 1) },
          h("span", { class: "ts-mark", "aria-hidden": "true" }, ok ? "✓" : "○"),
          h("span", null, (i + 1) + ". " + t[0] + (ok ? " — готово" : ""),
            hint(i, t[1]))));
      });
      taskHead.textContent = "Завдання (як у практиці уроку 2): виконано " + done + " з " + TASKS.length +
        (done === TASKS.length ? " — чудово!" : "");
      taskHead.className = done === TASKS.length ? "w-ok" : "";
    }

    inp.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        var cmd = inp.value;
        inp.value = "";
        line({ parts: [{ name: promptText(), dir: true }, " " + cmd] });
        if (cmd.trim()) { S.hist.push(cmd); if (S.hist.length > 200) S.hist.shift(); }
        hpos = S.hist.length;
        var r = run(S, cmd);
        if (r) {
          if (r.clear) outBox.textContent = "";
          r.out.forEach(function (l) { line(l); });
          r.err.forEach(function (l) { line(l, "ts-e"); });
          S.code = r.code;
        }
        if (!get(S, S.cwd)) { while (!get(S, S.cwd)) S.cwd = S.cwd.replace(/\/[^\/]*$/, "") || "/"; }
        save();
        e.preventDefault();
      } else if (e.key === "ArrowUp") {
        if (hpos > 0) { hpos--; inp.value = S.hist[hpos]; }
        e.preventDefault();
      } else if (e.key === "ArrowDown") {
        if (hpos < S.hist.length) { hpos++; inp.value = hpos < S.hist.length ? S.hist[hpos] : ""; }
        e.preventDefault();
      } else if (e.key === "Tab") {
        var c = complete(S, inp.value);
        if (c) {
          e.preventDefault();
          inp.value = c.line;
          if (c.options) { line({ parts: [{ name: promptText(), dir: true }, " " + inp.value] }); line(c.options.join("  ")); term.scrollTop = term.scrollHeight; }
        } else if (inp.value.trim()) e.preventDefault();
      } else if (e.key === "l" && e.ctrlKey) {
        outBox.textContent = ""; e.preventDefault();
      }
    });

    welcome();
    save();
  });
})();
