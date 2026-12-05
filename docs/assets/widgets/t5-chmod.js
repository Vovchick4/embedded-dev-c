/* Тема 5, урок 1: права rwx ↔ вісімкове число ↔ рядок ls -l, команди chmod;
 * міні-конвеєр grep | awk | sort | uniq -c над code/lesson01/telemetry.log (вбудований, 67 рядків).
 * Результати конвеєрів звірено з bash (LC_ALL=C: sort порівнює байти). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-chmod";
  var LOG = "2026-11-30 10:00:00 INFO  BOOT  firmware v1.4.2 started\n2026-11-30 10:00:01 INFO  GPS   fix=3D sats=9\n2026-11-30 10:00:02 INFO  MODE  GUIDED\n2026-11-30 10:00:03 INFO  ARM   armed\n2026-11-30 10:00:04 INFO  TELEM alt=2.0 batt=12.59 sats=12\n2026-11-30 10:00:05 INFO  TELEM alt=4.0 batt=12.57 sats=11\n2026-11-30 10:00:06 INFO  TELEM alt=6.0 batt=12.56 sats=10\n2026-11-30 10:00:07 INFO  TELEM alt=8.0 batt=12.55 sats=10\n2026-11-30 10:00:08 INFO  TELEM alt=10.0 batt=12.54 sats=10\n2026-11-30 10:00:09 INFO  TELEM alt=12.0 batt=12.52 sats=11\n2026-11-30 10:00:10 INFO  TELEM alt=14.0 batt=12.51 sats=11\n2026-11-30 10:00:11 INFO  TELEM alt=16.0 batt=12.50 sats=10\n2026-11-30 10:00:12 INFO  TELEM alt=18.0 batt=12.48 sats=10\n2026-11-30 10:00:13 INFO  TELEM alt=20.0 batt=12.47 sats=12\n2026-11-30 10:00:14 INFO  TELEM alt=22.0 batt=12.46 sats=10\n2026-11-30 10:00:15 INFO  TELEM alt=22.0 batt=12.44 sats=10\n2026-11-30 10:00:16 INFO  TELEM alt=22.0 batt=12.43 sats=11\n2026-11-30 10:00:17 INFO  TELEM alt=22.0 batt=12.41 sats=11\n2026-11-30 10:00:18 INFO  TELEM alt=22.0 batt=12.40 sats=12\n2026-11-30 10:00:19 INFO  TELEM alt=22.0 batt=12.38 sats=12\n2026-11-30 10:00:20 INFO  TELEM alt=22.0 batt=12.37 sats=10\n2026-11-30 10:00:21 INFO  TELEM alt=22.0 batt=12.36 sats=5\n2026-11-30 10:00:21 WARN  GPS   low sats=5\n2026-11-30 10:00:22 INFO  TELEM alt=22.0 batt=12.34 sats=5\n2026-11-30 10:00:22 WARN  GPS   low sats=5\n2026-11-30 10:00:23 INFO  TELEM alt=22.0 batt=12.33 sats=12\n2026-11-30 10:00:23 ERROR GPS   fix lost\n2026-11-30 10:00:24 INFO  TELEM alt=22.0 batt=12.32 sats=11\n2026-11-30 10:00:25 INFO  TELEM alt=22.0 batt=12.30 sats=10\n2026-11-30 10:00:25 INFO  GPS   fix=3D sats=11\n2026-11-30 10:00:26 INFO  TELEM alt=22.0 batt=12.29 sats=10\n2026-11-30 10:00:27 INFO  TELEM alt=22.0 batt=12.27 sats=12\n2026-11-30 10:00:28 INFO  TELEM alt=22.0 batt=12.26 sats=13\n2026-11-30 10:00:29 INFO  TELEM alt=22.0 batt=12.25 sats=12\n2026-11-30 10:00:30 INFO  TELEM alt=22.0 batt=12.23 sats=12\n2026-11-30 10:00:31 INFO  TELEM alt=22.0 batt=12.22 sats=12\n2026-11-30 10:00:32 INFO  TELEM alt=22.0 batt=12.21 sats=12\n2026-11-30 10:00:33 INFO  TELEM alt=22.0 batt=12.19 sats=12\n2026-11-30 10:00:33 ERROR LINK  heartbeat timeout 1.5s\n2026-11-30 10:00:34 INFO  TELEM alt=22.0 batt=12.18 sats=11\n2026-11-30 10:00:35 INFO  TELEM alt=22.0 batt=12.16 sats=13\n2026-11-30 10:00:36 INFO  TELEM alt=22.0 batt=12.15 sats=12\n2026-11-30 10:00:37 INFO  TELEM alt=22.0 batt=12.14 sats=13\n2026-11-30 10:00:38 INFO  TELEM alt=22.0 batt=12.13 sats=11\n2026-11-30 10:00:39 INFO  TELEM alt=22.0 batt=12.11 sats=10\n2026-11-30 10:00:40 INFO  TELEM alt=22.0 batt=12.10 sats=12\n2026-11-30 10:00:40 WARN  BATT  low voltage\n2026-11-30 10:00:41 INFO  TELEM alt=22.0 batt=12.08 sats=12\n2026-11-30 10:00:42 INFO  TELEM alt=22.0 batt=12.07 sats=10\n2026-11-30 10:00:43 INFO  TELEM alt=22.0 batt=12.05 sats=11\n2026-11-30 10:00:44 INFO  TELEM alt=22.0 batt=12.04 sats=12\n2026-11-30 10:00:44 ERROR LINK  heartbeat timeout 2.1s\n2026-11-30 10:00:45 INFO  TELEM alt=22.0 batt=12.02 sats=11\n2026-11-30 10:00:46 INFO  TELEM alt=22.0 batt=12.01 sats=12\n2026-11-30 10:00:47 INFO  TELEM alt=22.0 batt=12.00 sats=13\n2026-11-30 10:00:48 INFO  TELEM alt=22.0 batt=11.98 sats=13\n2026-11-30 10:00:48 INFO  MODE  RTL\n2026-11-30 10:00:49 INFO  TELEM alt=19.0 batt=11.97 sats=12\n2026-11-30 10:00:50 INFO  TELEM alt=16.0 batt=11.96 sats=13\n2026-11-30 10:00:51 INFO  TELEM alt=13.0 batt=11.94 sats=10\n2026-11-30 10:00:52 INFO  TELEM alt=10.0 batt=11.93 sats=11\n2026-11-30 10:00:53 INFO  TELEM alt=7.0 batt=11.92 sats=12\n2026-11-30 10:00:54 INFO  TELEM alt=4.0 batt=11.90 sats=12\n2026-11-30 10:00:55 INFO  TELEM alt=1.0 batt=11.89 sats=13\n2026-11-30 10:00:56 INFO  TELEM alt=0.0 batt=11.88 sats=13\n2026-11-30 10:00:57 INFO  TELEM alt=0.0 batt=11.86 sats=12\n2026-11-30 10:00:58 INFO  ARM   disarmed\n";
  var CSS =
    ".wid-t5-chmod table.pm{border-collapse:collapse;font-size:14px;margin:6px 0}" +
    ".wid-t5-chmod table.pm th,.wid-t5-chmod table.pm td{padding:4px 10px;border-bottom:1px solid var(--line);text-align:center}" +
    ".wid-t5-chmod table.pm td:first-child,.wid-t5-chmod table.pm th:first-child{text-align:left}" +
    ".wid-t5-chmod table.pm input{width:20px;height:20px;accent-color:var(--accent);cursor:pointer}" +
    ".wid-t5-chmod .cm-big{font:600 22px var(--mono);letter-spacing:1px;overflow-wrap:anywhere}" +
    ".wid-t5-chmod .cm-big .t{color:var(--muted)}.wid-t5-chmod .cm-big .u{color:var(--accent-text)}.wid-t5-chmod .cm-big .g{color:var(--warn)}.wid-t5-chmod .cm-big .o{color:var(--bad)}" +
    ".wid-t5-chmod .cm-oct{width:5em;font-size:20px !important}" +
    ".wid-t5-chmod .cm-term{background:var(--term-bg);color:var(--term-text);font:13px/1.5 var(--mono);border-radius:10px;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere}" +
    ".wid-t5-chmod .cm-out{background:var(--term-bg);color:var(--term-text);font:12.5px/1.45 var(--mono);border-radius:10px;padding:10px 12px;white-space:pre;overflow:auto;max-height:260px}" +
    ".wid-t5-chmod .cm-stages{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:6px 0}" +
    ".wid-t5-chmod .cm-stage{font:13px var(--mono);border:1px solid var(--accent);background:var(--accent-soft);color:var(--accent-text);border-radius:6px;padding:4px 8px}" +
    ".wid-t5-chmod .cm-pal button{font-family:var(--mono);font-size:13px}" +
    ".wid-t5-chmod ul.cm-who{margin:6px 0;padding-left:20px;font-size:14px}" +
    ".wid-t5-chmod h4{margin:14px 0 4px;font-size:15px}";
  var WHO = [["u", "власник (oleh)"], ["g", "група (oleh)"], ["o", "інші"]];
  var BITS = [["r", 4], ["w", 2], ["x", 1]];
  var VERB = { f: { r: "читати вміст", w: "змінювати", x: "запускати як програму" }, d: { r: "бачити список файлів", w: "створювати/видаляти файли в ній", x: "заходити (cd)" } };
  var NOTE = { 755: "програми, скрипти, папки", 644: "звичайні файли, конфіги", 600: "секрети: ключі ssh, токени", 700: "папка ~/.ssh", 777: "НІКОЛИ — Permission denied так не «виправляють»" };

  // ---- конвеєр ----
  var STAGES = {
    "grep ERROR": function (L) { return L.filter(function (l) { return l.indexOf("ERROR") >= 0; }); },
    "grep -E \"WARN|ERROR\"": function (L) { return L.filter(function (l) { return /WARN|ERROR/.test(l); }); },
    "grep TELEM": function (L) { return L.filter(function (l) { return l.indexOf("TELEM") >= 0; }); },
    "grep -c ERROR": function (L) { return [String(L.filter(function (l) { return l.indexOf("ERROR") >= 0; }).length)]; },
    "awk '{print $3}'": fld(3), "awk '{print $4}'": fld(4), "awk '{print $5}'": fld(5), "awk '{print $6}'": fld(6),
    "cut -d= -f2": function (L) { return L.map(function (l) { var p = l.split("="); return p.length > 1 ? p[1] : l; }); },
    "sort": function (L) { return L.slice().sort(bytecmp); },
    "sort -n": function (L) { return L.slice().sort(numcmp); },
    "sort -rn": function (L) { return L.slice().sort(function (a, b) { return -numcmp(a, b); }); },
    "uniq -c": function (L) {
      var out = [], i = 0;
      while (i < L.length) { var j = i; while (j < L.length && L[j] === L[i]) j++; out.push(("      " + (j - i)).slice(-7) + " " + L[i]); i = j; }
      return out;
    },
    "head -1": function (L) { return L.slice(0, 1); }, "head -5": function (L) { return L.slice(0, 5); },
    "tail -1": function (L) { return L.slice(-1); }, "wc -l": function (L) { return [String(L.length)]; }
  };
  function fld(n) { return function (L) { return L.map(function (l) { return l.trim().split(/\s+/)[n - 1] || ""; }); }; }
  function bytecmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  function numOf(s) { var m = /^\s*(-?\d+(\.\d+)?)/.exec(s); return m ? parseFloat(m[1]) : 0; }
  function numcmp(a, b) { return numOf(a) - numOf(b) || bytecmp(a, b); }
  var PRESETS = [
    ["скільки помилок?", ["grep -c ERROR"]],
    ["статистика за рівнями", ["awk '{print $3}'", "sort", "uniq -c", "sort -rn"]],
    ["яка підсистема болить?", ["grep -E \"WARN|ERROR\"", "awk '{print $4}'", "sort", "uniq -c"]],
    ["мінімальна напруга", ["grep TELEM", "awk '{print $6}'", "cut -d= -f2", "sort -n", "head -1"]]
  ];

  EDC.register(ID, "права rwx і конвеєр команд", function (body) {
    var st = EDC.store(ID, { mode: 493, dir: false, pipe: ["awk '{print $3}'", "sort", "uniq -c", "sort -rn"] });
    var S = st.get();
    var mode = typeof S.mode === "number" ? S.mode : 493, isDir = !!S.dir, pipe = Array.isArray(S.pipe) ? S.pipe.filter(function (x) { return STAGES[x]; }) : [];
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" }, "Став і знімай прапорці — число, рядок ls -l і команди chmod оновлюються. Або впиши вісімкове число."));

    var cbs = {};
    var tb = h("tbody", {});
    WHO.forEach(function (w, wi) {
      var tr = h("tr", {}, h("td", {}, w[1]));
      BITS.forEach(function (b, bi) {
        var c = h("input", { type: "checkbox", "aria-label": w[1] + ": " + b[0] });
        c.addEventListener("change", function () { var bit = b[1] << (3 * (2 - wi)); mode = c.checked ? mode | bit : mode & ~bit; draw(); });
        cbs[wi * 3 + bi] = c;
        tr.appendChild(h("td", {}, c));
      });
      tr.appendChild(h("td", { class: "sum", style: "font:600 15px var(--mono)" }));
      tb.appendChild(tr);
    });
    var oct = h("input", { type: "text", id: ID + "-oct", class: "cm-oct", inputmode: "numeric", maxlength: "3", spellcheck: "false" });
    var octErr = h("span", { class: "w-bad", role: "alert" });
    var dirCb = h("input", { type: "checkbox", id: ID + "-dir" });
    dirCb.checked = isDir;
    wrap.appendChild(h("div", { style: "overflow-x:auto" }, h("table", { class: "pm" },
      h("thead", {}, h("tr", {}, h("th", {}, ""), h("th", {}, "r (4)"), h("th", {}, "w (2)"), h("th", {}, "x (1)"), h("th", {}, "сума"))), tb)));
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-oct" }, "Вісімкове:"), oct, octErr,
      h("label", { for: ID + "-dir" }, dirCb, " це папка")));
    var pr = h("div", { class: "w-row" }, h("span", { class: "w-hint" }, "Типові:"));
    [755, 644, 600, 700, 777].forEach(function (n) { pr.appendChild(h("button", { type: "button", class: "btn" + (n === 777 ? " bad" : ""), onclick: function () { mode = parseInt(String(n), 8); draw(); } }, String(n))); });
    wrap.appendChild(pr);
    var big = h("div", { class: "cm-big", "aria-live": "polite" });
    var note = h("div", { class: "w-hint" });
    var who = h("ul", { class: "cm-who" });
    var term = h("div", { class: "cm-term" });
    wrap.appendChild(big); wrap.appendChild(note); wrap.appendChild(who); wrap.appendChild(term);

    oct.addEventListener("input", function () {
      var v = oct.value.trim();
      if (!/^[0-7]{3}$/.test(v)) { octErr.textContent = v.length === 3 || /[^0-7]/.test(v) ? "три цифри 0…7" : ""; return; }
      octErr.textContent = ""; mode = parseInt(v, 8); draw(true);
    });
    dirCb.addEventListener("change", function () { isDir = dirCb.checked; draw(); });

    function triple(i) { var t = (mode >> (3 * (2 - i))) & 7; return (t & 4 ? "r" : "-") + (t & 2 ? "w" : "-") + (t & 1 ? "x" : "-"); }
    function draw(fromOct) {
      var o = ("00" + mode.toString(8)).slice(-3);
      if (!fromOct) { oct.value = o; octErr.textContent = ""; }
      for (var i = 0; i < 9; i++) cbs[i].checked = !!(mode & (256 >> i));
      Array.prototype.forEach.call(tb.querySelectorAll(".sum"), function (td, i) {
        var t = (mode >> (3 * (2 - i))) & 7;
        td.textContent = [t & 4 ? 4 : 0, t & 2 ? 2 : 0, t & 1 ? 1 : 0].join("+") + " = " + t;
      });
      var name = isDir ? "logs" : "log_report.sh";
      big.innerHTML = "";
      big.appendChild(h("span", { class: "t" }, isDir ? "d" : "-"));
      ["u", "g", "o"].forEach(function (c, i) { big.appendChild(h("span", { class: c }, triple(i))); });
      big.appendChild(document.createTextNode("  " + o));
      note.textContent = NOTE[+o] ? o + " — типово для: " + NOTE[+o] : "";
      note.className = +o === 777 ? "w-bad" : "w-hint";
      who.innerHTML = "";
      WHO.forEach(function (w, i) {
        var t = (mode >> (3 * (2 - i))) & 7, can = [];
        BITS.forEach(function (b) { if (t & b[1]) can.push(VERB[isDir ? "d" : "f"][b[0]]); });
        who.appendChild(h("li", {}, w[1] + ": " + (can.length ? can.join(", ") : "нічого")));
      });
      var sym = ["u", "g", "o"].map(function (c, i) { return c + "=" + triple(i).replace(/-/g, ""); }).join(",");
      term.textContent = "$ chmod " + o + " " + name + "\n$ chmod " + sym + " " + name + "      # те саме літерами\n$ ls -l" + (isDir ? "d" : "") + " " + name + "\n" +
        (isDir ? "d" : "-") + triple(0) + triple(1) + triple(2) + " " + (isDir ? "2" : "1") + " oleh oleh " + (isDir ? "4096" : "1766") + " Dec  2 19:12 " + name +
        (!isDir && !(mode & 64) ? "\n$ ./log_report.sh telemetry.log\nbash: ./log_report.sh: Permission denied      # код 126: у власника немає x" : "") +
        (isDir && !(mode & 64) ? "\n$ cd logs\nbash: cd: logs: Permission denied      # для папки x = «заходити»" : "");
      st.set({ mode: mode, dir: isDir, pipe: pipe });
    }

    // ---- конвеєр ----
    wrap.appendChild(h("h4", {}, "Міні-конвеєр над telemetry.log (67 рядків)"));
    wrap.appendChild(h("p", { class: "w-hint" }, "Додавай команди зліва направо — вивід однієї йде на вхід наступної. Або вибери типовий запит Support-інженера."));
    var prs = h("div", { class: "w-row" });
    PRESETS.forEach(function (p) { prs.appendChild(h("button", { type: "button", class: "btn", onclick: function () { pipe = p[1].slice(); drawPipe(); } }, p[0])); });
    wrap.appendChild(prs);
    var pal = h("div", { class: "w-row cm-pal", role: "group", "aria-label": "Команди" });
    Object.keys(STAGES).forEach(function (k) { pal.appendChild(h("button", { type: "button", class: "btn", "data-cmd": k, onclick: function () { if (pipe.length < 8) pipe.push(k); drawPipe(); } }, "+ " + k)); });
    wrap.appendChild(pal);
    var stages = h("div", { class: "cm-stages" });
    wrap.appendChild(stages);
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", onclick: function () { pipe.pop(); drawPipe(); } }, "⌫ прибрати останню"),
      h("button", { type: "button", class: "btn", onclick: function () { pipe = []; drawPipe(); } }, "Очистити")));
    var cmd = h("div", { class: "cm-term", "aria-label": "Команда" });
    var out = h("div", { class: "cm-out", role: "status", tabindex: "0", "aria-label": "Результат" });
    wrap.appendChild(cmd); wrap.appendChild(out);

    function drawPipe() {
      stages.innerHTML = "";
      stages.appendChild(h("span", { class: "w-hint" }, "telemetry.log"));
      var L = LOG.split("\n").filter(function (l) { return l.length; });
      pipe.forEach(function (k) { stages.appendChild(document.createTextNode("→")); stages.appendChild(h("span", { class: "cm-stage" }, k)); L = STAGES[k](L); });
      var text = pipe.length ? pipe[0] + " telemetry.log" + pipe.slice(1).map(function (k) { return " | " + k; }).join("") : "cat telemetry.log";
      cmd.textContent = "$ " + text;
      if (!pipe.length) L = L.slice(0, 12).concat(["… (ще " + (67 - 12) + " рядків)"]);
      out.textContent = L.join("\n") || "(порожньо)";
      st.set({ mode: mode, dir: isDir, pipe: pipe });
    }
    draw(); drawPipe();
  });
})();
