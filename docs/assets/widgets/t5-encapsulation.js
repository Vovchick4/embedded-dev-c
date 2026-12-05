/* Тема 5, урок 2: інкапсуляція MAVLink-пакета Ethernet → IP → TCP/UDP → MAVLink.
 * Розміри як у code/lesson02/example.c: Eth 14, IPv4 20, TCP 32 (20 + 12 опцій timestamps у Linux), UDP 8;
 * частка корисних даних = data * 100 / frame (ціле ділення, як %zu у C). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-encapsulation";
  var MSGS = [["GLOBAL_POSITION_INT", 33, 28], ["HEARTBEAT", 0, 9], ["SYS_STATUS", 1, 31]];
  var COLORS = { eth: "var(--muted)", ip: "var(--warn)", l4: "var(--bad)", mav: "var(--accent)" };
  var CSS =
    ".wid-t5-encapsulation .en-stack{display:flex;flex-direction:column;gap:4px;margin:10px 0}" +
    ".wid-t5-encapsulation .en-row{display:flex;align-items:stretch;gap:0;min-height:38px}" +
    ".wid-t5-encapsulation .en-lab{flex:0 0 74px;font-size:12px;color:var(--muted);align-self:center}" +
    ".wid-t5-encapsulation .en-bar{flex:1;display:flex;min-width:0}" +
    ".wid-t5-encapsulation .en-seg{border:2px solid var(--line);border-radius:6px;padding:4px 6px;font:12px/1.3 var(--mono);text-align:left;cursor:pointer;background:var(--bg);color:var(--text);min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
    ".wid-t5-encapsulation .en-seg.data{border-style:dashed;color:var(--muted);cursor:default}" +
    ".wid-t5-encapsulation .en-seg.sel{outline:3px solid var(--accent);outline-offset:1px}" +
    ".wid-t5-encapsulation .en-seg.lit{background:var(--accent-soft)}" +
    ".wid-t5-encapsulation table{border-collapse:collapse;font-size:13px;width:100%}" +
    ".wid-t5-encapsulation td,.wid-t5-encapsulation th{padding:3px 8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}" +
    ".wid-t5-encapsulation td.m{font-family:var(--mono);white-space:nowrap}" +
    ".wid-t5-encapsulation .en-sum{font:14px/1.6 var(--mono);background:var(--code-bg);border-radius:8px;padding:8px 12px;margin:8px 0;overflow-wrap:anywhere}" +
    ".wid-t5-encapsulation .en-meter{display:flex;height:16px;border-radius:8px;overflow:hidden;margin:6px 0}" +
    ".wid-t5-encapsulation .en-path{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}" +
    ".wid-t5-encapsulation .en-side{border:1px solid var(--line);border-radius:10px;padding:6px 10px;font:12.5px/1.6 var(--mono)}" +
    ".wid-t5-encapsulation .en-side div{padding:1px 4px;border-radius:4px}" +
    ".wid-t5-encapsulation .en-side div.on{background:var(--accent-soft);color:var(--accent-text);font-weight:700}" +
    "@media (max-width:560px){.wid-t5-encapsulation .en-path{grid-template-columns:1fr}.wid-t5-encapsulation .en-lab{flex-basis:56px}}" +
    ".wid-t5-encapsulation h4{margin:12px 0 4px;font-size:15px}";

  function layers(tcp, m) {
    var M = 12 + m[2], L4 = tcp ? 32 : 8, IPL = 20 + L4 + M;
    return [
      { k: "eth", n: "Ethernet", lvl: "L2 кадр", size: 14, f: [["MAC куди", 6, "00:00:00:00:00:00 (на lo — нулі)"], ["MAC звідки", 6, "00:00:00:00:00:00"], ["EtherType", 2, "0x0800 = IPv4"], ["(FCS, CRC-32)", 4, "є «на дроті», але tcpdump його не показує і в 106 Б не входить"]] },
      { k: "ip", n: "IPv4", lvl: "L3 пакет", size: 20, f: [["Version / IHL", 1, "0x45: версія 4, 5 × 4 = 20 Б"], ["DSCP / ECN", 1, "0x00"], ["Total Length", 2, String(IPL) + " (усе від IP і далі)"], ["Identification", 2, "номер пакета"], ["Flags / Fragment", 2, "DF — не фрагментувати"], ["TTL", 1, "64"], ["Protocol", 1, tcp ? "6 = TCP" : "17 = UDP"], ["Header checksum", 2, "контрольна сума заголовка"], ["Source", 4, "127.0.0.1"], ["Destination", 4, "127.0.0.1"]] },
      tcp ? { k: "l4", n: "TCP", lvl: "L4 сегмент", size: 32, f: [["Source port", 2, "5760 (SITL)"], ["Destination port", 2, "43774 (ефемерний порт станції)"], ["Sequence number", 4, "номер першого байта"], ["Acknowledgment", 4, "наступний очікуваний байт"], ["Data offset / Flags", 2, "8 × 4 = 32 Б; ACK PSH"], ["Window", 2, "скільки ще можна слати"], ["Checksum", 2, ""], ["Urgent pointer", 2, "0"], ["Options", 12, "NOP NOP Timestamps (Linux додає завжди)"]] }
        : { k: "l4", n: "UDP", lvl: "L4 датаграма", size: 8, f: [["Source port", 2, "ефемерний порт борту"], ["Destination port", 2, "14550 (наземна станція)"], ["Length", 2, String(8 + M) + " (заголовок + дані)"], ["Checksum", 2, ""]] },
      { k: "mav", n: "MAVLink 2", lvl: "L7 дані", size: M, f: [["magic", 1, "0xFD = MAVLink 2"], ["len", 1, String(m[2]) + " байт корисних даних"], ["incompat_flags", 1, "0 — без підпису"], ["compat_flags", 1, "0"], ["seq", 1, "0..255 по колу"], ["sysid", 1, "1 (борт)"], ["compid", 1, "1 (автопілот)"], ["msgid", 3, m[1] + " = " + m[0] + " (little-endian)"], ["payload", m[2], "поля повідомлення"], ["checksum", 2, "CRC-16 (X.25) + CRC_EXTRA"]] }
    ];
  }

  EDC.register(ID, "інкапсуляція MAVLink-пакета", function (body) {
    var st = EDC.store(ID, { tcp: true, m: 0, sel: "mav" });
    var S = st.get();
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" }, "Кожен шар додає свій заголовок спереду. Клікни шар — побачиш поля його заголовка. Перемкни TCP/UDP і повідомлення — дивись, як змінюється частка корисних даних."));
    var tcpB = h("button", { type: "button", class: "btn", onclick: function () { S.tcp = true; draw(); } }, "TCP (SITL 5760)");
    var udpB = h("button", { type: "button", class: "btn", onclick: function () { S.tcp = false; draw(); } }, "UDP (14550)");
    var msel = h("select", { id: ID + "-msg" }, MSGS.map(function (m, i) { return h("option", { value: i }, m[0] + " (" + (12 + m[2]) + " Б)"); }));
    msel.value = String(S.m);
    msel.addEventListener("change", function () { S.m = +msel.value; draw(); });
    wrap.appendChild(h("div", { class: "w-row" }, tcpB, udpB, h("label", { for: ID + "-msg" }, "Повідомлення:"), msel));
    var stack = h("div", { class: "en-stack" });
    var sum = h("div", { class: "en-sum", role: "status" });
    var meter = h("div", { class: "en-meter", "aria-hidden": "true" });
    var detail = h("div", {});
    wrap.appendChild(stack); wrap.appendChild(meter); wrap.appendChild(sum); wrap.appendChild(detail);

    wrap.appendChild(h("h4", {}, "Шлях пакета SITL (WSL) → Mission Planner (Windows)"));
    var PATH = [
      ["mav", "1. Автопілот формує MAVLink 2: 0xFD, len, seq, sysid, msgid, дані, CRC.", 0],
      ["l4", "2. send() у TCP-сокет 5760: ядро нарізає потік на сегменти, додає TCP-заголовок з портами.", 1],
      ["ip", "3. Додається IP-заголовок 127.0.0.1 → 127.0.0.1, потім Ethernet (на lo MAC нульові).", 2],
      ["eth", "4. WSL2 пересилає localhost-порти у Windows; там шари знімаються у зворотному порядку.", 3],
      ["mav", "5. Mission Planner отримує потік байтів, сам шукає 0xFD і малює дрон на карті.", 4]
    ];
    var pstep = -1;
    var ptext = h("p", { role: "status", style: "min-height:2.6em" });
    var left = h("div", { class: "en-side" }, h("b", {}, "WSL: arducopter (SITL)"));
    var right = h("div", { class: "en-side" }, h("b", {}, "Windows: Mission Planner"));
    var LROW = ["L7 GLOBAL_POSITION_INT", "L4 TCP: 5760 → 43774", "L3 IP 127.0.0.1→127.0.0.1", "L2 lo (MAC нулі)"];
    var RROW = ["L7 розбирає MAVLink", "L4 TCP збирає потік", "L3 IP 127.0.0.1", "L2 loopback"];
    var lr = LROW.map(function (t) { var d = h("div", {}, t); left.appendChild(d); return d; });
    var rr = RROW.map(function (t) { var d = h("div", {}, t); right.appendChild(d); return d; });
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", onclick: function () { pstep = (pstep + 1) % PATH.length; drawPath(); } }, "Наступний крок ▶"),
      h("button", { type: "button", class: "btn", onclick: function () { pstep = -1; drawPath(); } }, "З початку")));
    wrap.appendChild(ptext);
    wrap.appendChild(h("div", { class: "en-path" }, left, right));
    wrap.appendChild(h("p", { class: "w-hint" }, "На справжньому дроні часто UART → радіомодем SiK → USB на ПК: ні IP, ні портів — MAVLink поверх L1/L2. L7 не знає, що під ним."));

    function drawPath() {
      var idx = { mav: 0, l4: 1, ip: 2, eth: 3 };
      lr.concat(rr).forEach(function (d) { d.className = ""; });
      if (pstep < 0) { ptext.textContent = "Натисни «Наступний крок»."; return; }
      var p = PATH[pstep];
      ptext.textContent = p[1];
      if (pstep <= 2) { lr[idx[p[0]]].className = "on"; if (pstep === 2) lr[3].className = "on"; }
      else if (pstep === 3) { lr[3].className = "on"; rr[3].className = "on"; }
      else { rr.forEach(function (d) { d.className = "on"; }); }
      S.sel = p[0]; draw(true);
    }
    function draw(keepPath) {
      st.set(S);
      tcpB.className = "btn" + (S.tcp ? " primary" : ""); udpB.className = "btn" + (!S.tcp ? " primary" : "");
      tcpB.setAttribute("aria-pressed", S.tcp ? "true" : "false"); udpB.setAttribute("aria-pressed", S.tcp ? "false" : "true");
      var m = MSGS[S.m], L = layers(S.tcp, m), total = 0;
      L.forEach(function (l) { total += l.size; });
      stack.innerHTML = "";
      var after = total;
      L.forEach(function (l, i) {
        var rest = after - l.size;
        var seg = h("button", { type: "button", class: "en-seg" + (S.sel === l.k ? " sel lit" : ""), "data-k": l.k,
          style: "flex:" + l.size + " 1 0;border-color:" + COLORS[l.k], "aria-pressed": S.sel === l.k ? "true" : "false",
          onclick: function () { S.sel = l.k; draw(); } }, l.n + " " + l.size + " Б");
        var row = h("div", { class: "en-row" }, h("span", { class: "en-lab" }, l.lvl),
          h("div", { class: "en-bar", style: "padding-left:" + (100 * (total - after) / total).toFixed(2) + "%" }, seg,
            rest ? h("span", { class: "en-seg data", style: "flex:" + rest + " 1 0" }, "дані " + rest + " Б") : null));
        stack.appendChild(row);
        after = rest;
      });
      var data = 12 + m[2];
      meter.innerHTML = "";
      L.forEach(function (l) { meter.appendChild(h("i", { style: "flex:" + l.size + " 1 0;background:" + COLORS[l.k] })); });
      var other = 14 + 20 + (S.tcp ? 8 : 32) + data;
      sum.textContent = "Кадр: " + total + " Б = 14 + 20 + " + (S.tcp ? 32 : 8) + " + " + data + "\nЗаголовки: " + (total - data) + " Б, корисні дані: " + data + " Б (" + Math.floor(data * 100 / total) + "% кадру)\n" +
        (S.tcp ? "Той самий пакет по UDP: " + other + " Б замість " + total + " Б" : "Той самий пакет по TCP: " + other + " Б (" + Math.floor(data * 100 / other) + "% корисних)") +
        "\n+ на дроті ще 4 Б FCS, преамбула 8 Б і пауза між кадрами";
      sum.style.whiteSpace = "pre-wrap";
      var sel = L.filter(function (l) { return l.k === S.sel; })[0] || L[3];
      detail.innerHTML = "";
      detail.appendChild(h("h4", {}, sel.n + (sel.k === "mav" ? ": повідомлення " + sel.size + " Б (10 заголовок + " + m[2] + " даних + 2 CRC)" : ": заголовок " + sel.size + " Б")));
      var tb = h("tbody", {});
      sel.f.forEach(function (f) { tb.appendChild(h("tr", {}, h("td", {}, f[0]), h("td", { class: "m" }, f[1] + " Б"), h("td", {}, f[2]))); });
      detail.appendChild(h("div", { style: "overflow-x:auto" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "поле"), h("th", {}, "розмір"), h("th", {}, "у нашому пакеті"))), tb)));
      if (sel.k === "ip" || sel.k === "l4") detail.appendChild(h("p", { class: "w-hint" }, "Багатобайтові поля IP/TCP/UDP — big-endian (мережевий порядок), тому в C порти пишуть через htons()."));
      if (!keepPath && pstep >= 0) { pstep = -1; drawPath(); }
    }
    draw(); drawPath();
  });
})();
