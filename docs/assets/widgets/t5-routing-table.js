/* Тема 5, урок 5: longest prefix match (таблиця з code/lesson05/example.c), шлях пакета
 * станція — роутер — борт з TTL (лабораторна lab_router.sh) і таблиця NAT (схема з розділу «NAT»). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-routing-table";
  var CSS =
    ".wid-t5-routing-table .rt-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}" +
    ".wid-t5-routing-table table{border-collapse:collapse;font:13px/1.45 var(--mono);width:100%}" +
    ".wid-t5-routing-table th{text-align:left;background:var(--surface-2);padding:4px 6px;font-weight:600}" +
    ".wid-t5-routing-table td{padding:4px 6px;border-top:1px solid var(--line);white-space:nowrap}" +
    ".wid-t5-routing-table tr.m td{background:var(--accent-soft)}" +
    ".wid-t5-routing-table tr.win td{background:var(--good-soft);color:var(--good);font-weight:700}" +
    ".wid-t5-routing-table tr.no td{color:var(--muted)}" +
    ".wid-t5-routing-table tr.off td{text-decoration:line-through;color:var(--muted)}" +
    ".wid-t5-routing-table tr.pend td{opacity:.45}" +
    ".wid-t5-routing-table .rt-scroll{overflow-x:auto;border:1px solid var(--line);border-radius:8px}" +
    ".wid-t5-routing-table .rt-res{margin-top:8px;font:14px var(--mono);overflow-wrap:anywhere}" +
    ".wid-t5-routing-table .rt-topo{display:flex;flex-wrap:wrap;align-items:stretch;gap:6px;margin:8px 0}" +
    ".wid-t5-routing-table .rt-node{border:2px solid var(--line);border-radius:10px;padding:6px 8px;font:12.5px/1.45 var(--mono);flex:1 1 150px;min-width:0;background:var(--bg)}" +
    ".wid-t5-routing-table .rt-node b{font-family:var(--font);font-size:14px}" +
    ".wid-t5-routing-table .rt-node.hit{border-color:var(--accent);background:var(--accent-soft)}" +
    ".wid-t5-routing-table .rt-node.drop{border-color:var(--bad);background:var(--bad-soft)}" +
    ".wid-t5-routing-table .rt-node div{overflow-wrap:anywhere}" +
    ".wid-t5-routing-table .rt-term{background:var(--term-bg);color:var(--term-text);font:13px/1.5 var(--mono);border-radius:10px;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere;min-height:60px}" +
    ".wid-t5-routing-table ol.rt-hops{font-size:14px;padding-left:22px}" +
    ".wid-t5-routing-table ol.rt-hops li{margin:3px 0}";

  function ipn(t) {
    var m = /^\s*(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\s*$/.exec(t);
    if (!m) return null;
    var r = 0;
    for (var i = 1; i <= 4; i++) { if (+m[i] > 255) return null; r = r * 256 + +m[i]; }
    return r;
  }
  function maskOf(p) { return p === 0 ? 0 : (0xFFFFFFFF << (32 - p)) >>> 0; }
  function dot(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join("."); }
  function R(name, net, p, via, dev) { return { name: name, net: ipn(net), p: p, via: via, dev: dev }; }
  // Таблиця з example.c
  var TABLE = [
    R("default", "0.0.0.0", 0, "203.0.113.1", "wan0"),
    R("192.168.1.0/24", "192.168.1.0", 24, "", "lan0"),
    R("10.20.0.0/16", "10.20.0.0", 16, "192.168.1.254", "lan0"),
    R("10.20.7.0/24", "10.20.7.0", 24, "192.168.1.253", "lan0"),
    R("10.20.7.5/32", "10.20.7.5", 32, "", "test0")
  ];
  var TARGETS = ["192.168.1.37", "10.20.3.9", "10.20.7.9", "10.20.7.5", "8.8.8.8"];
  function lpm(table, ip, on) {
    var best = null;
    table.forEach(function (r, i) {
      if (on && !on[i]) return;
      if (((ip & maskOf(r.p)) >>> 0) === r.net && (best === null || r.p > best.p)) best = r;
    });
    return best;
  }
  function verdict(ipText, r) {
    if (!r) return ipText + " -> маршруту немає: Network is unreachable";
    return ipText + " -> маршрут " + r.name + " (/" + r.p + "): " + (r.via ? "через " + r.via + " у " + r.dev : "напряму у " + r.dev);
  }

  // ---------- Частина 1: LPM ----------
  function partLpm(root) {
    var on = TABLE.map(function () { return true; });
    var step = 99;
    root.appendChild(h("p", { class: "w-hint" }, "Таблиця роутера наземного пункту з example.c. Введи IP призначення: для кожного маршруту перевіряємо ip & mask == мережа, з тих, що збіглися, перемагає найдовший префікс. Прапорцем можна «вимкнути» маршрут."));
    var inp = h("input", { type: "text", id: ID + "-dst", value: "10.20.7.9", spellcheck: "false", autocomplete: "off", style: "width:11em" });
    root.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-dst" }, "IP призначення:"), inp,
      h("button", { type: "button", class: "btn", onclick: function () { step = 0; draw(); } }, "Покроково"),
      h("button", { type: "button", class: "btn primary", "data-act": "step", onclick: function () { if (step >= TABLE.length) step = 0; step++; draw(); } }, "Крок ▶"),
      h("button", { type: "button", class: "btn", onclick: function () { step = 99; draw(); } }, "Усі одразу")));
    var ex = h("div", { class: "w-row" }, h("span", { class: "w-hint" }, "Адреси з example.c:"));
    TARGETS.forEach(function (t) { ex.appendChild(h("button", { type: "button", class: "btn", onclick: function () { inp.value = t; step = 99; draw(); } }, t)); });
    root.appendChild(ex);
    var tb = h("tbody", {});
    root.appendChild(h("div", { class: "rt-scroll" }, h("table", {}, h("thead", {}, h("tr", {},
      ["увімк.", "маршрут", "префікс", "ip & mask", "збіг?", "next hop / dev"].map(function (x) { return h("th", {}, x); }))), tb)));
    var res = h("div", { class: "rt-res", role: "status" });
    root.appendChild(res);
    root.appendChild(h("p", { class: "w-hint" }, "Останній рядок — у форматі виводу example.c. Метрика вирішувала б лише між маршрутами з однаковим префіксом."));
    function draw() {
      var ip = ipn(inp.value);
      tb.innerHTML = "";
      if (ip === null) { res.className = "rt-res w-bad"; res.textContent = "Формат IP: a.b.c.d (0…255)"; return; }
      var shown = Math.min(step, TABLE.length), cand = null;
      TABLE.forEach(function (r, i) {
        var and = (ip & maskOf(r.p)) >>> 0, m = and === r.net, pend = i >= shown;
        if (!pend && on[i] && m && (cand === null || r.p > cand.p)) cand = r;
        var cb = h("input", { type: "checkbox", "aria-label": "маршрут " + r.name + " увімкнено" });
        cb.checked = on[i];
        cb.addEventListener("change", function () { on[i] = cb.checked; draw(); });
        tb.appendChild(h("tr", { "data-r": r.name, class: pend ? "pend" : !on[i] ? "off" : m ? "m" : "no" },
          h("td", {}, cb), h("td", {}, r.name), h("td", {}, "/" + r.p),
          h("td", {}, pend ? "?" : dot(and) + (m ? " == " : " != ") + dot(r.net)), h("td", {}, pend ? "" : !on[i] ? "вимк." : m ? "так" : "ні"),
          h("td", {}, (r.via ? "via " + r.via + " " : "") + "dev " + r.dev)));
      });
      var best = shown >= TABLE.length ? lpm(TABLE, ip, on) : cand;
      if (best) Array.prototype.forEach.call(tb.children, function (tr) { if (tr.dataset.r === best.name) tr.className = "win"; });
      res.className = "rt-res" + (shown >= TABLE.length ? (best ? " w-ok" : " w-bad") : "");
      res.textContent = shown >= TABLE.length ? verdict(dot(ip), best)
        : "Перевірено " + shown + " з " + TABLE.length + (cand ? "; поки що найкращий: " + cand.name + " (/" + cand.p + ")" : "; збігів поки немає");
    }
    inp.addEventListener("input", function () { step = 99; draw(); });
    draw();
  }

  // ---------- Частина 2: станція — роутер — борт ----------
  function partLab(root) {
    var S = { routes: false, fwd: false };
    root.appendChild(h("p", { class: "w-hint" }, "Лабораторна з уроку: gcs 192.168.1.10 — rtr (.1 і 10.20.0.1) — uav 10.20.0.5. Вмикай кроки lab_router.sh і пінгуй борт. Дивись, де губиться пакет і як зменшується TTL."));
    var cbR = h("input", { type: "checkbox", id: ID + "-routes" }), cbF = h("input", { type: "checkbox", id: ID + "-fwd" });
    root.appendChild(h("div", { class: "w-row" },
      h("label", {}, cbR, " ./lab_router.sh routes (default на gcs і uav)"),
      h("label", {}, cbF, " ./lab_router.sh forward (ip_forward=1 на rtr)")));
    root.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", onclick: function () { ping(); } }, "ping -c 1 10.20.0.5"),
      h("button", { type: "button", class: "btn", onclick: function () { trace(); } }, "traceroute -n 10.20.0.5")));
    var topo = h("div", { class: "rt-topo" });
    var hops = h("ol", { class: "rt-hops" });
    var term = h("div", { class: "rt-term", role: "status" }, "$ ");
    root.appendChild(topo); root.appendChild(hops); root.appendChild(term);
    var NODES = {
      gcs: { ip: "192.168.1.10", t: function () { return (S.routes ? [R("default", "0.0.0.0", 0, "192.168.1.1", "eth0")] : []).concat([R("192.168.1.0/24", "192.168.1.0", 24, "", "eth0")]); } },
      rtr: { ip: "192.168.1.1, 10.20.0.1", t: function () { return [R("10.20.0.0/24", "10.20.0.0", 24, "", "eth-uav"), R("192.168.1.0/24", "192.168.1.0", 24, "", "eth-gcs")]; } },
      uav: { ip: "10.20.0.5", t: function () { return (S.routes ? [R("default", "0.0.0.0", 0, "10.20.0.1", "eth0")] : []).concat([R("10.20.0.0/24", "10.20.0.0", 24, "", "eth0")]); } }
    };
    function drawTopo(hit, drop) {
      topo.innerHTML = "";
      ["gcs", "rtr", "uav"].forEach(function (n) {
        var box = h("div", { class: "rt-node" + (drop === n ? " drop" : hit.indexOf(n) >= 0 ? " hit" : ""), "data-n": n }, h("b", {}, n), h("div", {}, NODES[n].ip));
        NODES[n].t().forEach(function (r) { box.appendChild(h("div", {}, (r.p === 0 ? "default" : r.name) + (r.via ? " via " + r.via : "") + " dev " + r.dev)); });
        if (n === "rtr") box.appendChild(h("div", { style: "color:var(--" + (S.fwd ? "good" : "bad") + ")" }, "ip_forward = " + (S.fwd ? 1 : 0)));
        topo.appendChild(box);
      });
    }
    // Шлях запиту gcs → uav і відповіді uav → gcs
    function simulate() {
      var steps = [], dst = ipn("10.20.0.5");
      var r1 = lpm(NODES.gcs.t(), dst);
      if (!r1) { steps.push("gcs: маршруту до 10.20.0.5 немає (лише 192.168.1.0/24) — ядро відмовляє одразу"); return { steps: steps, res: "unreach", drop: "gcs", hit: [] }; }
      steps.push("gcs: збіг " + (r1.p === 0 ? "default" : r1.name) + " → next hop 192.168.1.1, TTL = 64");
      if (!S.fwd) { steps.push("rtr: пакет не для мене, а ip_forward = 0 — тихо відкидаю"); return { steps: steps, res: "loss", drop: "rtr", hit: ["gcs"] }; }
      steps.push("rtr: збіг 10.20.0.0/24 dev eth-uav (напряму); TTL 64 − 1 = 63 → пересилаю");
      steps.push("uav: пакет мені, TTL = 63. Відповідаю на 192.168.1.10 з TTL = 64");
      var r3 = lpm(NODES.uav.t(), ipn("192.168.1.10"));
      if (!r3) { steps.push("uav: зворотного маршруту до 192.168.1.10 немає — відповідь не відправлено"); return { steps: steps, res: "loss", drop: "uav", hit: ["gcs", "rtr"] }; }
      steps.push("uav: збіг default → via 10.20.0.1");
      steps.push("rtr: збіг 192.168.1.0/24 dev eth-gcs; TTL 64 − 1 = 63");
      steps.push("gcs: відповідь отримано, у ній ttl=63 — рівно один роутер на шляху");
      return { steps: steps, res: "ok", hit: ["gcs", "rtr", "uav"] };
    }
    function show(sim) {
      drawTopo(sim.hit, sim.drop);
      hops.innerHTML = "";
      sim.steps.forEach(function (s) { hops.appendChild(h("li", {}, s)); });
    }
    function ping() {
      var sim = simulate(); show(sim);
      term.textContent = "$ sudo ip netns exec gcs ping -c 1 10.20.0.5\n" + (sim.res === "unreach" ? "ping: connect: Network is unreachable"
        : "PING 10.20.0.5 (10.20.0.5) 56(84) bytes of data.\n" + (sim.res === "ok" ? "64 bytes from 10.20.0.5: icmp_seq=1 ttl=63 time=0.048 ms\n\n--- 10.20.0.5 ping statistics ---\n1 packets transmitted, 1 received, 0% packet loss"
          : "\n--- 10.20.0.5 ping statistics ---\n1 packets transmitted, 0 received, 100% packet loss"));
    }
    function trace() {
      var sim = simulate(); show(sim);
      var out = "$ sudo ip netns exec gcs traceroute -n 10.20.0.5\n";
      if (sim.res === "unreach") out += "connect: Network is unreachable   (точний текст залежить від версії traceroute)";
      else {
        out += "traceroute to 10.20.0.5 (10.20.0.5), 30 hops max, 60 byte packets\n";
        out += S.fwd ? " 1  192.168.1.1  0.052 ms  0.003 ms  0.002 ms\n 2  10.20.0.5  0.006 ms  0.002 ms  0.002 ms"
          : " 1  * * *\n 2  * * *\n 3  * * *\n ...";
        out += S.fwd ? "\n\n(пробник з TTL=1 «помирає» на rtr — той відповідає Time exceeded і так видає себе; TTL=2 доходить до борту)"
          : "\n\n(з ip_forward = 0 rtr мовчки відкидає чужі пакети, ще до перевірки TTL, — навіть Time exceeded не шле)";
      }
      term.textContent = out;
    }
    cbR.addEventListener("change", function () { S.routes = cbR.checked; drawTopo([], null); hops.innerHTML = ""; term.textContent = "$ "; });
    cbF.addEventListener("change", function () { S.fwd = cbF.checked; drawTopo([], null); hops.innerHTML = ""; term.textContent = "$ "; });
    drawTopo([], null);
  }

  // ---------- Частина 3: NAT ----------
  function partNat(root) {
    var PUB = "203.0.113.7", SRV = "198.51.100.20:5760";
    var table = [], next = 40000;
    root.appendChild(h("p", { class: "w-hint" }, "Роутер з NAT (схема з уроку): приватні адреси підміняються на публічну " + PUB + " з новим портом. Відповідь повертається за записом у таблиці; ззовні без запису — нікуди."));
    var tb = h("tbody", {});
    var log = h("div", { class: "rt-term", role: "status" }, "");
    var hosts = [["ноутбук", "192.168.1.37:51000"], ["Pi на борту", "192.168.1.50:51000"]];
    var row = h("div", { class: "w-row" });
    hosts.forEach(function (x) {
      row.appendChild(h("button", { type: "button", class: "btn primary", onclick: function () { out(x); } }, x[0] + " → сервер"));
    });
    root.appendChild(row);
    var row2 = h("div", { class: "w-row" });
    root.appendChild(row2);
    root.appendChild(h("div", { class: "rt-scroll" }, h("table", {}, h("thead", {}, h("tr", {}, ["публічна (роутер)", "↔", "приватна (всередині)"].map(function (x) { return h("th", {}, x); }))), tb)));
    root.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn", onclick: function () { table = []; next = 40000; draw(); log.textContent = "Таблицю NAT очищено (записи старіють і самі)."; } }, "Очистити таблицю")));
    root.appendChild(log);
    function draw() {
      tb.innerHTML = "";
      if (!table.length) tb.appendChild(h("tr", {}, h("td", { colspan: "3", class: "w-hint" }, "порожньо")));
      table.forEach(function (e) { tb.appendChild(h("tr", {}, h("td", {}, PUB + ":" + e.pub), h("td", {}, "↔"), h("td", {}, e.priv))); });
      row2.innerHTML = "";
      table.forEach(function (e) {
        row2.appendChild(h("button", { type: "button", class: "btn", onclick: function () { back(e.pub); } }, "відповідь на :" + e.pub));
      });
      row2.appendChild(h("button", { type: "button", class: "btn bad", onclick: function () { back(next + 5); } }, "ззовні на :" + (next + 5)));
    }
    function out(x) {
      var e = table.filter(function (t) { return t.priv === x[1]; })[0];
      var isNew = !e;
      if (!e) { e = { pub: next++, priv: x[1] }; table.push(e); }
      draw();
      log.textContent = x[0] + ": " + x[1] + " → " + SRV + "\nроутер: src " + x[1] + " ⇒ " + PUB + ":" + e.pub + (isNew ? "  (новий запис)" : "  (запис уже є)") +
        "\nв інтернет іде: " + PUB + ":" + e.pub + " → " + SRV;
    }
    function back(port) {
      var e = table.filter(function (t) { return t.pub === port; })[0];
      log.textContent = "прийшло: " + SRV + " → " + PUB + ":" + port + "\n" + (e
        ? "роутер: запис знайдено, dst ⇒ " + e.priv + " — пакет доставлено"
        : "роутер: у таблиці NAT немає :" + port + " — пакет відкинуто. Тому борт за NAT сам підключається до сервера (або VPN).");
      log.style.color = e ? "" : "var(--bad)";
    }
    draw();
  }

  EDC.register(ID, "таблиця маршрутизації, TTL і NAT", function (body) {
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    var tabs = h("div", { class: "rt-tabs", role: "tablist" });
    var panes = [], names = ["Longest prefix match", "Станція — роутер — борт", "NAT"], fns = [partLpm, partLab, partNat];
    var st = EDC.store(ID, { tab: 0 });
    wrap.appendChild(tabs);
    names.forEach(function (n, i) {
      var p = h("div", { role: "tabpanel", "data-pane": i });
      fns[i](p);
      panes.push(p);
      wrap.appendChild(p);
      tabs.appendChild(h("button", { type: "button", class: "btn", role: "tab", "data-tab": i, onclick: function () { sel(i); } }, n));
    });
    function sel(i) {
      st.set({ tab: i });
      panes.forEach(function (p, k) { p.hidden = k !== i; });
      Array.prototype.forEach.call(tabs.children, function (b, k) { b.setAttribute("aria-selected", k === i ? "true" : "false"); b.className = "btn" + (k === i ? " primary" : ""); });
    }
    sel(st.get().tab || 0);
  });
})();
