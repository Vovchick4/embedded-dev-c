/* Тема 5, урок 3: калькулятор IPv4-підмережі. Логіка повторює code/lesson03 (example.c і вправи 2–6):
 * mask = prefix ? 0xFFFFFFFF << (32 - prefix) : 0; network = ip & mask; broadcast = network | ~mask;
 * hosts = 2^(32-prefix) - 2, для /31 — 2, для /32 — 1 (first/last — краї блоку). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-subnet-calc";
  var CSS =
    ".wid-t5-subnet-calc .sc-in{width:14em;max-width:100%}" +
    ".wid-t5-subnet-calc .sc-tbl{border-collapse:collapse;font-size:14px;width:100%}" +
    ".wid-t5-subnet-calc .sc-tbl td{padding:4px 8px;border-bottom:1px solid var(--line);vertical-align:top}" +
    ".wid-t5-subnet-calc .sc-tbl td:first-child{color:var(--muted);white-space:nowrap}" +
    ".wid-t5-subnet-calc .sc-tbl .v{font-family:var(--mono);font-weight:600}" +
    ".wid-t5-subnet-calc .sc-tbl .c{font-family:var(--mono);font-size:12px;font-weight:400;color:var(--muted);overflow-wrap:anywhere}" +
    "@media (max-width:520px){.wid-t5-subnet-calc .sc-bin{font-size:11px}}" +
    ".wid-t5-subnet-calc .sc-bin{font:13px/1.7 var(--mono);background:var(--code-bg);border-radius:10px;padding:10px 12px;overflow-x:auto}" +
    ".wid-t5-subnet-calc .sc-bin .r{white-space:pre;display:block}" +
    ".wid-t5-subnet-calc .sc-bin .n{color:var(--accent-text);background:var(--accent-soft)}" +
    ".wid-t5-subnet-calc .sc-bin .hb{color:var(--warn);background:var(--warn-soft)}" +
    ".wid-t5-subnet-calc .sc-bin .edge{box-shadow:inset -2px 0 0 var(--bad)}" +
    ".wid-t5-subnet-calc .sc-bin .lab{color:var(--muted)}" +
    ".wid-t5-subnet-calc .sc-legend span{display:inline-block;padding:0 6px;border-radius:4px;margin-right:6px;font-size:13px}" +
    ".wid-t5-subnet-calc .sc-box{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-top:12px}" +
    ".wid-t5-subnet-calc .sc-priv li{font-family:var(--mono);font-size:14px;padding:1px 4px;border-radius:4px}" +
    ".wid-t5-subnet-calc .sc-priv li.on{background:var(--accent-soft);color:var(--accent-text);font-weight:700}" +
    ".wid-t5-subnet-calc .sc-scroll{overflow-x:auto}" +
    ".wid-t5-subnet-calc h4{margin:4px 0 6px;font-size:15px}";

  var EXAMPLES = ["192.168.10.37/26", "192.168.1.10/24", "10.20.0.5/29", "172.31.255.254/12", "10.0.0.1/31", "10.0.0.7/32", "0.0.0.0/0"];
  var RANGES = [
    ["10.0.0.0/8", "приватна", 0x0A000000, 8],
    ["172.16.0.0/12", "приватна", 0xAC100000, 12],
    ["192.168.0.0/16", "приватна", 0xC0A80000, 16],
    ["127.0.0.0/8", "loopback («я сам»)", 0x7F000000, 8],
    ["169.254.0.0/16", "link-local (DHCP не відповів!)", 0xA9FE0000, 16]
  ];

  function maskOf(p) { return p === 0 ? 0 : (0xFFFFFFFF << (32 - p)) >>> 0; }
  function dotted(ip) { return [ip >>> 24, (ip >>> 16) & 255, (ip >>> 8) & 255, ip & 255].join("."); }
  function hex(ip) { return "0x" + ("00000000" + (ip >>> 0).toString(16).toUpperCase()).slice(-8); }
  // Як parse_ip з вправи 2: рівно 4 частини, 1–3 цифри, 0..255
  function parseIp(t) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(t);
    if (!m) return null;
    var r = 0;
    for (var i = 1; i <= 4; i++) { var v = +m[i]; if (v > 255) return null; r = r * 256 + v; }
    return r >>> 0;
  }
  function parseCidr(t) {
    var s = t.indexOf("/");
    if (s < 0) return { err: "Немає «/префікса». Приклад: 192.168.10.37/26" };
    var ip = parseIp(t.slice(0, s)), ps = t.slice(s + 1);
    if (ip === null) return { err: "Адреса має бути a.b.c.d, кожне число 0…255" };
    if (!/^\d{1,3}$/.test(ps) || +ps > 32) return { err: "Префікс — ціле число 0…32" };
    return { ip: ip, p: +ps };
  }
  function calc(ip, p) {
    var mask = maskOf(p), net = (ip & mask) >>> 0, bc = (net | ~mask) >>> 0;
    var r = { mask: mask, net: net, bc: bc, size: Math.pow(2, 32 - p) };
    if (p >= 31) { r.first = net; r.last = bc; r.hosts = p === 31 ? 2 : 1; }
    else { r.first = net + 1; r.last = bc - 1; r.hosts = r.size - 2; }
    return r;
  }
  function kind(ip) {
    for (var i = 0; i < RANGES.length; i++) {
      var R = RANGES[i];
      if (((ip & maskOf(R[3])) >>> 0) === R[2]) return i;
    }
    return -1;
  }
  function fmtN(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }

  function binRow(label, val, p, extra) {
    var row = h("span", { class: "r" }, h("span", { class: "lab" }, label));
    for (var bit = 31; bit >= 0; bit--) {
      var i = 31 - bit;
      var cls = i < p ? "n" : "hb";
      if (i === p - 1 && p < 32) cls += " edge";
      row.appendChild(h("span", { class: cls }, ((val >>> bit) & 1) ? "1" : "0"));
      if (bit % 8 === 0 && bit > 0) row.appendChild(document.createTextNode("."));
    }
    row.appendChild(document.createTextNode("  " + dotted(val) + (extra || "")));
    return row;
  }

  EDC.register(ID, "калькулятор IPv4-підмережі", function (body) {
    var st = EDC.store(ID, { cidr: "192.168.10.37/26", other: "192.168.10.70" });
    var cur = st.get();
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" },
      "Введи адресу з префіксом (CIDR) або вибери приклад з уроку. Повзунок змінює префікс — дивись, як рухається межа мережа/хост."));

    var inp = h("input", { type: "text", id: ID + "-cidr", class: "sc-in", value: cur.cidr, spellcheck: "false", autocomplete: "off" });
    var range = h("input", { type: "range", min: "0", max: "32", value: "26", id: ID + "-pref", "aria-label": "Префікс" });
    var rangeLab = h("span", { class: "w-hint" });
    wrap.appendChild(h("div", { class: "w-row" },
      h("label", { for: ID + "-cidr" }, "Адреса/префікс:"), inp,
      h("label", { for: ID + "-pref", class: "w-hint" }, "префікс"), range, rangeLab));
    var exRow = h("div", { class: "w-row" }, h("span", { class: "w-hint" }, "Приклади:"));
    EXAMPLES.forEach(function (e) {
      exRow.appendChild(h("button", { type: "button", class: "btn", "data-ex": e, onclick: function () { inp.value = e; update(); } }, e));
    });
    wrap.appendChild(exRow);
    var msg = h("div", { class: "w-bad", role: "status" });
    wrap.appendChild(msg);

    var out = h("div", {});
    wrap.appendChild(out);

    var cmpBox = h("div", { class: "sc-box" });
    var other = h("input", { type: "text", id: ID + "-other", class: "sc-in", value: cur.other, spellcheck: "false", autocomplete: "off" });
    var cmpRes = h("div", { class: "sc-cmp", role: "status" });
    cmpBox.appendChild(h("h4", {}, "Чи в одній мережі?"));
    cmpBox.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-other" }, "Друга адреса:"), other,
      h("button", { type: "button", class: "btn", onclick: function () { other.value = "192.168.10.20"; update(); } }, ".20"),
      h("button", { type: "button", class: "btn", onclick: function () { other.value = "192.168.10.70"; update(); } }, ".70")));
    cmpBox.appendChild(cmpRes);
    wrap.appendChild(cmpBox);

    var privBox = h("div", { class: "sc-box" });
    var privList = h("ul", { class: "sc-priv" });
    privBox.appendChild(h("h4", {}, "Особливі діапазони"));
    RANGES.forEach(function (R) { privList.appendChild(h("li", {}, R[0] + " — " + R[1])); });
    privBox.appendChild(privList);
    var privRes = h("div", { class: "sc-kind" });
    privBox.appendChild(privRes);
    wrap.appendChild(privBox);

    function update() {
      var text = inp.value.trim();
      var r = parseCidr(text);
      out.innerHTML = "";
      if (r.err) {
        msg.textContent = r.err;
        cmpRes.textContent = ""; privRes.textContent = "";
        return;
      }
      msg.textContent = "";
      range.value = String(r.p);
      rangeLab.textContent = "/" + r.p;
      st.set({ cidr: text, other: other.value.trim() });
      var s = calc(r.ip, r.p);

      var rows = [
        ["маска", dotted(s.mask), "mask = " + (r.p === 0 ? "0  (prefix 0: зсув на 32 — UB, окремий випадок)" : "0xFFFFFFFFu << " + (32 - r.p) + " = " + hex(s.mask))],
        ["адреса мережі", dotted(s.net), "ip & mask = " + hex(s.net)],
        ["broadcast", dotted(s.bc), "network | ~mask = " + hex(s.bc)],
        ["перший хост", dotted(s.first), r.p >= 31 ? "/" + r.p + ": перша адреса блоку" : "network + 1"],
        ["останній хост", dotted(s.last), r.p >= 31 ? "/" + r.p + ": остання адреса блоку" : "broadcast - 1"],
        ["хостів", fmtN(s.hosts), r.p === 31 ? "/31 — канал точка-точка: 2 адреси" : r.p === 32 ? "/32 — одна адреса" : "2^" + (32 - r.p) + " - 2"],
        ["адрес у блоці", fmtN(s.size), "2^(32 - " + r.p + ")"]
      ];
      var tbl = h("table", { class: "sc-tbl" });
      rows.forEach(function (x, i) {
        tbl.appendChild(h("tr", { "data-k": ["mask", "net", "bc", "first", "last", "hosts", "size"][i] },
          h("td", {}, x[0]), h("td", {}, h("div", { class: "v" }, x[1]), h("div", { class: "c" }, x[2]))));
      });
      out.appendChild(h("div", { class: "sc-scroll" }, tbl));

      var p = r.p;
      var bin = h("div", { class: "sc-bin", "aria-label": "Двійкове представлення" },
        binRow("адреса      ", r.ip, p),
        binRow("маска       ", s.mask, p),
        binRow("мережа  (&) ", s.net, p),
        binRow("broadcast   ", s.bc, p));
      out.appendChild(h("h4", { style: "margin-top:12px" }, "Двійково (як друкує example.c)"));
      out.appendChild(bin);
      out.appendChild(h("div", { class: "sc-legend w-row" },
        h("span", { style: "background:var(--accent-soft);color:var(--accent-text)" }, p + " біт мережі"),
        h("span", { style: "background:var(--warn-soft);color:var(--warn)" }, (32 - p) + " біт хоста"),
        h("span", { class: "w-hint" }, "червона риска — межа")));

      var o = parseIp(other.value.trim());
      if (o === null) {
        cmpRes.className = "sc-cmp w-bad";
        cmpRes.textContent = "Друга адреса: формат a.b.c.d";
      } else {
        var same = ((o & s.mask) >>> 0) === s.net;
        cmpRes.className = "sc-cmp";
        cmpRes.innerHTML = "";
        cmpRes.appendChild(h("div", { class: same ? "w-ok" : "w-bad" }, same
          ? dotted(o) + " — та сама мережа: шлемо напряму (MAC дізнаємось через ARP)"
          : dotted(o) + " — інша мережа: шлемо через шлюз"));
        cmpRes.appendChild(h("code", {}, "(" + hex(o) + " & " + hex(s.mask) + ") = " + hex((o & s.mask) >>> 0) +
          (same ? " == " : " != ") + hex(s.net)));
      }
      var k = kind(r.ip);
      Array.prototype.forEach.call(privList.children, function (li, i) { li.className = i === k ? "on" : ""; });
      privRes.textContent = dotted(r.ip) + ": " + (k < 0 ? (r.ip === 0 ? "0.0.0.0 — «усі мої адреси» / «будь-яка мережа»" : "публічна адреса") : RANGES[k][1]) +
        (k >= 0 && k <= 2 ? " — в інтернет напряму не маршрутизується (через NAT)" : "");
    }
    inp.addEventListener("input", update);
    other.addEventListener("input", update);
    range.addEventListener("input", function () {
      var t = inp.value.trim(), s = t.indexOf("/");
      inp.value = (s < 0 ? t : t.slice(0, s)) + "/" + range.value;
      update();
    });
    update();
  });
})();
