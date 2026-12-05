/* Тема 5, урок 4: комутатор, що вчиться (MAC-таблиця), VLAN access/trunk і тег 802.1Q.
 * Логіка switch_receive() як у code/lesson04/example.c: вчимося (vlan, src) → порт; відомий dst — тільки туди
 * (той самий порт — відкинути); невідомий або broadcast — усім портам цього VLAN, крім вхідного. */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-switch-vlan";
  var BC = "ff:ff:ff:ff:ff:ff";
  var CSS =
    ".wid-t5-switch-vlan .sw-ports{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:8px 0}" +
    "@media (max-width:560px){.wid-t5-switch-vlan .sw-ports{grid-template-columns:repeat(2,minmax(0,1fr))}}" +
    ".wid-t5-switch-vlan .sw-port{border:2px solid var(--line);border-radius:10px;padding:6px 8px;font-size:13px;background:var(--bg);transition:background .25s,border-color .25s}" +
    ".wid-t5-switch-vlan .sw-port b{display:block;font-size:13px}" +
    ".wid-t5-switch-vlan .sw-port .mac{font:11.5px var(--mono);color:var(--muted);overflow-wrap:anywhere}" +
    ".wid-t5-switch-vlan .sw-port select{font-size:13px;padding:2px 4px;margin-top:4px;max-width:100%}" +
    ".wid-t5-switch-vlan .sw-port.v10{border-left:6px solid var(--accent)}" +
    ".wid-t5-switch-vlan .sw-port.v20{border-left:6px solid var(--warn)}" +
    ".wid-t5-switch-vlan .sw-port.v99{border-left:6px solid var(--muted)}" +
    ".wid-t5-switch-vlan .sw-port.trunk{border-left:6px double var(--text)}" +
    ".wid-t5-switch-vlan .sw-port.in{border-color:var(--text);background:var(--surface-2)}" +
    ".wid-t5-switch-vlan .sw-port.out{border-color:var(--good);background:var(--good-soft)}" +
    ".wid-t5-switch-vlan .sw-port .st{font-size:12px;font-weight:700;min-height:1.3em}" +
    ".wid-t5-switch-vlan .sw-port.out .st{color:var(--good)}" +
    ".wid-t5-switch-vlan .sw-port.off{opacity:.5}" +
    ".wid-t5-switch-vlan .sw-log{background:var(--term-bg);color:var(--term-text);font:13px/1.5 var(--mono);border-radius:10px;padding:10px 12px;white-space:pre-wrap;min-height:48px;overflow-wrap:anywhere}" +
    ".wid-t5-switch-vlan table{border-collapse:collapse;font:13px var(--mono)}" +
    ".wid-t5-switch-vlan th,.wid-t5-switch-vlan td{padding:3px 10px;border-bottom:1px solid var(--line);text-align:left}" +
    ".wid-t5-switch-vlan tr.new td{background:var(--good-soft)}" +
    ".wid-t5-switch-vlan .sw-cols{display:flex;flex-wrap:wrap;gap:16px;margin-top:10px}" +
    ".wid-t5-switch-vlan .sw-cols>div{flex:1 1 260px;min-width:0}" +
    ".wid-t5-switch-vlan .sw-frame{display:flex;flex-wrap:wrap;gap:2px;font:12px var(--mono);margin:4px 0}" +
    ".wid-t5-switch-vlan .sw-frame span{border:1px solid var(--line);border-radius:4px;padding:2px 5px;background:var(--bg)}" +
    ".wid-t5-switch-vlan .sw-frame span.tag{background:var(--warn-soft);border-color:var(--warn);font-weight:700}" +
    ".wid-t5-switch-vlan h4{margin:6px 0;font-size:15px}";

  var HOSTS = [
    { n: "станція", mac: "02:00:00:00:00:01", port: 1 },
    { n: "контролер", mac: "02:00:00:00:00:02", port: 2 },
    { n: "камера", mac: "02:00:00:00:00:03", port: 3 },
    { n: "відеоприймач", mac: "02:00:00:00:00:04", port: 4 },
    { n: "модем-станція", mac: "02:00:00:00:00:05", port: 6, vlan: 10 },
    { n: "відеозапис", mac: "02:00:00:00:00:06", port: 6, vlan: 20 }
  ];
  var DEF_VLAN = { 1: 10, 2: 10, 3: 20, 4: 20, 5: 10 };
  var TRUNK = { allowed: [10, 20], native: 99 };
  var SCEN = [
    ["станція -> контролер (перший кадр)", 0, 1], ["контролер -> станція (відповідь)", 1, 0], ["станція -> контролер (знову)", 0, 1],
    ["камера -> broadcast (ARP)", 2, -1], ["відеоприймач -> камера", 3, 2], ["станція -> камера (інший VLAN!)", 0, 2]
  ];
  function hx4(v) { return "0x" + ("000" + v.toString(16).toUpperCase()).slice(-4); }

  EDC.register(ID, "комутатор: MAC-таблиця і VLAN", function (body) {
    var S = { vlan: JSON.parse(JSON.stringify(DEF_VLAN)), trunk: false, table: [], log: [] };
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" },
      "Порти 1–5 як у example.c (порт 5 — вільний у VLAN 10). Вибери, хто кому шле, і натисни «Надіслати». Перший кадр до невідомого MAC розсилається (flooding), далі комутатор шле точно. VLAN портів можна міняти."));

    var portsBox = h("div", { class: "sw-ports" });
    wrap.appendChild(portsBox);
    var trunkCb = h("input", { type: "checkbox", id: ID + "-trunk" });
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-trunk" }, trunkCb,
      " підключити порт 6 — trunk до радіомодема (allowed vlan 10,20; native vlan 99), за ним ще два пристрої")));

    var srcSel = h("select", { id: ID + "-src" }), dstSel = h("select", { id: ID + "-dst" });
    wrap.appendChild(h("div", { class: "w-row" },
      h("label", { for: ID + "-src" }, "Від:"), srcSel, h("label", { for: ID + "-dst" }, "кому:"), dstSel,
      h("button", { type: "button", class: "btn primary", onclick: function () { send(+srcSel.value, +dstSel.value); } }, "Надіслати кадр")));
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", onclick: scenario }, "Сценарій з example.c"),
      h("button", { type: "button", class: "btn", onclick: function () { S.table = []; S.log = []; paint([], null); } }, "Очистити MAC-таблицю"),
      h("button", { type: "button", class: "btn", onclick: function () { S.vlan = JSON.parse(JSON.stringify(DEF_VLAN)); S.table = []; S.log = []; buildPorts(); paint([], null); } }, "Як на початку")));
    var log = h("div", { class: "sw-log", role: "status", "aria-live": "polite" });
    wrap.appendChild(log);
    var tblBody = h("tbody", {});
    var frameBox = h("div", {});
    wrap.appendChild(h("div", { class: "sw-cols" },
      h("div", {}, h("h4", {}, "MAC-таблиця (show mac address-table)"), h("div", { style: "overflow-x:auto" }, h("table", {},
        h("thead", {}, h("tr", {}, h("th", {}, "VLAN"), h("th", {}, "MAC"), h("th", {}, "порт"))), tblBody))),
      h("div", {}, h("h4", {}, "Як виглядає кадр на виході"), frameBox)));

    var portEls = {};
    function hostsOn(port) { return HOSTS.filter(function (x) { return x.port === port; }); }
    function buildPorts() {
      portsBox.innerHTML = ""; portEls = {};
      for (var p = 1; p <= 6; p++) {
        (function (p) {
          var el = h("div", { class: "sw-port", "data-port": p });
          el.appendChild(h("b", {}, "порт " + p + (p === 6 ? " · trunk" : "")));
          var hs = hostsOn(p);
          if (!hs.length) el.appendChild(h("div", { class: "mac" }, "вільний"));
          hs.forEach(function (x) { el.appendChild(h("div", {}, x.n + (p === 6 ? " (VLAN " + x.vlan + ")" : ""))); el.appendChild(h("div", { class: "mac" }, x.mac)); });
          if (p <= 5) {
            var sel = h("select", { "aria-label": "VLAN порту " + p }, [10, 20, 99].map(function (v) { return h("option", { value: v }, "VLAN " + v); }));
            sel.value = String(S.vlan[p]);
            sel.addEventListener("change", function () { S.vlan[p] = +sel.value; S.table = S.table.filter(function (e) { return e.port !== p; }); paint([], null); });
            el.appendChild(h("div", { class: "mac" }, "access"));
            el.appendChild(sel);
          } else el.appendChild(h("div", { class: "mac" }, "allowed 10,20 · native 99"));
          el.appendChild(h("div", { class: "st" }));
          portEls[p] = el;
          portsBox.appendChild(el);
        })(p);
      }
      fillSelects();
    }
    function fillSelects() {
      var sv = srcSel.value, dv = dstSel.value;
      srcSel.innerHTML = ""; dstSel.innerHTML = "";
      HOSTS.forEach(function (x, i) {
        if (x.port === 6 && !S.trunk) return;
        srcSel.appendChild(h("option", { value: i }, x.n));
        dstSel.appendChild(h("option", { value: i }, x.n));
      });
      dstSel.appendChild(h("option", { value: -1 }, "broadcast ff:ff:ff:ff:ff:ff"));
      if (sv && srcSel.querySelector('option[value="' + sv + '"]')) srcSel.value = sv;
      dstSel.value = dv && dstSel.querySelector('option[value="' + dv + '"]') ? dv : "1";
    }
    function portVlanOk(p, v) { return p === 6 ? S.trunk && TRUNK.allowed.indexOf(v) >= 0 : S.vlan[p] === v; }
    // Повертає { vlan, out: [порти], learned: bool }
    function receive(inPort, srcMac, dstMac, vlan) {
      var e = S.table.filter(function (x) { return x.vlan === vlan && x.mac === srcMac; })[0], learned = false;
      if (!e) { e = { vlan: vlan, mac: srcMac, port: inPort }; S.table.push(e); learned = true; }
      else if (e.port !== inPort) { e.port = inPort; learned = true; }
      e.fresh = learned;
      var known = dstMac !== BC && S.table.filter(function (x) { return x.vlan === vlan && x.mac === dstMac; })[0];
      if (known) return { out: known.port === inPort ? [] : [known.port], flood: false, same: known.port === inPort };
      var out = [];
      for (var p = 1; p <= 6; p++) if (p !== inPort && portVlanOk(p, vlan)) out.push(p);
      return { out: out, flood: true };
    }
    function send(si, di, label) {
      var src = HOSTS[si], dst = di < 0 ? null : HOSTS[di];
      var inPort = src.port, vlan = inPort === 6 ? src.vlan : S.vlan[inPort];
      S.table.forEach(function (e) { e.fresh = false; });
      var r = receive(inPort, src.mac, dst ? dst.mac : BC, vlan);
      var what = label || (src.n + " -> " + (dst ? dst.n : "broadcast"));
      var line = what + " (порт " + inPort + ") -> " + (r.out.length ? r.out.join(", ") : "нікуди");
      var why = r.same ? "адресат за тим самим портом — кадр відкинуто" : r.flood ? (dst ? "MAC " + dst.mac + " у VLAN " + vlan + " невідомий — flooding у порти VLAN " + vlan : "broadcast — усім портам VLAN " + vlan) : "MAC відомий — тільки в порт " + r.out[0];
      S.log.push(line + "\n   ↳ " + why);
      if (S.log.length > 8) S.log.shift();
      paint(r.out, inPort, { src: src, dst: dst, vlan: vlan });
      return line;
    }
    function scenario() {
      S.vlan = JSON.parse(JSON.stringify(DEF_VLAN)); S.table = []; S.log = [];
      trunkCb.checked = false; S.trunk = false;
      buildPorts();
      SCEN.forEach(function (x) { send(x[1], x[2], x[0]); });
    }
    function paint(out, inPort, fr) {
      for (var p = 1; p <= 6; p++) {
        var el = portEls[p], v = p === 6 ? 0 : S.vlan[p];
        el.className = "sw-port " + (p === 6 ? "trunk" : "v" + v) + (p === 6 && !S.trunk ? " off" : "") + (p === inPort ? " in" : "") + (out.indexOf(p) >= 0 ? " out" : "");
        var st = el.querySelector(".st"), txt = "";
        if (p === inPort) txt = "→ вхід";
        else if (out.indexOf(p) >= 0 && fr) {
          var got = hostsOn(p).filter(function (x) { return (p !== 6 || x.vlan === fr.vlan); });
          var mine = got.filter(function (x) { return !fr.dst || x === fr.dst; });
          txt = p === 6 ? "тег VID " + fr.vlan : mine.length ? "✓ " + mine[0].n + " прийняв" : got.length ? "відкинув (MAC не його)" : "кадр у порожній порт";
        }
        st.textContent = txt;
      }
      log.textContent = S.log.join("\n") || "Кадрів ще не було.";
      tblBody.innerHTML = "";
      var rows = S.table.slice().sort(function (a, b) { return a.vlan - b.vlan || (a.mac < b.mac ? -1 : 1); });
      if (!rows.length) tblBody.appendChild(h("tr", {}, h("td", { colspan: "3", class: "w-hint" }, "порожня — комутатор ще нічого не знає")));
      rows.forEach(function (e) { tblBody.appendChild(h("tr", { class: e.fresh ? "new" : "" }, h("td", {}, String(e.vlan)), h("td", {}, e.mac), h("td", {}, String(e.port)))); });
      frameBox.innerHTML = "";
      if (!fr) { frameBox.appendChild(h("p", { class: "w-hint" }, "Надішли кадр.")); return; }
      var d = fr.dst ? fr.dst.mac : BC;
      function frame(tagged) {
        var parts = [h("span", {}, "куди " + d), h("span", {}, "звідки " + fr.src.mac)];
        if (tagged) parts.push(h("span", { class: "tag" }, "TPID 0x8100"), h("span", { class: "tag" }, "TCI " + hx4(fr.vlan) + " (PCP 0, DEI 0, VID " + fr.vlan + ")"));
        parts.push(h("span", {}, "EtherType " + (fr.dst ? "0x0800" : "0x0806 (ARP)")), h("span", {}, "дані…"), h("span", {}, "FCS"));
        return h("div", { class: "sw-frame" }, parts);
      }
      var acc = out.filter(function (p) { return p !== 6; });
      if (acc.length || fr.src.port !== 6) {
        frameBox.appendChild(h("div", { class: "w-hint" }, "Access-порт" + (acc.length ? "и " + acc.join(", ") : "") + ": без тегу (пристрій нічого не знає про VLAN)"));
        frameBox.appendChild(frame(false));
      }
      if (out.indexOf(6) >= 0 || fr.src.port === 6) {
        var native = fr.vlan === TRUNK.native;
        frameBox.appendChild(h("div", { class: "w-hint" }, "Trunk, порт 6: " + (native ? "native VLAN 99 — без тегу" : "вставлено тег 802.1Q, +4 байти") + (fr.src.port === 6 ? " (кадр прийшов з trunk)" : "")));
        frameBox.appendChild(frame(!native));
      }
    }
    trunkCb.addEventListener("change", function () {
      S.trunk = trunkCb.checked;
      if (!S.trunk) S.table = S.table.filter(function (e) { return e.port !== 6; });
      fillSelects(); paint([], null);
    });
    buildPorts();
    paint([], null);
  });
})();
