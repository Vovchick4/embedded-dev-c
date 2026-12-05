/* Віджет теми 2, урок 3: бульбашка і вставки покроково, порівняння з qsort, бінарний пошук. */
(function () {
  "use strict";
  var h = EDC.h;

  /* core:begin — трасування алгоритмів рівно як у example.c уроку 3 */
  function bubbleTrace(src) {
    var v = src.slice(), n = v.length, tr = [], cmp = 0, sw = 0;
    for (var pass = 0; pass < n - 1; pass++) {
      for (var i = 0; i < n - 1 - pass; i++) {
        cmp++;
        var doSwap = v[i] > v[i + 1];
        tr.push({ v: v.slice(), a: i, b: i + 1, kind: "cmp", sw: doSwap, cmp: cmp, moves: sw, sorted: n - pass, line: 3, pass: pass });
        if (doSwap) {
          var t = v[i]; v[i] = v[i + 1]; v[i + 1] = t; sw++;
          tr.push({ v: v.slice(), a: i, b: i + 1, kind: "swap", cmp: cmp, moves: sw, sorted: n - pass, line: 4, pass: pass });
        }
      }
      tr.push({ v: v.slice(), a: -1, b: -1, kind: "pass", cmp: cmp, moves: sw, sorted: n - pass - 1, line: 1, pass: pass });
    }
    tr.push({ v: v.slice(), a: -1, b: -1, kind: "done", cmp: cmp, moves: sw, sorted: 0, line: -1 });
    return tr;
  }
  function insertionTrace(src) {
    var v = src.slice(), n = v.length, tr = [], cmp = 0, mv = 0;
    for (var i = 1; i < n; i++) {
      var cur = v[i], j = i;
      tr.push({ v: v.slice(), a: i, b: -1, kind: "take", cur: cur, cmp: cmp, moves: mv, sortedTo: i, line: 1 });
      while (j > 0) {
        cmp++;
        var gt = v[j - 1] > cur;
        tr.push({ v: v.slice(), a: j - 1, b: j, kind: "cmp", gt: gt, cur: cur, hole: j, cmp: cmp, moves: mv, sortedTo: i, line: 3 });
        if (!gt) break;
        v[j] = v[j - 1]; mv++; j--;
        tr.push({ v: v.slice(), a: j + 1, b: -1, kind: "shift", cur: cur, hole: j, cmp: cmp, moves: mv, sortedTo: i, line: 4 });
      }
      v[j] = cur;
      tr.push({ v: v.slice(), a: j, b: -1, kind: "put", cur: cur, cmp: cmp, moves: mv, sortedTo: i + 1, line: 7 });
    }
    tr.push({ v: v.slice(), a: -1, b: -1, kind: "done", cmp: cmp, moves: mv, sortedTo: n, line: -1 });
    return tr;
  }
  /* qsort у glibc (Linux, 2.39): сортування злиттям зверху вниз, n1 = n / 2 — рахуємо виклики cmp */
  function qsortCmpCount(src) {
    var c = 0;
    function rec(b) {
      var n = b.length;
      if (n <= 1) return b;
      var n1 = n >> 1, L = rec(b.slice(0, n1)), R = rec(b.slice(n1)), out = [], i = 0, j = 0;
      while (i < L.length && j < R.length) { c++; out.push(L[i] <= R[j] ? L[i++] : R[j++]); }
      while (i < L.length) out.push(L[i++]);
      while (j < R.length) out.push(R[j++]);
      return out;
    }
    rec(src.slice());
    return c;
  }
  function binaryTrace(v, target) {
    var left = 0, right = v.length - 1, tr = [];
    while (left <= right) {
      var mid = left + Math.floor((right - left) / 2);
      var res = v[mid] === target ? "eq" : v[mid] < target ? "lt" : "gt";
      tr.push({ left: left, right: right, mid: mid, res: res });
      if (res === "eq") return { steps: tr, result: mid };
      if (res === "lt") left = mid + 1; else right = mid - 1;
    }
    return { steps: tr, result: -1, left: left, right: right };
  }
  /* core:end */

  var TIMES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75];
  var seed = 7;
  function rnd(n) { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; }
  function randArr(n, max) { var a = []; for (var i = 0; i < n; i++) a.push(1 + rnd(max)); return a; }
  var PRESETS = {
    a: { label: "{42, 7, 19, 3, 25}", v: function () { return [42, 7, 19, 3, 25]; } },
    c: { label: "{120, 95, 118, 0, 61, 104}", v: function () { return [120, 95, 118, 0, 61, 104]; } },
    rnd: { label: "Випадковий (10)", v: function () { return randArr(10, 99); } },
    near: { label: "Майже відсортований", v: function () { return [3, 7, 12, 19, 25, 22, 31, 40, 42, 50]; } },
    rev: { label: "Зворотний", v: function () { return [90, 80, 70, 60, 50, 40, 30, 20, 10]; } }
  };
  var CODE = {
    bubble: ["for (int pass = 0; pass < n - 1; pass++) {", "    /* прохід pass + 1 */", "    for (int i = 0; i < n - 1 - pass; i++) {",
      "        if (v[i] > v[i + 1]) {", "            swap_int(&v[i], &v[i + 1]);   swaps++;", "        }", "    }", "}"],
    insertion: ["for (int i = 1; i < n; i++) {", "    int current = v[i];", "    int j = i;", "    while (j > 0 && v[j - 1] > current) {",
      "        v[j] = v[j - 1];   /* зсуваємо більший праворуч */", "        j--;", "    }", "    v[j] = current;   /* вставляємо */", "}"]
  };
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }

  EDC.register("t2-sort-visual", "бульбашка, вставки, qsort і бінарний пошук", function (body) {
    body.classList.add("wid-t2-sort-visual");
    body.appendChild(h("style", null,
      ".wid-t2-sort-visual .sv-tabs .btn[aria-selected=true],.wid-t2-sort-visual .sv-alg .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-t2-sort-visual .sv-bars{display:flex;align-items:flex-end;gap:4px;height:170px;padding:6px 4px 0;justify-content:center;border-bottom:2px solid var(--line);overflow-x:auto}" +
      ".wid-t2-sort-visual .sv-bar{flex:1 1 0;min-width:22px;max-width:56px;background:var(--surface-2);border:1px solid var(--line);border-radius:5px 5px 0 0;display:flex;flex-direction:column;justify-content:flex-start;align-items:center;font:12px var(--mono);transition:height .2s}" +
      ".wid-t2-sort-visual .sv-bar span{margin-top:-18px}" +
      ".wid-t2-sort-visual .sv-bar.cmp{background:var(--accent-soft);border-color:var(--accent)}" +
      ".wid-t2-sort-visual .sv-bar.swap{background:var(--warn-soft);border-color:var(--warn)}" +
      ".wid-t2-sort-visual .sv-bar.done{background:var(--good-soft);border-color:var(--good)}" +
      ".wid-t2-sort-visual .sv-bar.cur{background:var(--warn-soft);border-color:var(--warn);border-width:2px}" +
      ".wid-t2-sort-visual .sv-idx{display:flex;justify-content:center;gap:4px;padding:0 4px;font:11px var(--mono);color:var(--muted)}" +
      ".wid-t2-sort-visual .sv-idx span{flex:1 1 0;min-width:22px;max-width:56px;text-align:center}" +
      ".wid-t2-sort-visual .sv-stat{display:flex;flex-wrap:wrap;gap:6px 18px;margin:8px 0}" +
      ".wid-t2-sort-visual .sv-stat b{font-family:var(--mono)}" +
      ".wid-t2-sort-visual .sv-msg{padding:8px 12px;border-radius:10px;background:var(--surface-2);margin:8px 0;min-height:1.5em}" +
      ".wid-t2-sort-visual .sv-tbl{overflow-x:auto}.wid-t2-sort-visual table{display:table;font-size:14px;margin:6px 0}.wid-t2-sort-visual th{white-space:normal}" +
      ".wid-t2-sort-visual td,.wid-t2-sort-visual th{padding:4px 8px;border-bottom:1px solid var(--line);text-align:right}" +
      ".wid-t2-sort-visual td:first-child,.wid-t2-sort-visual th:first-child{text-align:left}" +
      ".wid-t2-sort-visual select,.wid-t2-sort-visual input{font:inherit;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text)}" +
      ".wid-t2-sort-visual .sv-bs{padding:2px 0}" +
      ".wid-t2-sort-visual .sv-bs .w-cell{min-width:34px}" +
      ".wid-t2-sort-visual .w-cell.out{opacity:.35}" +
      ".wid-t2-sort-visual .w-cell.mid{outline:3px solid var(--accent);outline-offset:-1px;font-weight:700}" +
      ".wid-t2-sort-visual .w-cell.found{background:var(--good-soft);border-color:var(--good)}" +
      ".wid-t2-sort-visual .sv-ptr{display:block;font:700 10px var(--mono);color:var(--accent);min-height:13px}" +
      ".wid-t2-sort-visual .sv-term{min-height:0;padding:8px 12px}"));

    var st = EDC.store("t2-sort-visual", { tab: "sort", alg: "bubble", preset: "a", target: 55 });
    var S = st.get();
    var tab = S.tab === "bs" ? "bs" : "sort";
    var alg = S.alg === "insertion" ? "insertion" : "bubble";
    var preset = PRESETS[S.preset] ? S.preset : "a";
    var target = typeof S.target === "number" ? S.target : 55;
    var arr = PRESETS[preset].v(), trace = [], pos = -1, timer = null, bsPos = -1, bs = null;

    function save() { st.set({ tab: tab, alg: alg, preset: preset, target: target }); }

    var tabs = h("div", { class: "w-row sv-tabs", role: "tablist", "aria-label": "Розділ" });
    var tabSort = h("button", { type: "button", class: "btn", role: "tab", id: "sv-tab-sort", "aria-controls": "sv-p-sort", "data-tab": "sort", onclick: function () { tab = "sort"; showTab(); } }, "Сортування");
    var tabBs = h("button", { type: "button", class: "btn", role: "tab", id: "sv-tab-bs", "aria-controls": "sv-p-bs", "data-tab": "bs", onclick: function () { tab = "bs"; showTab(); } }, "Бінарний пошук");
    tabs.appendChild(tabSort); tabs.appendChild(tabBs);
    body.appendChild(tabs);

    /* ---------- Сортування ---------- */
    var pSort = h("div", { id: "sv-p-sort", role: "tabpanel", "aria-labelledby": "sv-tab-sort" });
    body.appendChild(pSort);
    pSort.appendChild(h("p", { class: "w-hint" },
      "Обери алгоритм і масив, натискай «Крок». Синім — пара, яку порівнюємо, жовтим — обмін/зсув, зеленим — уже на своєму місці. " +
      "Внизу — скільки порівнянь зробив би на цьому ж масиві qsort."));
    var algRow = h("div", { class: "w-row sv-alg", role: "group", "aria-label": "Алгоритм" });
    var algBtns = [["bubble", "Бульбашка"], ["insertion", "Вставки"]].map(function (x) {
      var b = h("button", { type: "button", class: "btn", "data-alg": x[0], onclick: function () { alg = x[0]; resetSort(); } }, x[1]);
      algRow.appendChild(b); return b;
    });
    var presetSel = h("select", { id: "sv-preset" });
    Object.keys(PRESETS).forEach(function (k) { presetSel.appendChild(h("option", { value: k }, PRESETS[k].label)); });
    presetSel.addEventListener("change", function () { preset = presetSel.value; arr = PRESETS[preset].v(); resetSort(); });
    var reroll = h("button", { type: "button", class: "btn", "data-act": "new", onclick: function () { arr = PRESETS[preset].v(); resetSort(); } }, "Новий масив");
    pSort.appendChild(algRow);
    pSort.appendChild(h("div", { class: "w-row" }, h("label", { for: "sv-preset" }, "Масив:"), presetSel, reroll));

    var bars = h("div", { class: "sv-bars", role: "img" });
    var idx = h("div", { class: "sv-idx", "aria-hidden": "true" });
    pSort.appendChild(bars); pSort.appendChild(idx);
    var stepBtn = h("button", { type: "button", class: "btn primary", "data-act": "step", onclick: function () { stopT(); stepSort(); } }, "Крок ▶");
    var playBtn = h("button", { type: "button", class: "btn", "data-act": "play", onclick: function () { if (timer) stopT(); else playT(); } }, "Авто");
    var endBtn = h("button", { type: "button", class: "btn", "data-act": "end", onclick: function () { stopT(); pos = trace.length - 1; renderSort(); } }, "До кінця");
    var rstBtn = h("button", { type: "button", class: "btn", "data-act": "reset", onclick: resetSort }, "Спочатку");
    pSort.appendChild(h("div", { class: "w-row" }, stepBtn, playBtn, endBtn, rstBtn));
    var stat = h("div", { class: "sv-stat", "aria-live": "polite" });
    var msg = h("div", { class: "sv-msg" });
    var code = h("div", { class: "w-code" });
    var cmpTbl = h("tbody");
    pSort.appendChild(stat); pSort.appendChild(msg); pSort.appendChild(code);
    pSort.appendChild(h("div", { style: "font-weight:600;margin-top:10px" }, "Порівняння на тому самому масиві"));
    pSort.appendChild(h("div", { class: "sv-tbl" }, h("table", null, h("thead", null, h("tr", null, h("th", null, "Алгоритм"), h("th", null, "Порівнянь"), h("th", null, "Обмінів / зсувів"))), cmpTbl)));
    var bigNote = h("p", { class: "w-hint", "data-out": "big" });
    pSort.appendChild(bigNote);

    function stopT() { if (timer) { clearInterval(timer); timer = null; } playBtn.textContent = "Авто"; playBtn.setAttribute("aria-pressed", "false"); }
    function playT() {
      if (pos >= trace.length - 1) pos = -1;
      playBtn.textContent = "Пауза"; playBtn.setAttribute("aria-pressed", "true");
      timer = setInterval(function () { if (!stepSort()) stopT(); }, 450);
    }
    function stepSort() { if (pos < trace.length - 1) { pos++; renderSort(); return pos < trace.length - 1; } return false; }
    function resetSort() {
      stopT();
      trace = alg === "bubble" ? bubbleTrace(arr) : insertionTrace(arr);
      pos = -1; save(); renderSort(); renderCmp();
    }
    function renderCmp() {
      var b = bubbleTrace(arr), ins = insertionTrace(arr);
      var bl = b[b.length - 1], il = ins[ins.length - 1];
      cmpTbl.textContent = "";
      cmpTbl.appendChild(h("tr", null, h("td", null, "бульбашка (як в уроці)"), h("td", { "data-out": "bub-cmp" }, String(bl.cmp)), h("td", { "data-out": "bub-sw" }, bl.moves + " обмінів")));
      cmpTbl.appendChild(h("tr", null, h("td", null, "вставки"), h("td", { "data-out": "ins-cmp" }, String(il.cmp)), h("td", { "data-out": "ins-mv" }, il.moves + " зсувів")));
      cmpTbl.appendChild(h("tr", null, h("td", null, "qsort (glibc)"), h("td", { "data-out": "qs-cmp" }, String(qsortCmpCount(arr))), h("td", null, "—")));
      var saved = seed; seed = 2024;
      var big = randArr(1000, 100000); seed = saved;
      var bb = 1000 * 999 / 2, ii = countInsertion(big);
      bigNote.textContent = "А для n = 1000 випадкових чисел: бульбашка — " + num(bb) + " порівнянь (завжди n(n−1)/2), вставки — " + num(ii) +
        ", qsort — " + num(qsortCmpCount(big)) + ". qsort у glibc (Linux) — це сортування злиттям, O(n log n); в іншій бібліотеці C (newlib на STM32, MSVC) кількість порівнянь буде інша.";
    }
    function countInsertion(src) {
      var v = src.slice(), c = 0;
      for (var i = 1; i < v.length; i++) {
        var cur = v[i], j = i;
        while (j > 0) { c++; if (!(v[j - 1] > cur)) break; v[j] = v[j - 1]; j--; }
        v[j] = cur;
      }
      return c;
    }
    function renderSort() {
      var t = pos >= 0 ? trace[pos] : null, v = t ? t.v : arr, n = v.length;
      var max = Math.max.apply(null, v.concat([1]));
      algBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-alg") === alg ? "true" : "false"); });
      presetSel.value = preset;
      reroll.style.display = preset === "rnd" ? "" : "none";
      bars.textContent = ""; idx.textContent = "";
      bars.setAttribute("aria-label", "Масив: " + v.join(", "));
      v.forEach(function (x, i) {
        var c = "sv-bar";
        if (t) {
          var done = t.kind === "done" || (alg === "bubble" ? i >= t.sorted : false);
          if (done) c += " done";
          if (t.kind === "cmp" && (i === t.a || i === t.b)) c += " cmp";
          if ((t.kind === "swap" || t.kind === "shift" || t.kind === "put") && i === t.a) c += " swap";
          if (t.kind === "swap" && i === t.b) c += " swap";
          if (alg === "insertion" && t.kind !== "done" && t.kind !== "put" && t.hole === i) c += " cur";
        }
        bars.appendChild(h("div", { class: c, "data-i": String(i), style: "height:" + Math.max(6, Math.round(140 * x / max)) + "px" }, h("span", null, String(x))));
        idx.appendChild(h("span", null, String(i)));
      });
      stat.textContent = "";
      stat.appendChild(h("span", null, "порівнянь: ", h("b", { "data-out": "cmp" }, String(t ? t.cmp : 0))));
      stat.appendChild(h("span", null, (alg === "bubble" ? "обмінів: " : "зсувів: "), h("b", { "data-out": "moves" }, String(t ? t.moves : 0))));
      if (alg === "bubble" && t && t.pass !== undefined) stat.appendChild(h("span", null, "прохід: ", h("b", null, String(t.pass + 1))));
      if (alg === "insertion" && t && t.cur !== undefined) stat.appendChild(h("span", null, "current = ", h("b", null, String(t.cur))));

      if (!t) msg.textContent = "Натисни «Крок». n = " + n + ".";
      else if (t.kind === "done") msg.textContent = "Відсортовано: " + v.join(" ") + ". Порівнянь " + t.cmp + ", " + (alg === "bubble" ? "обмінів " : "зсувів ") + t.moves + ".";
      else if (alg === "bubble") {
        if (t.kind === "cmp") msg.textContent = "v[" + t.a + "] = " + v[t.a] + (t.sw ? " > " : " ≤ ") + "v[" + t.b + "] = " + v[t.b] + (t.sw ? " → міняємо місцями" : " → лишаємо");
        else if (t.kind === "swap") msg.textContent = "swap_int(&v[" + t.a + "], &v[" + t.b + "]) — обмін №" + t.moves;
        else msg.textContent = "прохід " + (t.pass + 1) + ": " + v.join(" ") + "  — найбільший з решти «сплив» у кінець.";
      } else {
        if (t.kind === "take") msg.textContent = "Беремо current = v[" + t.a + "] = " + t.cur + ", ліворуч від нього все вже впорядковано.";
        else if (t.kind === "cmp") msg.textContent = "v[" + t.a + "] = " + v[t.a] + (t.gt ? " > " : " ≤ ") + t.cur + (t.gt ? " → зсуваємо праворуч" : " → місце знайдено, j = " + t.hole);
        else if (t.kind === "shift") msg.textContent = "v[" + t.a + "] = v[" + (t.a - 1) + "], j = " + t.hole;
        else msg.textContent = "v[" + t.a + "] = " + t.cur + " — вставили.";
      }
      code.textContent = "";
      CODE[alg].forEach(function (l, i) { code.appendChild(h("span", { class: "ln" + (t && t.line === i ? (t.kind === "swap" || t.kind === "shift" ? " hit" : " cur") : "") }, l)); });
      stepBtn.disabled = !!(t && t.kind === "done");
    }

    /* ---------- Бінарний пошук ---------- */
    var pBs = h("div", { id: "sv-p-bs", role: "tabpanel", "aria-labelledby": "sv-tab-bs" });
    body.appendChild(pBs);
    pBs.appendChild(h("p", { class: "w-hint" },
      "Масив times[] з уроку (16 відсортованих міток часу). Введи, що шукати, і натискай «Крок»: кожен крок відкидає половину. " +
      "L — left, M — mid, R — right."));
    var tInp = h("input", { type: "number", id: "sv-target", style: "width:100px", step: "1" });
    tInp.addEventListener("change", function () {
      var x = parseInt(tInp.value, 10);
      if (isNaN(x) || Math.abs(x) > 1e6) { tInp.setAttribute("aria-invalid", "true"); return; }
      tInp.setAttribute("aria-invalid", "false"); target = x; resetBs();
    });
    var bsRow = h("div", { class: "w-row" }, h("label", { for: "sv-target" }, "target ="), tInp);
    [55, 33, 45, 0, 100].forEach(function (x) {
      bsRow.appendChild(h("button", { type: "button", class: "btn", "data-target": String(x), onclick: function () { target = x; resetBs(); } }, String(x)));
    });
    pBs.appendChild(bsRow);
    var bsCells = h("div", { class: "w-cells", role: "list", "aria-label": "times[]" });
    pBs.appendChild(h("div", { class: "sv-bs" }, bsCells));
    var bsStep = h("button", { type: "button", class: "btn primary", "data-act": "bs-step", onclick: function () { if (bsPos < bs.steps.length) { bsPos++; renderBs(); } } }, "Крок ▶");
    var bsAll = h("button", { type: "button", class: "btn", "data-act": "bs-all", onclick: function () { bsPos = bs.steps.length; renderBs(); } }, "До кінця");
    var bsRst = h("button", { type: "button", class: "btn", "data-act": "bs-reset", onclick: resetBs }, "Спочатку");
    pBs.appendChild(h("div", { class: "w-row" }, bsStep, bsAll, bsRst));
    var bsMsg = h("div", { class: "sv-msg", "aria-live": "polite" });
    var bsCode = h("div", { class: "w-code" });
    var bsTerm = h("div", { class: "w-term sv-term", "data-out": "bs-term" });
    pBs.appendChild(bsMsg); pBs.appendChild(bsCode);
    pBs.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Вивід binary_search() з example.c"));
    pBs.appendChild(bsTerm);
    var BS_CODE = ["while (left <= right) {", "    int mid = left + (right - left) / 2;", "    if (v[mid] == target) return mid;",
      "    if (v[mid] < target) left = mid + 1;   /* шукане правіше */", "    else                 right = mid - 1;  /* шукане лівіше */", "}", "return -1;"];

    function resetBs() { bs = binaryTrace(TIMES, target); bsPos = 0; save(); renderBs(); }
    function renderBs() {
      if (document.activeElement !== tInp) tInp.value = String(target);
      var shown = bs.steps.slice(0, bsPos), cur = shown[shown.length - 1], fin = bsPos >= bs.steps.length;
      var L = cur ? cur.left : 0, R = cur ? cur.right : TIMES.length - 1;
      if (fin && bs.result < 0) { L = bs.left; R = bs.right; }
      bsCells.textContent = "";
      TIMES.forEach(function (x, i) {
        var c = "w-cell";
        if (cur && (i < L || i > R)) c += " out";
        if (cur && i === cur.mid && !(fin && bs.result < 0)) c += " mid";
        if (fin && bs.result === i) c += " found";
        var ptr = [];
        if (cur && !(fin && bs.result < 0)) { if (i === cur.left) ptr.push("L"); if (i === cur.mid) ptr.push("M"); if (i === cur.right) ptr.push("R"); }
        bsCells.appendChild(h("span", { class: c, role: "listitem", "data-i": String(i) }, h("span", { class: "sv-ptr" }, ptr.join(" ")), String(x), h("small", null, "[" + i + "]")));
      });
      var lines = [];
      shown.forEach(function (s, k) { lines.push("  крок " + (k + 1) + ": left=" + s.left + " right=" + s.right + " mid=" + s.mid + " (v[mid]=" + TIMES[s.mid] + ")"); });
      if (fin) lines.push(bs.result >= 0 ? "  знайдено на індексі " + bs.result : "  результат: -1 (не знайдено)");
      bsTerm.textContent = "Шукаємо " + target + " серед 16 міток часу:\n" + lines.join("\n");
      var hl = -1;
      if (!cur) bsMsg.textContent = "left = 0, right = 15. Натисни «Крок».";
      else if (cur.res === "eq") { bsMsg.textContent = "v[" + cur.mid + "] = " + TIMES[cur.mid] + " == " + target + " → знайдено за " + shown.length + " крок(и)! Лінійний пошук зробив би " + (cur.mid + 1) + " порівнянь."; hl = 2; }
      else if (fin) { bsMsg.textContent = "left = " + L + " > right = " + R + " → проміжок порожній, повертаємо -1. Кроків: " + shown.length + " (з 16 елементів!)."; hl = 6; }
      else if (cur.res === "lt") { bsMsg.textContent = "v[mid] = " + TIMES[cur.mid] + " < " + target + " → відкидаємо ліву половину, left = " + (cur.mid + 1); hl = 3; }
      else { bsMsg.textContent = "v[mid] = " + TIMES[cur.mid] + " > " + target + " → відкидаємо праву половину, right = " + (cur.mid - 1); hl = 4; }
      bsCode.textContent = "";
      BS_CODE.forEach(function (l, i) { bsCode.appendChild(h("span", { class: "ln" + (i === hl ? (hl === 2 ? " cur" : " hit") : "") }, l)); });
      bsStep.disabled = fin;
    }

    function showTab() {
      save();
      tabSort.setAttribute("aria-selected", tab === "sort" ? "true" : "false");
      tabBs.setAttribute("aria-selected", tab === "bs" ? "true" : "false");
      pSort.hidden = tab !== "sort"; pBs.hidden = tab !== "bs";
    }
    resetSort(); resetBs(); showTab();
  });
})();
