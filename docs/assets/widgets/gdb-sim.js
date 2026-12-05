/* Урок 11. Симулятор сеансу gdb на програмі code/lesson11/example.c (функція average_cells_buggy з багом i <= 4).
   Це не інтерпретатор C: хід програми заздалегідь прорахований і звірений зі справжнім gdb 15 (x86-64 Linux, gcc -g -O0). */
(function () {
  "use strict";
  var h = EDC.h;

  var CSS =
    ".wid-gdb-sim .gs-grid{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:12px}" +
    "@media (max-width:820px){.wid-gdb-sim .gs-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-gdb-sim .w-code{position:relative;max-height:300px;overflow:auto;font-size:13px;line-height:1.5;padding:6px 0}" +
    ".wid-gdb-sim .w-code .ln{padding:0 10px 0 4px}" +
    ".wid-gdb-sim .gs-no{display:inline-block;width:2.2em;text-align:right;color:var(--muted);margin-right:4px}" +
    ".wid-gdb-sim .gs-bp{display:inline-block;width:1em;color:var(--bad)}" +
    ".wid-gdb-sim .w-term{min-height:220px;max-height:300px;font-size:13px;margin:0;tab-size:4}" +
    "@media (max-width:820px){.wid-gdb-sim .w-code{max-height:210px}}" +
    ".wid-gdb-sim .gs-in{display:flex;gap:6px;align-items:center;background:var(--term-bg);color:var(--term-text);border-radius:10px;padding:6px 10px;margin-top:6px;font:14px var(--mono)}" +
    ".wid-gdb-sim .gs-in input{flex:1;min-width:0;background:transparent;border:0;color:var(--term-text);font:14px var(--mono);padding:4px 0;outline:none}" +
    ".wid-gdb-sim .gs-in:focus-within{outline:2px solid var(--accent);outline-offset:2px}" +
    ".wid-gdb-sim .gs-chips{display:flex;flex-wrap:wrap;gap:5px;margin:8px 0}" +
    ".wid-gdb-sim .gs-chips .btn{font:12px var(--mono);padding:4px 8px}" +
    ".wid-gdb-sim .gs-vars{font:13px/1.5 var(--mono);background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-top:8px;overflow-x:auto}" +
    ".wid-gdb-sim .gs-vars .gs-h{font:600 12px var(--font);color:var(--muted);text-transform:uppercase;letter-spacing:.4px;margin-top:4px}" +
    ".wid-gdb-sim .gs-vars .gs-ch{background:var(--warn-soft)}" +
    ".wid-gdb-sim .gs-found{margin-top:12px;padding:10px 12px;border:1px dashed var(--accent);border-radius:10px}" +
    ".wid-gdb-sim .gs-found select{font-size:14px;flex:1 1 240px;min-width:0;max-width:100%}" +
    ".wid-gdb-sim .gs-res{margin-top:8px;font-size:14px}";

  var SRC = ["/* Урок 11. Обробка помилок: коди повернення, errno, assert; навмисний баг для gdb і ASan.", "   Збірка: gcc -std=c11 -Wall -Wextra -g example.c -o example && ./example", "   З багом: ./example --bug */", "#include <assert.h>", "#include <errno.h>", "#include <limits.h>", "#include <stdio.h>", "#include <stdlib.h>", "#include <string.h>", "", "/* Коди помилок модуля: 0 = успіх, решта - конкретна причина */", "typedef enum {", "    ERR_OK = 0,", "    ERR_EMPTY,        /* порожній рядок */", "    ERR_NOT_NUMBER,   /* не число або сміття після числа */", "    ERR_RANGE         /* число поза допустимими межами */", "} ErrorCode;", "", "static const char *error_text(ErrorCode code)", "{", "    switch (code) {", "    case ERR_OK:", "        return \"OK\";", "    case ERR_EMPTY:", "        return \"порожній рядок\";", "    case ERR_NOT_NUMBER:", "        return \"не число\";", "    case ERR_RANGE:", "        return \"поза межами\";", "    }", "    return \"невідома помилка\";", "}", "", "/* Розібрати висоту 0..10000 м. Результат - через вказівник, статус - через return. */", "static ErrorCode parse_altitude(const char *text, int *out)", "{", "    if (text[0] == '\\0') {", "        return ERR_EMPTY;", "    }", "    char *end = NULL;", "    errno = 0;                         /* strtol повідомляє про переповнення через errno */", "    long value = strtol(text, &end, 10);", "    if (end == text || *end != '\\0') {", "        return ERR_NOT_NUMBER;", "    }", "    if (errno == ERANGE || value < 0 || value > 10000) {", "        return ERR_RANGE;", "    }", "    *out = (int)value;", "    return ERR_OK;", "}", "", "/* assert - для умов, які при правильному коді неможливі */", "static int percent_from_mah(int remaining, int capacity)", "{", "    assert(capacity > 0 && \"ємність має бути додатною\");", "    return remaining * 100 / capacity;", "}", "", "/* Функція з НАВМИСНИМ багом: виходить за межі масиву */", "static double average_cells_buggy(void)", "{", "    double cells[4] = {4.10, 4.05, 3.98, 4.02};", "    double sum = 0.0;", "    for (int i = 0; i <= 4; i++) {   /* БАГ: має бути i < 4 */", "        sum += cells[i];", "    }", "    return sum / 4;", "}", "", "int main(int argc, char *argv[])", "{", "    if (argc > 1 && strcmp(argv[1], \"--bug\") == 0) {", "        printf(\"Середня напруга: %.4f\\n\", average_cells_buggy());", "        return 0;", "    }", "", "    printf(\"=== Коди повернення ===\\n\");", "    const char *inputs[] = {\"120\", \"12a\", \"\", \"99999\", \"99999999999999999999\"};", "    for (int i = 0; i < 5; i++) {", "        int alt = 0;", "        ErrorCode err = parse_altitude(inputs[i], &alt);", "        if (err == ERR_OK) {", "            printf(\"\\\"%s\\\" -> %d м\\n\", inputs[i], alt);", "        } else {", "            printf(\"\\\"%s\\\" -> помилка %d: %s\\n\", inputs[i], (int)err, error_text(err));", "        }", "    }", "", "    printf(\"=== errno і perror ===\\n\");", "    errno = 0;", "    long big = strtol(\"99999999999999999999\", NULL, 10);", "    printf(\"strtol: %ld, errno=%d (%s)\\n\", big, errno, strerror(errno));", "    FILE *f = fopen(\"no_such_log.csv\", \"r\");", "    if (f == NULL) {", "        fflush(stdout);                /* щоб рядки stdout і stderr не переплутались */", "        perror(\"no_such_log.csv\");     /* друкує в stderr текст помилки з errno */", "    } else {", "        fclose(f);", "    }", "", "    printf(\"=== assert ===\\n\");", "    printf(\"1100 з 2200 мА·год = %d%%\\n\", percent_from_mah(1100, 2200));", "    printf(\"Готово\\n\");", "    return 0;", "}"];
  var PROG = "/home/student/lesson11/example";
  var MAINHDR = "main (argc=2, argv=0x7fffffff9da8) at example.c:";
  var AVGHDR = "average_cells_buggy () at example.c:";
  var CELLS = [4.10, 4.05, 3.98, 4.02];
  var CELLS_G = "{5.9287877500949585e-323, 1.3107054079936863e-315, 1.0118464426828729e-320, 1.3107054079936863e-315}";
  var SUM_G = "3.1620201333839779e-322";
  var OUT_BUG = "Середня напруга: 4.0375";
  var OUT_NORMAL = ["=== Коди повернення ===", "\"120\" -> 120 м", "\"12a\" -> помилка 2: не число", "\"\" -> помилка 1: порожній рядок",
    "\"99999\" -> помилка 3: поза межами", "\"99999999999999999999\" -> помилка 3: поза межами", "=== errno і perror ===",
    "strtol: 9223372036854775807, errno=34 (Numerical result out of range)", "no_such_log.csv: No such file or directory",
    "=== assert ===", "1100 з 2200 мА·год = 50%", "Готово"].join("\n");
  // адреси точок зупину (gcc -O0, як у справжньому gdb): рядок -> [адреса, фактичний рядок]
  var LINES = { 61: [0x142d, 62], 62: [0x142d, 62], 63: [0x143c, 63], 64: [0x1470, 64], 65: [0x1479, 65], 66: [0x1482, 66],
    67: [0x14a5, 68], 68: [0x14a5, 68], 69: [0x14b6, 69], 70: [0x14e0, 72], 71: [0x14e0, 72], 72: [0x14e0, 72],
    73: [0x14ef, 73], 74: [0x1516, 74], 75: [0x1539, 75] };
  var FUNCS = { average_cells_buggy: 62, main: 72 };

  // ---- Траса виконання з --bug ----
  function sumsUpTo(k) { var s = 0; for (var j = 0; j < k; j++) s += (j < 4 ? CELLS[j] : 0); return s; }
  function buildTrace(bug) {
    var T = [];
    T.push({ fn: "main", line: 72 });
    T.push({ fn: "main", line: 73 });
    if (!bug) { T.push({ fn: "main", line: 0, end: true, out: OUT_NORMAL }); return T; }
    T.push({ fn: "main", line: 74 });
    T.push({ fn: "avg", line: 62, cells: false, sum: SUM_G });
    T.push({ fn: "avg", line: 63, cells: false, sum: SUM_G });
    T.push({ fn: "avg", line: 64, cells: true, sum: SUM_G });
    T.push({ fn: "avg", line: 65, cells: true, sum: 0, i: -1, init: true });
    for (var k = 0; k <= 4; k++) {
      T.push({ fn: "avg", line: 66, cells: true, sum: sumsUpTo(k), i: k });
      T.push({ fn: "avg", line: 65, cells: true, sum: sumsUpTo(k + 1), i: k });
    }
    T.push({ fn: "avg", line: 68, cells: true, sum: sumsUpTo(5) });
    T.push({ fn: "avg", line: 69, cells: true, sum: sumsUpTo(5) });
    T.push({ fn: "main", line: 74, mid: true });
    T.push({ fn: "main", line: 75, out: OUT_BUG });
    T.push({ fn: "main", line: 106 });
    T.push({ fn: "main", line: 0, end: true });
    return T;
  }

  function fmtD(x) {
    if (typeof x === "string") return x;
    if (x === 0) return "0";
    var s = x.toPrecision(17), m = s, e = "";
    var p = s.indexOf("e");
    if (p >= 0) { m = s.slice(0, p); e = s.slice(p); }
    if (m.indexOf(".") >= 0) m = m.replace(/0+$/, "").replace(/\.$/, "");
    return m + e;
  }

  EDC.register("gdb-sim", "сеанс gdb: знайди вихід за межі масиву", function (body) {
    var wrap = h("div", { class: "wid-gdb-sim" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));

    wrap.appendChild(h("p", { class: "w-hint" },
      "Програму вже зібрано з -g -O0 і запущено в gdb. Вводь команди (або тисни підказки нижче), як у таблиці уроку: " +
      "break average_cells_buggy → run --bug → next … print i, print cells, watch sum, continue, bt, info locals. " +
      "Порожній Enter повторює попередню команду, як у справжньому gdb. Мета — знайти, де програма виходить за межі масиву."));

    var codeBox = h("div", { class: "w-code", "aria-label": "example.c" });
    var term = h("div", { class: "w-term", role: "log", "aria-live": "polite", "aria-label": "Вивід gdb" });
    var input = h("input", { type: "text", id: "gs-cmd", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": "Команда gdb" });
    var vars = h("div", { class: "gs-vars", "aria-live": "polite" });
    var chips = h("div", { class: "gs-chips" });
    var left = h("div", null, h("div", { class: "w-hint" }, "example.c (● — точка зупину, підсвітка — наступний рядок):"), codeBox, vars);
    var right = h("div", null, term,
      h("div", { class: "gs-in" }, h("label", { for: "gs-cmd" }, "(gdb)"), input), chips);
    wrap.appendChild(h("div", { class: "gs-grid" }, left, right));

    ["break average_cells_buggy", "run --bug", "next", "step", "print i", "print cells", "print sum", "print cells[i]",
      "display i", "watch sum", "continue", "info locals", "bt", "list", "finish"].forEach(function (c) {
      chips.appendChild(h("button", { type: "button", class: "btn", "data-cmd": c, onclick: function () { exec(c); input.focus(); } }, c));
    });

    var S;   // стан сеансу
    function fresh() {
      S = { trace: null, cur: -1, running: false, bps: [], nextNo: 1, hist: 0, displays: [], dispNo: 1,
        watch: null, listNext: null, last: "", sawI4: false, quit: false, pid: 4242, prevVals: {} };
    }
    fresh();

    var lines = [];
    function out(s) { lines.push(s); }
    function flush() {
      term.textContent = lines.join("\n");
      term.scrollTop = term.scrollHeight;
    }
    out("$ gcc -std=c11 -Wall -Wextra -g -O0 example.c -o example");
    out("$ gdb -q ./example");
    out("Reading symbols from ./example...");

    function st() { return S.running ? S.trace[S.cur] : null; }
    function addr(off) { return "0x" + (S.running ? (0x555555554000 + off) : off).toString(16); }
    function srcLine(n) { return n + "\t" + (SRC[n - 1] || ""); }
    function hdr(s) { return s.mid ? "0x000055555555551b in " + MAINHDR + "74" : (s.fn === "avg" ? AVGHDR : MAINHDR) + s.line; }

    // ---- обчислення виразів (маленька підмножина C, якої досить для уроку) ----
    function val(name) {
      var s = st();
      if (!s || s.end) throw new Error("No symbol \"" + name + "\" in current context.");
      if (s.fn === "avg") {
        if (name === "sum") return { d: s.sum };
        if (name === "cells") return { arr: true };
        if (name === "i" && s.i !== undefined) return { d: s.i, int: true };
      } else {
        if (name === "argc") return { d: 2, int: true };
        if (name === "argv") return { argv: true };
      }
      throw new Error("No symbol \"" + name + "\" in current context.");
    }
    function cellAt(k) {
      var s = st();
      if (!s.cells) return { d: [5.9287877500949585e-323, 1.3107054079936863e-315, 1.0118464426828729e-320, 1.3107054079936863e-315][k] || "6.9533558078350043e-310" };
      if (k >= 0 && k < 4) return { d: CELLS[k] };
      if (k === 4) { S.sawI4 = true; return { d: 0 }; }
      return { d: k === 5 ? "6.9533558071437053e-310" : "2.0750757500020215e-317" };
    }
    function num(v) {
      if (v.arr || v.argv || v.str) throw new Error("Argument to arithmetic operation not a number or boolean.");
      return typeof v.d === "string" ? parseFloat(v.d) : v.d;
    }
    function evaluate(src) {
      var toks = src.match(/\s*(\d+\.\d*|\d+|[A-Za-z_]\w*|<=|>=|==|!=|[-+*/%()<>\[\]])/g);
      if (!toks || toks.join("").replace(/\s/g, "") !== src.replace(/\s/g, "")) throw new Error("A syntax error in expression, near `" + src + "'.");
      toks = toks.map(function (t) { return t.trim(); });
      var p = 0;
      function peek() { return toks[p]; }
      function eat(t) { if (toks[p] !== t) throw new Error("A syntax error in expression, near `" + toks.slice(p).join(" ") + "'."); p++; }
      function primary() {
        var t = toks[p++];
        if (t === undefined) throw new Error("A syntax error in expression, near `'.");
        if (/^\d/.test(t)) return { d: parseFloat(t), int: t.indexOf(".") < 0 };
        if (t === "(") { var v = cmp(); eat(")"); return v; }
        if (t === "sizeof") {
          var save = p, inner;
          if (peek() === "(") { p++; inner = cmp(); eat(")"); } else inner = unary();
          void save;
          var sz = inner.arr ? 32 : inner.argv ? 8 : inner.int ? 4 : 8;
          return { d: sz, int: true };
        }
        if (/^[A-Za-z_]/.test(t)) {
          var b = val(t);
          if (peek() === "[") {
            p++; var ix = cmp(); eat("]");
            var k = Math.trunc(num(ix));
            if (b.arr) return cellAt(k);
            if (b.argv) return k === 0 ? { str: "0x7fffffffa6bc \"" + PROG + "\"" } : k === 1 ? { str: "0x7fffffffa6db \"--bug\"" } : { str: "0x0" };
            throw new Error("cannot subscript something of type `" + (b.int ? "int" : "double") + "'");
          }
          return b;
        }
        throw new Error("A syntax error in expression, near `" + toks.slice(p - 1).join(" ") + "'.");
      }
      function unary() { if (peek() === "-") { p++; var v = unary(); return { d: -num(v), int: v.int }; } return primary(); }
      function mul() {
        var a = unary();
        while (peek() === "*" || peek() === "/" || peek() === "%") {
          var op = toks[p++], b = unary(), x = num(a), y = num(b), isInt = a.int && b.int;
          if (op !== "*" && isInt && y === 0) throw new Error("Division by zero");
          a = { d: op === "*" ? x * y : op === "/" ? (isInt ? Math.trunc(x / y) : x / y) : x % y, int: isInt };
        }
        return a;
      }
      function add() {
        var a = mul();
        while (peek() === "+" || peek() === "-") { var op = toks[p++], b = mul(); a = { d: op === "+" ? num(a) + num(b) : num(a) - num(b), int: a.int && b.int }; }
        return a;
      }
      function cmp() {
        var a = add(), op = peek();
        if (["<", "<=", ">", ">=", "==", "!="].indexOf(op) >= 0) {
          p++; var x = num(a), y = num(add());
          var r = op === "<" ? x < y : op === "<=" ? x <= y : op === ">" ? x > y : op === ">=" ? x >= y : op === "==" ? x === y : x !== y;
          return { d: r ? 1 : 0, int: true };
        }
        return a;
      }
      var r = cmp();
      if (p < toks.length) throw new Error("A syntax error in expression, near `" + toks.slice(p).join(" ") + "'.");
      return r;
    }
    function show(v) {
      if (v.arr) { var s = st(); return s.cells ? "{" + CELLS.map(fmtD).join(", ") + "}" : CELLS_G; }
      if (v.argv) return "(char **) 0x7fffffff9da8";
      if (v.str) return v.str;
      return v.int ? String(v.d) : fmtD(v.d);
    }

    // ---- вивід після зупинки ----
    function showDisplays() {
      S.displays.forEach(function (d) {
        try { out(d.no + ": " + d.expr + " = " + show(evaluate(d.expr))); } catch (e) { /* поза областю видимості — не показуємо */ }
      });
    }
    function stopAt(idx, reason, fnBefore) {
      S.cur = idx;
      var s = st();
      if (s.end) return exited();
      if (s.fn === "avg" && s.line === 66 && s.i === 4) S.sawI4 = true;
      if (reason && reason.bp) out("\nBreakpoint " + reason.bp.no + ", " + hdr(s));
      else if (reason === "hdr" || s.fn !== fnBefore || s.mid) out(hdr(s));
      out(srcLine(s.line));
      showDisplays();
      S.listNext = null;
    }
    function exited() {
      out("[Inferior 1 (process " + S.pid + ") exited normally]");
      S.running = false; S.cur = -1; S.watch = null;
    }
    function bpAt(s) {
      if (s.mid || s.end) return null;
      for (var i = 0; i < S.bps.length; i++) {
        var b = S.bps[i];
        if (b.line === s.line && (s.line !== 65 || s.init)) return b;
      }
      return null;
    }
    function depth(s) { return s.fn === "avg" ? 1 : 0; }

    // mode: next | step | cont | finish
    function go(mode) {
      var start = S.cur, s0 = st(), fnBefore = s0.fn;
      for (var j = start + 1; j < S.trace.length; j++) {
        var prev = S.trace[j - 1], s = S.trace[j];
        if (s.out) out(s.out);
        if (s.end) { S.cur = j; return exited(); }
        if (S.watch && prev.fn === "avg") {
          if (s.fn !== "avg") {
            out("\nWatchpoint " + S.watch.no + " deleted because the program has left the block in\nwhich its expression is valid.");
            S.watch = null;
            return stopAt(j, "hdr", fnBefore);
          }
          if (fmtD(prev.sum) !== fmtD(s.sum)) {
            out("\nHardware watchpoint " + S.watch.no + ": sum\n\nOld value = " + fmtD(prev.sum) + "\nNew value = " + fmtD(s.sum));
            return stopAt(j, "hdr", fnBefore);
          }
        }
        var b = bpAt(s);
        if (b) return stopAt(j, { bp: b }, fnBefore);
        if (s.mid) { if (mode === "finish") return stopAt(j, "hdr", fnBefore); continue; }
        if (mode === "step") return stopAt(j, null, fnBefore);
        if (mode === "next" && depth(s) <= depth(s0)) return stopAt(j, null, fnBefore);
      }
    }

    function needRun() { out("The program is not being run."); }

    function cmdBreak(arg) {
      if (!arg) { out("No default breakpoint address now."); return; }
      var m = arg.match(/^(?:example\.c:)?(\d+)$/), line, a;
      if (m) {
        var n = +m[1];
        if (!LINES[n]) {
          out(n > 0 && n <= SRC.length ? "(у симуляторі точки зупину можна ставити в рядках 61–75 — у average_cells_buggy і на початку main)" :
            "No line " + n + " in the current file.\nMake breakpoint pending on future shared library load? (y or [n]) [answered N; input not from terminal]");
          return;
        }
        a = LINES[n][0]; line = LINES[n][1];
      } else if (FUNCS[arg]) { line = FUNCS[arg]; a = LINES[line][0]; }
      else if (/^(parse_altitude|percent_from_mah|error_text)$/.test(arg)) {
        out("(у симуляторі ця функція не потрібна: з --bug програма її не викликає; став break average_cells_buggy)"); return;
      } else { out("Function \"" + arg + "\" not defined.\nMake breakpoint pending on future shared library load? (y or [n]) [answered N; input not from terminal]"); return; }
      var b = { no: S.nextNo++, line: line, addr: a };
      S.bps.push(b);
      out("Breakpoint " + b.no + " at " + addr(a) + ": file example.c, line " + line + ".");
    }

    function cmdRun(args) {
      if (S.running) out("The program being debugged has been started already.\nStart it from the beginning? (y or n) y");
      var bug = /(^|\s)--bug(\s|$)/.test(args);
      S.trace = buildTrace(bug); S.running = true; S.cur = 0; S.pid += 17; S.watch = null;
      out("Starting program: " + PROG + (args ? " " + args : ""));
      out("[Thread debugging using libthread_db enabled]");
      var b = bpAt(S.trace[0]);
      if (b) return stopAt(0, { bp: b }, "");
      S.cur = 0;
      go("cont");
      if (!bug && !S.running) out("(Підказка: функцію з багом програма викликає лише з аргументом --bug — спробуй run --bug)");
      else if (bug && !S.running && !S.bps.length) out("(Програма відпрацювала до кінця. Спершу постав точку зупину: break average_cells_buggy)");
    }

    function cmdList(arg) {
      var start;
      if (arg) {
        if (/^\d+$/.test(arg)) start = Math.max(1, +arg - 5);
        else if (FUNCS[arg]) start = FUNCS[arg] - 5;
        else { out("Function \"" + arg + "\" not defined."); return; }
      } else if (S.listNext) start = S.listNext;
      else start = Math.max(1, (st() && !st().end ? st().line : 71) - 5);
      if (start > SRC.length) { out("Line number " + start + " out of range; \"example.c\" has " + SRC.length + " lines."); return; }
      for (var n = start; n < start + 10 && n <= SRC.length; n++) out(srcLine(n));
      S.listNext = start + 10;
    }

    function infoLocals() {
      var s = st();
      if (!s) { out("No frame selected."); return; }
      if (s.fn === "avg") {
        if (s.i !== undefined) out("i = " + s.i);
        out("cells = " + show({ arr: true }));
        out("sum = " + fmtD(s.sum));
      } else out("inputs = {0x0, 0x0, 0x0, 0x0, 0x0}\nbig = 0\nf = 0x0");
    }

    function exec(raw) {
      if (S.quit) { out("(сеанс завершено — натисни «Почати заново»)"); flush(); return; }
      var cmd = raw.trim();
      if (!cmd) cmd = S.last;
      out("(gdb) " + raw.trim());
      if (!cmd) { flush(); render(); return; }
      S.last = cmd;
      var sp = cmd.indexOf(" "), c = sp < 0 ? cmd : cmd.slice(0, sp), arg = sp < 0 ? "" : cmd.slice(sp + 1).trim();
      try {
        switch (c) {
          case "b": case "br": case "break": cmdBreak(arg); break;
          case "r": case "run": cmdRun(arg); break;
          case "n": case "next": if (!S.running) needRun(); else go("next"); break;
          case "s": case "step": if (!S.running) needRun(); else {
            var s0 = st(); go("step");
            if (s0.line === 73 && S.running) out("(strcmp — бібліотечна функція без -g, тому step її пропускає)");
          } break;
          case "c": case "cont": case "continue": if (!S.running) needRun(); else { out("Continuing."); go("cont"); } break;
          case "fin": case "finish":
            if (!S.running) needRun();
            else if (st().fn !== "avg" || st().mid) out("\"finish\" not meaningful in the outermost frame.");
            else {
              out("Run till exit from #0  " + hdr(st())); go("finish");
              if (S.running && st().mid) out("Value returned is $" + (++S.hist) + " = 4.0374999999999996");
            }
            break;
          case "p": case "print": case "inspect":
            if (!arg) { out("(вкажи, що надрукувати: print sum)"); break; }
            var v = show(evaluate(arg)); out("$" + (++S.hist) + " = " + v); break;
          case "display":
            if (!arg) { showDisplays(); break; }
            if (S.running) { var dv = show(evaluate(arg)); var d = { no: S.dispNo++, expr: arg }; S.displays.push(d); out(d.no + ": " + arg + " = " + dv); }
            else S.displays.push({ no: S.dispNo++, expr: arg });
            break;
          case "undisplay": S.displays = []; break;
          case "watch":
            if (!S.running) { out(arg === "sum" || arg === "i" ? "No symbol \"" + arg + "\" in current context." : "Argument required (expression to compute)."); break; }
            if (arg === "sum") {
              if (st().fn !== "avg") { out("No symbol \"sum\" in current context."); break; }
              S.watch = { no: S.nextNo++ }; out("Hardware watchpoint " + S.watch.no + ": sum");
            } else if (arg === "i") out("(у симуляторі watch підтримує лише sum — для i постав break 66 і дивись print i)");
            else { evaluate(arg); out("(у симуляторі watch підтримує лише sum)"); }
            break;
          case "bt": case "backtrace": case "where":
            if (!S.running) { out("No stack."); break; }
            if (st().fn === "avg") out("#0  " + AVGHDR + st().line + "\n#1  0x000055555555551b in " + MAINHDR + "74");
            else out("#0  " + (st().mid ? "0x000055555555551b in " + MAINHDR + "74" : MAINHDR + st().line));
            break;
          case "info": case "i":
            if (/^lo/.test(arg)) infoLocals();
            else if (/^(b|br|break|breakpoints|watch)/.test(arg)) {
              if (!S.bps.length && !S.watch) out("No breakpoints or watchpoints.");
              else {
                out("Num     Type           Disp Enb Address            What");
                S.bps.forEach(function (b) { out((b.no + "       ").slice(0, 8) + "breakpoint     keep y   " + ("0x" + (S.running ? (0x555555554000 + b.addr).toString(16).padStart(16, "0") : b.addr.toString(16).padStart(16, "0"))) + " in " + (b.line >= 72 ? "main" : "average_cells_buggy") + " at example.c:" + b.line); });
                if (S.watch) out((S.watch.no + "       ").slice(0, 8) + "hw watchpoint  keep y                      sum");
              }
            } else out("(у симуляторі: info locals, info breakpoints)");
            break;
          case "d": case "delete": S.bps = []; S.watch = null; break;
          case "l": case "list": cmdList(arg); break;
          case "q": case "quit":
            if (S.running) out("A debugging session is active.\n\n\tInferior 1 [process " + S.pid + "] will be killed.\n\nQuit anyway? (y or n) y");
            S.quit = true; S.running = false; out("$ "); break;
          case "help": case "h":
            out("Команди симулятора: break run next step continue finish print display watch bt info locals info breakpoints list delete quit"); break;
          case "gcc": case "./example": out("(ти вже в gdb; команди gdb — break, run, next...)"); break;
          default: out("Undefined command: \"" + c + "\".  Try \"help\".");
        }
      } catch (e) { out(e.message); }
      flush();
      render();
    }

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); var v = input.value; input.value = ""; exec(v); }
    });

    // ---- кнопка "я знайшов баг" ----
    var sel = h("select", { id: "gs-ans", "aria-label": "Де баг" },
      h("option", { value: "" }, "— обери відповідь —"),
      h("option", { value: "63" }, "рядок 63: масив cells замалий, треба 5 елементів"),
      h("option", { value: "65" }, "рядок 65: умова i <= 4 дає 5 ітерацій, cells[4] — за межами масиву"),
      h("option", { value: "68" }, "рядок 68: ділити треба не на 4, а на 5"));
    var res = h("div", { class: "gs-res", "aria-live": "polite" });
    wrap.appendChild(h("div", { class: "gs-found" },
      h("div", { class: "w-row" }, h("label", { for: "gs-ans" }, "Я знайшов баг:"), sel,
        h("button", { type: "button", class: "btn primary", "data-act": "found", onclick: check }, "Перевірити"),
        h("button", { type: "button", class: "btn", "data-act": "restart", onclick: function () {
          fresh(); lines = ["$ gdb -q ./example", "Reading symbols from ./example..."]; flush(); render(); res.textContent = ""; } }, "Почати заново")),
      res));

    function check() {
      res.innerHTML = "";
      if (!sel.value) { res.appendChild(h("span", { class: "w-bad" }, "Спершу обери варіант.")); return; }
      if (sel.value !== "65") {
        res.appendChild(h("span", { class: "w-bad" }, "Ні. "));
        res.appendChild(document.createTextNode(sel.value === "63" ?
          "Батарея 4S — це 4 банки, масив правильний. Подивись, до якого i доходить цикл (break 66, потім continue і print i)." :
          "Ділення на 4 правильне — банок чотири. Подивись, скільки разів виконується sum += cells[i]."));
        return;
      }
      res.appendChild(h("span", { class: "w-ok" }, "Так! "));
      res.appendChild(document.createTextNode(
        "Масив double cells[4] має індекси 0…3, а цикл for (int i = 0; i <= 4; i++) робить 5 ітерацій, і на останній читає cells[4] — " +
        "чужу пам'ять за масивом (print sizeof(cells) = 32 байти = 4 × 8). У нас там випадково лежав 0, тому середнє вийшло правдоподібне 4.0375, " +
        "і баг не видно. Виправлення: i < 4 (а ще краще i < sizeof(cells) / sizeof(cells[0])). " +
        "Такий баг автоматично ловить збірка з -fsanitize=address,undefined: stack-buffer-overflow у рядку 66." +
        (S.sawI4 ? " І ти побачив це сам — i = 4 у рядку 66. Саме так і шукають баги в gdb." : "")));
    }

    // ---- малювання коду і змінних ----
    var lnEls = [];
    SRC.forEach(function (t, k) {
      var el = h("span", { class: "ln", "data-line": k + 1 }, h("span", { class: "gs-bp" }, ""), h("span", { class: "gs-no" }, String(k + 1)), t);
      lnEls.push(el); codeBox.appendChild(el);
    });

    function render() {
      var s = st(), cur = s && !s.end ? s.line : 0;
      lnEls.forEach(function (el, k) {
        var n = k + 1, hasBp = S.bps.some(function (b) { return b.line === n; });
        el.className = "ln" + (n === cur ? " cur" : hasBp ? " hit" : "");
        el.firstChild.textContent = hasBp ? "●" : "";
      });
      var target = cur || (S.bps.length ? S.bps[S.bps.length - 1].line : 62);
      var tl = lnEls[target - 1];
      if (tl) codeBox.scrollTop = Math.max(0, tl.offsetTop - codeBox.clientHeight / 2);

      vars.innerHTML = "";
      vars.appendChild(h("div", { class: "gs-h" }, "Стан"));
      vars.appendChild(h("div", { "data-out": "state" }, !S.running ? (S.quit ? "gdb закрито" : "програма не запущена") :
        (s.fn === "avg" ? "average_cells_buggy(), рядок " + s.line : "main(), рядок " + s.line)));
      if (S.running) {
        vars.appendChild(h("div", { class: "gs-h" }, "Локальні змінні"));
        if (S.renderCur !== S.cur) { S.prevVals = S.lastVals || {}; S.renderCur = S.cur; }
        var now = {};
        if (s.fn === "avg") {
          if (s.i !== undefined) now.i = String(s.i);
          now.cells = show({ arr: true });
          now.sum = fmtD(s.sum);
        } else { now.argc = "2"; now["argv[1]"] = "\"--bug\""; }
        Object.keys(now).forEach(function (k) {
          vars.appendChild(h("div", { class: S.prevVals[k] !== undefined && S.prevVals[k] !== now[k] ? "gs-ch" : "", "data-var": k }, k + " = " + now[k]));
        });
        S.lastVals = now;
      }
      if (S.bps.length || S.watch || S.displays.length) {
        vars.appendChild(h("div", { class: "gs-h" }, "Точки зупину"));
        S.bps.forEach(function (b) { vars.appendChild(h("div", null, "#" + b.no + " рядок " + b.line)); });
        if (S.watch) vars.appendChild(h("div", null, "#" + S.watch.no + " watch sum"));
        S.displays.forEach(function (d) { vars.appendChild(h("div", null, "display " + d.expr)); });
      }
    }
    flush();
    render();
  });
})();
