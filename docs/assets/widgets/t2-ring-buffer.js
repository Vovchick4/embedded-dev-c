/* Віджет теми 2, урок 4: кільцевий буфер — AltHistory (затирання) і UartRx (відкидання + dropped). */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";

  /* core:begin — точні копії hist_push / hist_at / uart_rx_push / uart_rx_pop з example.c */
  function histNew(cap) { var d = []; for (var i = 0; i < cap; i++) d.push(0); return { cap: cap, data: d, head: 0, count: 0, used: d.map(function () { return false; }) }; }
  function histPush(b, value) {
    var at = b.head;
    b.data[b.head] = value; b.used[b.head] = true;
    b.head = (b.head + 1) % b.cap;
    var over = b.count === b.cap;
    if (b.count < b.cap) b.count++;
    return { at: at, overwrote: over };
  }
  function histOldest(b) { return (b.head + b.cap - b.count) % b.cap; }
  function histAt(b, i) { return b.data[(histOldest(b) + i) % b.cap]; }
  function uartNew(cap) { var d = []; for (var i = 0; i < cap; i++) d.push(0); return { cap: cap, data: d, head: 0, count: 0, dropped: 0, used: d.map(function () { return false; }) }; }
  function uartPush(b, byte) {
    if (b.count === b.cap) { b.dropped++; return { ok: false }; }
    var at = (b.head + b.count) % b.cap;
    b.data[at] = byte; b.used[at] = true;
    b.count++;
    return { ok: true, at: at };
  }
  function uartPop(b) {
    if (b.count === 0) return { ok: false };
    var at = b.head, v = b.data[at];
    b.used[at] = false;
    b.head = (b.head + 1) % b.cap;
    b.count--;
    return { ok: true, at: at, v: v };
  }
  /* core:end */

  function chr(b) { return b >= 32 && b < 127 ? "'" + String.fromCharCode(b) + "'" : String(b); }
  function el(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  EDC.register("t2-ring-buffer", "кільцевий буфер: head, count і переповнення", function (body) {
    body.classList.add("wid-t2-ring-buffer");
    body.appendChild(h("style", null,
      ".wid-t2-ring-buffer .rb-modes .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-t2-ring-buffer .rb-wrap{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}" +
      ".wid-t2-ring-buffer svg{width:100%;max-width:300px;height:auto;flex:0 0 auto}" +
      ".wid-t2-ring-buffer .rb-side{flex:1 1 260px;min-width:0}" +
      ".wid-t2-ring-buffer .rb-sec{fill:var(--bg);stroke:var(--line);stroke-width:2}" +
      ".wid-t2-ring-buffer .rb-sec.used{fill:var(--accent-soft);stroke:var(--accent)}" +
      ".wid-t2-ring-buffer .rb-sec.last{fill:var(--good-soft);stroke:var(--good)}" +
      ".wid-t2-ring-buffer .rb-sec.bad{fill:var(--bad-soft);stroke:var(--bad)}" +
      ".wid-t2-ring-buffer .rb-sec.warn{fill:var(--warn-soft);stroke:var(--warn)}" +
      ".wid-t2-ring-buffer .rb-val{fill:var(--text);font:700 16px var(--mono);text-anchor:middle;dominant-baseline:middle}" +
      ".wid-t2-ring-buffer .rb-idx{fill:var(--muted);font:12px var(--mono);text-anchor:middle;dominant-baseline:middle}" +
      ".wid-t2-ring-buffer .rb-arrow{stroke:var(--accent);stroke-width:3;fill:none}" +
      ".wid-t2-ring-buffer .rb-arrow2{stroke:var(--warn);stroke-width:3;fill:none;stroke-dasharray:5 3}" +
      ".wid-t2-ring-buffer .rb-lbl{font:700 12px var(--mono);text-anchor:middle;dominant-baseline:middle}" +
      ".wid-t2-ring-buffer .rb-c{fill:var(--surface);stroke:var(--line)}" +
      ".wid-t2-ring-buffer .rb-ctext{fill:var(--text);font:12px var(--mono);text-anchor:middle}" +
      ".wid-t2-ring-buffer .rb-stat{display:grid;grid-template-columns:auto 1fr;gap:2px 12px;font-family:var(--mono);font-size:14px}" +
      ".wid-t2-ring-buffer .rb-msg{padding:8px 12px;border-radius:10px;background:var(--surface-2);margin:8px 0;min-height:1.5em}" +
      ".wid-t2-ring-buffer .rb-msg.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      ".wid-t2-ring-buffer .rb-msg.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      ".wid-t2-ring-buffer input{font:inherit;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text)}" +
      ".wid-t2-ring-buffer .rb-term{min-height:0;max-height:180px;padding:8px 12px}"));

    var st = EDC.store("t2-ring-buffer", { mode: "hist" });
    var mode = st.get().mode === "uart" ? "uart" : "hist";
    var buf, last = null, log = [];

    body.appendChild(h("p", { class: "w-hint" },
      "Два режими з уроку. AltHistory (4 комірки): повний буфер затирає найстаріший запис. UartRx (8 байтів): повний буфер " +
      "відкидає новий байт і збільшує dropped. Стрілка — head, пунктир — куди піде наступний запис."));
    var modes = h("div", { class: "w-row rb-modes", role: "group", "aria-label": "Режим буфера" });
    var mBtns = [["hist", "AltHistory — із затиранням"], ["uart", "UartRx — без затирання"]].map(function (m) {
      var b = h("button", { type: "button", class: "btn", "data-mode": m[0], onclick: function () { mode = m[0]; resetBuf(); } }, m[1]);
      modes.appendChild(b); return b;
    });
    body.appendChild(modes);

    var wrap = h("div", { class: "rb-wrap" });
    var svg = el("svg", { viewBox: "0 0 300 300", role: "img" });
    var side = h("div", { class: "rb-side" });
    wrap.appendChild(svg); wrap.appendChild(side);
    body.appendChild(wrap);

    var inp = h("input", { type: "text", id: "rb-in", style: "width:90px", autocomplete: "off" });
    var inLbl = h("label", { for: "rb-in" }, "");
    var pushBtn = h("button", { type: "button", class: "btn primary", "data-act": "push", onclick: doPush }, "push");
    var popBtn = h("button", { type: "button", class: "btn", "data-act": "pop", onclick: doPop }, "pop");
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter") doPush(); });
    side.appendChild(h("div", { class: "w-row" }, inLbl, inp, pushBtn, popBtn));
    var demoBtn = h("button", { type: "button", class: "btn", "data-act": "demo", onclick: demo }, "");
    var popAllBtn = h("button", { type: "button", class: "btn", "data-act": "popall", onclick: function () { var s = ""; var r; while ((r = uartPop(buf)).ok) { s += String.fromCharCode(r.v); last = { op: "pop", r: r }; } log.push("Читаємо: " + s); render(); } }, "Прочитати все");
    var rstBtn = h("button", { type: "button", class: "btn", "data-act": "reset", onclick: resetBuf }, "Очистити");
    side.appendChild(h("div", { class: "w-row" }, demoBtn, popAllBtn, rstBtn));
    var stat = h("div", { class: "rb-stat", "aria-live": "polite" });
    side.appendChild(stat);
    var msg = h("div", { class: "rb-msg" });
    body.appendChild(msg);
    var code = h("div", { class: "w-code" });
    body.appendChild(code);
    var term = h("div", { class: "w-term rb-term", "data-out": "log" });
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Журнал"));
    body.appendChild(term);

    function resetBuf() {
      buf = mode === "hist" ? histNew(4) : uartNew(8);
      last = null; log = [];
      st.set({ mode: mode });
      inp.value = mode === "hist" ? "10" : "A";
      render();
    }
    function histLine() { var a = []; for (var i = 0; i < buf.count; i++) a.push(histAt(buf, i)); return "[" + a.join(" ") + "]"; }
    function doPush() {
      var s = inp.value.trim();
      if (mode === "hist") {
        var v = parseInt(s, 10);
        if (!/^-?\d{1,6}$/.test(s)) { inp.setAttribute("aria-invalid", "true"); return; }
        inp.setAttribute("aria-invalid", "false");
        var r = histPush(buf, v);
        last = { op: "push", v: v, r: r };
        log.push("push " + v + " -> " + histLine() + " count=" + buf.count + (buf.count === buf.cap ? " (повний)" : ""));
        inp.value = String(v + 10);
      } else {
        if (s.length !== 1 || s.charCodeAt(0) > 126 || s.charCodeAt(0) < 32) { inp.setAttribute("aria-invalid", "true"); return; }
        inp.setAttribute("aria-invalid", "false");
        var b = s.charCodeAt(0), before = buf.head + buf.count, r2 = uartPush(buf, b);
        last = { op: "push", v: b, r: r2, before: before };
        log.push("uart_rx_push(" + chr(b) + ") -> " + (r2.ok ? "true, data[" + r2.at + "]" : "false, dropped=" + buf.dropped));
        inp.value = String.fromCharCode(b >= 90 || b < 65 ? 65 : b + 1);
      }
      render(); inp.focus();
    }
    function doPop() {
      var r = uartPop(buf);
      last = { op: "pop", r: r };
      log.push("uart_rx_pop -> " + (r.ok ? "true, " + chr(r.v) + " з data[" + r.at + "]" : "false (порожньо)"));
      render();
    }
    function demo() {
      if (mode === "hist") {
        buf = histNew(4); log = [];
        [10, 20, 30, 40, 50, 60].forEach(function (v) { var r = histPush(buf, v); last = { op: "push", v: v, r: r }; log.push("push " + v + " -> " + histLine() + " count=" + buf.count + (buf.count === buf.cap ? " (повний)" : "")); });
        log.push("Найстаріший: " + histAt(buf, 0) + ", найновіший: " + histAt(buf, buf.count - 1));
        log.push("Сирий масив data: [" + buf.data.join(" ") + "], head=" + buf.head);
        inp.value = "70";
      } else {
        buf = uartNew(8); log = [];
        var s = "ALT=120;BAT=87";
        for (var i = 0; i < s.length; i++) { var b = s.charCodeAt(i); var r = uartPush(buf, b); last = { op: "push", v: b, r: r }; }
        log.push("Прийшло " + s.length + " байтів, у буфері " + buf.count + ", загублено " + buf.dropped);
      }
      render();
    }

    function sectorPath(i, n, r1, r2) {
      var a0 = (i / n) * 2 * Math.PI - Math.PI / 2 - Math.PI / n, a1 = a0 + 2 * Math.PI / n, cx = 150, cy = 150;
      function p(r, a) { return (cx + r * Math.cos(a)).toFixed(1) + " " + (cy + r * Math.sin(a)).toFixed(1); }
      return "M" + p(r1, a0) + " L" + p(r2, a0) + " A" + r2 + " " + r2 + " 0 0 1 " + p(r2, a1) + " L" + p(r1, a1) + " A" + r1 + " " + r1 + " 0 0 0 " + p(r1, a0) + "Z";
    }
    function polar(i, n, r) { var a = (i / n) * 2 * Math.PI - Math.PI / 2; return [150 + r * Math.cos(a), 150 + r * Math.sin(a)]; }

    function render() {
      var n = buf.cap, isH = mode === "hist";
      mBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-mode") === mode ? "true" : "false"); });
      inLbl.textContent = isH ? "value =" : "байт =";
      popBtn.style.display = isH ? "none" : ""; popAllBtn.style.display = isH ? "none" : "";
      demoBtn.textContent = isH ? "push 10…60 (як в уроці)" : "Прийшло \"ALT=120;BAT=87\"";
      var writeAt = isH ? buf.head : (buf.head + buf.count) % n;
      var full = buf.count === n;

      while (svg.firstChild) svg.removeChild(svg.firstChild);
      for (var i = 0; i < n; i++) {
        var cls = "rb-sec" + (buf.used[i] ? " used" : "");
        if (last && last.op === "push" && last.r.at === i && (isH || last.r.ok)) cls += isH && last.r.overwrote ? " warn" : " last";
        if (last && last.op === "pop" && last.r.ok && last.r.at === i) cls += " bad";
        svg.appendChild(el("path", { d: sectorPath(i, n, 62, 128), class: cls, "data-slot": String(i) }));
        var pv = polar(i, n, 94), pi = polar(i, n, 142);
        svg.appendChild(el("text", { x: pv[0], y: pv[1], class: "rb-val" }, buf.used[i] ? (isH ? String(buf.data[i]) : chr(buf.data[i])) : "·"));
        svg.appendChild(el("text", { x: pi[0], y: pi[1], class: "rb-idx" }, "[" + i + "]"));
      }
      var defs = el("defs");
      [["rb-ah", "var(--accent)"], ["rb-ah2", "var(--warn)"]].forEach(function (m) {
        var mk = el("marker", { id: m[0], viewBox: "0 0 10 10", refX: "5", refY: "5", markerWidth: "4", markerHeight: "4", orient: "auto-start-reverse" });
        mk.appendChild(el("path", { d: "M0 0 L10 5 L0 10 Z", fill: m[1] }));
        defs.appendChild(mk);
      });
      svg.appendChild(defs);
      svg.appendChild(el("circle", { cx: 150, cy: 150, r: 58, class: "rb-c" }));
      var ph = polar(buf.head, n, 64), pw = polar(writeAt, n, 64), ph0 = polar(buf.head, n, 44), pw0 = polar(writeAt, n, 44);
      if (isH) {
        svg.appendChild(el("line", { x1: ph0[0], y1: ph0[1], x2: ph[0], y2: ph[1], class: "rb-arrow", "marker-end": "url(#rb-ah)" }));
        var po = polar(histOldest(buf), n, 120);
        if (buf.count > 0) svg.appendChild(el("text", { x: po[0], y: po[1], class: "rb-lbl", fill: "var(--good)" }, "old"));
        svg.appendChild(el("text", { x: 150, y: 146, class: "rb-ctext" }, "head=" + buf.head));
        svg.appendChild(el("text", { x: 150, y: 162, class: "rb-ctext" }, "count=" + buf.count));
      } else {
        svg.appendChild(el("line", { x1: ph0[0], y1: ph0[1], x2: ph[0], y2: ph[1], class: "rb-arrow", "marker-end": "url(#rb-ah)" }));
        if (!full) svg.appendChild(el("line", { x1: pw0[0], y1: pw0[1], x2: pw[0], y2: pw[1], class: "rb-arrow2", "marker-end": "url(#rb-ah2)" }));
        svg.appendChild(el("text", { x: 150, y: 138, class: "rb-ctext" }, "head=" + buf.head));
        svg.appendChild(el("text", { x: 150, y: 154, class: "rb-ctext" }, "count=" + buf.count));
        svg.appendChild(el("text", { x: 150, y: 170, class: "rb-ctext" }, "dropped=" + buf.dropped));
      }
      svg.setAttribute("aria-label", "Кільце з " + n + " комірок: " + buf.data.map(function (v, k) { return "[" + k + "]=" + (buf.used[k] ? (isH ? v : chr(v)) : "порожньо"); }).join(", "));

      stat.textContent = "";
      function row(k, v, key) { stat.appendChild(h("span", null, k)); stat.appendChild(h("b", { "data-out": key }, v)); }
      row(isH ? "HIST_CAP" : "UART_RX_CAP", String(n), "cap");
      row("head", String(buf.head) + (isH ? "  (куди писати)" : "  (звідки читати)"), "head");
      row("count", String(buf.count) + (full ? "  повний" : ""), "count");
      if (isH) {
        row("oldest", "(" + buf.head + " + " + n + " − " + buf.count + ") % " + n + " = " + histOldest(buf), "oldest");
        row("від старого", buf.count ? histLine() : "[]", "order");
      } else {
        row("пишемо в", "(" + buf.head + " + " + buf.count + ") % " + n + " = " + writeAt + (full ? " — але місця немає" : ""), "write");
        row("dropped", String(buf.dropped), "dropped");
      }

      msg.className = "rb-msg"; msg.textContent = "";
      if (!last) msg.textContent = isH ? "Натисни push кілька разів. Після 4-го запису буфер повний — і 5-й затре найстаріший." : "Push кладе байт у (head + count) % 8, pop бере з head. Спробуй вкласти 9 байтів.";
      else if (isH) {
        if (last.r.overwrote) { msg.className = "rb-msg warn"; msg.textContent = "Буфер був повний: " + last.v + " записано в data[" + last.r.at + "] поверх найстарішого. count лишився " + n + ", пам'ять не росте — завжди останні " + n + " записи."; }
        else msg.textContent = "data[" + last.r.at + "] = " + last.v + "; head = (" + last.r.at + " + 1) % " + n + " = " + buf.head + "; count = " + buf.count + ".";
      } else if (last.op === "push") {
        if (!last.r.ok) { msg.className = "rb-msg bad"; msg.textContent = "Буфер повний (count == " + n + "): байт " + chr(last.v) + " відкинуто, uart_rx_push повернула false, dropped = " + buf.dropped + ". Уже прийняті дані не губимо."; }
        else msg.textContent = "data[(" + buf.head + " + " + (buf.count - 1) + ") % " + n + "] = data[" + last.r.at + "] = " + chr(last.v) + "; count = " + buf.count + ".";
      } else {
        if (!last.r.ok) msg.textContent = "count == 0 — читати нічого, uart_rx_pop повернула false.";
        else msg.textContent = "*out = data[" + last.r.at + "] = " + chr(last.r.v) + "; head = (" + last.r.at + " + 1) % " + n + " = " + buf.head + "; count = " + buf.count + ". Самі байти не зсуваються — рухається лише head.";
      }

      code.textContent = "";
      var lines = isH ? [
        "void hist_push(AltHistory *h, int value)", "{", "    h->data[h->head] = value;", "    h->head = (h->head + 1) % HIST_CAP;",
        "    if (h->count < HIST_CAP) {", "        h->count++;", "    }", "}"] : [
        "bool uart_rx_push(UartRx *rx, uint8_t byte)", "{", "    if (rx->count == UART_RX_CAP) {", "        rx->dropped++;", "        return false;", "    }",
        "    rx->data[(rx->head + rx->count) % UART_RX_CAP] = byte;", "    rx->count++;", "    return true;", "}"];
      var hl = [];
      if (last && isH) hl = last.r.overwrote ? [2, 3] : [2, 3, 5];
      if (last && !isH && last.op === "push") hl = last.r.ok ? [6, 7] : [3, 4];
      lines.forEach(function (l, k) { code.appendChild(h("span", { class: "ln" + (hl.indexOf(k) >= 0 ? (!isH && last && !last.r.ok ? " hit" : " cur") : "") }, l)); });
      if (!isH) code.appendChild(h("span", { class: "ln" + (last && last.op === "pop" ? " cur" : "") }, "/* pop: *out = rx->data[rx->head]; rx->head = (rx->head + 1) % UART_RX_CAP; rx->count--; */"));
      term.textContent = log.length ? log.slice(-12).join("\n") : "(поки порожньо)";
      term.scrollTop = term.scrollHeight;
    }
    resetBuf();
  });
})();
