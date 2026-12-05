/* Тема 5, урок 7: порядок викликів сокетів UDP і TCP покроково, пакети «на дроті», htons.
 * Номери seq у рукостисканні — зі справжнього запису code/lesson06/sitl_mavlink.pcap. */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-socket-flow";
  var CSS =
    ".wid-t5-socket-flow .sf-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr) minmax(0,1fr);gap:6px;margin:8px 0}" +
    "@media (max-width:620px){.wid-t5-socket-flow .sf-grid{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.wid-t5-socket-flow .sf-wire{grid-column:1/-1;order:3}}" +
    ".wid-t5-socket-flow .sf-side{border:1px solid var(--line);border-radius:10px;padding:6px;min-width:0}" +
    ".wid-t5-socket-flow .sf-side h5{margin:0 0 4px;font-size:13px}" +
    ".wid-t5-socket-flow .sf-side .ln{display:block;font:12px/1.5 var(--mono);padding:1px 4px;border-radius:4px;color:var(--muted);overflow-wrap:anywhere}" +
    ".wid-t5-socket-flow .sf-side .ln.done{color:var(--text)}" +
    ".wid-t5-socket-flow .sf-side .ln.cur{background:var(--accent-soft);color:var(--accent-text);font-weight:700}" +
    ".wid-t5-socket-flow .sf-side .ln.err{background:var(--bad-soft);color:var(--bad);font-weight:700}" +
    ".wid-t5-socket-flow .sf-wire{border:1px dashed var(--line);border-radius:10px;padding:6px;min-height:120px;min-width:0;background:var(--surface-2)}" +
    ".wid-t5-socket-flow .sf-pkt{font:12px var(--mono);padding:3px 6px;margin:3px 0;border-radius:6px;background:var(--surface);border:1px solid var(--line);animation:sf-r .5s ease-out;overflow-wrap:anywhere}" +
    ".wid-t5-socket-flow .sf-pkt.l{text-align:right;animation-name:sf-l}" +
    ".wid-t5-socket-flow .sf-pkt.bad{border-color:var(--bad);color:var(--bad)}" +
    "@keyframes sf-r{from{transform:translateX(-60%);opacity:0}to{transform:none;opacity:1}}" +
    "@keyframes sf-l{from{transform:translateX(60%);opacity:0}to{transform:none;opacity:1}}" +
    "@media (prefers-reduced-motion:reduce){.wid-t5-socket-flow .sf-pkt{animation:none}}" +
    ".wid-t5-socket-flow .sf-note{min-height:2.8em;font-size:14px}" +
    ".wid-t5-socket-flow .sf-bytes{display:flex;flex-wrap:wrap;gap:12px;margin:6px 0}" +
    ".wid-t5-socket-flow .sf-bytes .w-cell{min-width:44px}" +
    ".wid-t5-socket-flow h4{margin:14px 0 4px;font-size:15px}";

  function P(dir, t, bad) { return { dir: dir, t: t, bad: bad }; }
  var FLOWS = {
    udp: {
      L: "відправник (порт від ОС)", R: "приймач :14560",
      steps: [
        ["R", "int sock = socket(AF_INET, SOCK_DGRAM, 0);", "Приймач отримує дескриптор (число, як у файла). SOCK_DGRAM = UDP."],
        ["R", "bind(sock, &addr /* :14560 */, sizeof(addr));", "«Я слухаю порт 14560». Порт у addr записано через htons(14560)."],
        ["R", "recvfrom(sock, buf, ...);   // чекає…", "recvfrom блокує програму, поки не прийде датаграма (тайм-аут — через select)."],
        ["L", "int sock = socket(AF_INET, SOCK_DGRAM, 0);", "Відправнику bind не потрібен: ефемерний порт дасть ОС при першому sendto."],
        ["L", "sendto(sock, frame, 28, 0, &to, sizeof(to));", "Одне sendto = одна датаграма. Жодного рукостискання.", [P("r", "UDP 127.0.0.1:49116 → :14560, 28 Б")], "UDP 127.0.0.1:49116 → :14560, 28 Б (ніхто не слухає — пакет просто зник)"],
        ["R", "n = recvfrom(...) → 28, from = 127.0.0.1:49116", "Межі повідомлень зберігаються: прийшла рівно одна датаграма на 28 байтів.", null, "(нічого не прийшло — а sendto повернув 28: UDP не повідомляє про втрату)"],
        ["L", "close(sock);", "Закрили сокет. Жодних пакетів «до побачення» в UDP немає."]
      ]
    },
    tcp: {
      L: "наша програма (клієнт)", R: "SITL :5762 (сервер)",
      steps: [
        ["R", "int srv = socket(AF_INET, SOCK_STREAM, 0);", "SOCK_STREAM = TCP. Сервер — це SITL, його код ми не пишемо, але робить він саме це."],
        ["R", "bind(srv, &addr /* :5762 */, ...);", "Прив'язка до порту 5762 (SERIAL1)."],
        ["R", "listen(srv, 1);", "Сокет стає «слухаючим»: ядро прийматиме з'єднання в чергу."],
        ["R", "int cli = accept(srv, ...);   // чекає…", "accept блокує, поки хтось не підключиться, і поверне НОВИЙ сокет для цього клієнта."],
        ["L", "int sock = socket(AF_INET, SOCK_STREAM, 0);", "Клієнт створює сокет."],
        ["L", "connect(sock, &addr /* 127.0.0.1:5762 */, ...);", "connect запускає рукостискання: три пакети, ще до жодного байта даних.",
          [P("r", "SYN seq=180013617"), P("l", "SYN, ACK seq=1427340383 ack=180013618"), P("r", "ACK ack=1427340384")], null,
          [P("r", "SYN seq=180013617"), P("l", "RST, ACK — порт закритий", true)]],
        ["R", "accept → повертає cli (нове з'єднання)", "З'єднання встановлено. Тепер обидві сторони можуть слати байти."],
        ["R", "send(cli, heartbeat, 21, 0);", "SITL шле HEARTBEAT 21 Б. Отримувач підтверджує номером наступного байта (ack).", [P("l", "PSH, ACK 21 Б (seq 1:22)"), P("r", "ACK ack=22")]],
        ["L", "n = recv(sock, buf, 512, 0) → 21", "recv повертає будь-який шматок потоку: тут 21, але міг би 42 чи 10. Тому — розбирач-автомат, що шукає 0xFD."],
        ["R", "close(cli);", "Сервер закриває з'єднання.", [P("l", "FIN, ACK"), P("r", "ACK")]],
        ["L", "recv(...) → 0;  close(sock);", "recv повернув 0 — інша сторона закрила з'єднання. Закриваємо і свій сокет.", [P("r", "FIN, ACK"), P("l", "ACK")]]
      ]
    }
  };

  EDC.register(ID, "сокети: виклики UDP і TCP, htons", function (body) {
    var st = EDC.store(ID, { mode: "tcp", port: 5762 });
    var S = st.get();
    var mode = S.mode === "udp" ? "udp" : "tcp", step = 0, nobody = false;
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" }, "Натискай «Крок» і дивись, яка сторона що викликає і які пакети летять. Увімкни «ніхто не слухає» — порівняй, як поводяться UDP і TCP."));
    var bU = h("button", { type: "button", class: "btn", onclick: function () { mode = "udp"; reset(); } }, "UDP");
    var bT = h("button", { type: "button", class: "btn", onclick: function () { mode = "tcp"; reset(); } }, "TCP");
    var nb = h("input", { type: "checkbox", id: ID + "-nobody" });
    nb.addEventListener("change", function () { nobody = nb.checked; reset(); });
    wrap.appendChild(h("div", { class: "w-row" }, bU, bT, h("label", { for: ID + "-nobody" }, nb, " ніхто не слухає (сервер не запущено)")));
    var grid = h("div", { class: "sf-grid" });
    var left = h("div", { class: "sf-side" }), wire = h("div", { class: "sf-wire", "aria-label": "Пакети в мережі", "aria-live": "polite" }), right = h("div", { class: "sf-side" });
    grid.appendChild(left); grid.appendChild(wire); grid.appendChild(right);
    wrap.appendChild(grid);
    var note = h("div", { class: "sf-note", role: "status" });
    wrap.appendChild(note);
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", onclick: next }, "Крок ▶"),
      h("button", { type: "button", class: "btn", onclick: function () { while (step < steps().length && next()) { /* до кінця */ } } }, "До кінця"),
      h("button", { type: "button", class: "btn", onclick: reset }, "З початку")));

    // ---- htons ----
    wrap.appendChild(h("h4", {}, "Порядок байтів: htons"));
    var pin = h("input", { type: "number", id: ID + "-port", min: "0", max: "65535", value: String(S.port), style: "width:7em" });
    var hres = h("div", {});
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-port" }, "Порт:"), pin,
      h("button", { type: "button", class: "btn", onclick: function () { pin.value = "5762"; hupd(); } }, "5762"),
      h("button", { type: "button", class: "btn", onclick: function () { pin.value = "14560"; hupd(); } }, "14560"),
      h("button", { type: "button", class: "btn", onclick: function () { pin.value = "5760"; hupd(); } }, "5760")));
    wrap.appendChild(hres);
    pin.addEventListener("input", hupd);

    function steps() { return FLOWS[mode].steps; }
    function lines(side) { return steps().map(function (s, i) { return [s, i]; }).filter(function (x) { return x[0][0] === side; }); }
    function reset() {
      step = 0; st.set({ mode: mode, port: +pin.value || 0 });
      bU.className = "btn" + (mode === "udp" ? " primary" : ""); bT.className = "btn" + (mode === "tcp" ? " primary" : "");
      bU.setAttribute("aria-pressed", mode === "udp" ? "true" : "false"); bT.setAttribute("aria-pressed", mode === "tcp" ? "true" : "false");
      wire.innerHTML = ""; wire.appendChild(h("div", { class: "w-hint" }, "мережа (lo)"));
      note.textContent = "Крок 0 з " + steps().length + ".";
      paint(-1, false);
    }
    function paint(cur, err) {
      [["L", left], ["R", right]].forEach(function (p) {
        var el = p[1];
        el.innerHTML = "";
        var title = FLOWS[mode][p[0]];
        if (nobody && p[0] === "R") title += " — НЕ ЗАПУЩЕНО";
        el.appendChild(h("h5", {}, title));
        lines(p[0]).forEach(function (x) {
          if (nobody && p[0] === "R") return;
          var i = x[1];
          el.appendChild(h("span", { class: "ln" + (i === cur ? (err ? " err" : " cur") : i < cur ? " done" : ""), "data-i": i }, x[0][1]));
        });
      });
    }
    function next() {
      var all = steps();
      while (step < all.length && nobody && all[step][0] === "R") step++;
      if (step >= all.length) { note.textContent = "Кінець. «З початку» — ще раз."; return false; }
      var s = all[step], err = false, txt = s[2], pk = s[3];
      if (nobody) {
        if (mode === "tcp" && s[3] && /connect/.test(s[1])) { pk = s[5]; err = true; txt = "perror(\"connect\") → connect: Connection refused. Ядро на тому боці відповіло RST: на порту ніхто не слухає. Програма має закрити сокет і, наприклад, повторити спробу пізніше."; }
        else if (mode === "udp" && s[4]) { pk = [P("r", s[4], true)]; txt = "sendto успішний (повернув 28), хоча ніхто не слухає: UDP не повідомляє, що дані пропали."; }
      }
      (pk || []).forEach(function (p) { wire.appendChild(h("div", { class: "sf-pkt " + p.dir + (p.bad ? " bad" : "") }, p.dir === "r" ? p.t + " →" : "← " + p.t)); });
      paint(step, err);
      note.textContent = "Крок " + (step + 1) + " з " + all.length + ": " + txt;
      step++;
      if (err) step = all.length;
      return true;
    }
    function hupd() {
      var v = Math.floor(+pin.value);
      hres.innerHTML = "";
      if (!(v >= 0 && v <= 65535) || pin.value === "") { hres.appendChild(h("p", { class: "w-bad" }, "Порт — ціле число 0…65535 (16 біт)")); return; }
      st.set({ mode: mode, port: v });
      var hi = v >> 8, lo = v & 255, sw = (lo << 8) | hi;
      function hx(x) { return ("0" + x.toString(16).toUpperCase()).slice(-2); }
      function cells(title, a, b) {
        return h("div", {}, h("div", { class: "w-hint" }, title), h("div", { class: "w-cells" },
          h("span", { class: "w-cell" }, a, h("small", {}, "адреса +0")), h("span", { class: "w-cell" }, b, h("small", {}, "адреса +1"))));
      }
      hres.appendChild(h("p", {}, h("code", {}, v + " = 0x" + hx(hi) + hx(lo))));
      hres.appendChild(h("div", { class: "sf-bytes" },
        cells("у пам'яті ПК / STM32 (little-endian)", hx(lo), hx(hi)),
        cells("у заголовку TCP/UDP після htons (big-endian)", hx(hi), hx(lo))));
      hres.appendChild(h("p", {}, h("code", {}, "addr.sin_port = htons(" + v + ");"), " — правильно. Забудеш htons — у мережу підуть байти " + hx(lo) + " " + hx(hi) +
        " і програма працюватиме з портом 0x" + hx(lo) + hx(hi) + " = " + sw + (sw === v ? " (тут збіглося випадково: обидва байти однакові)" : "") + "."));
      hres.appendChild(h("p", { class: "w-hint" }, "Назад: ntohs(from.sin_port). Для 32-бітних адрес — htonl/ntohl. На big-endian машині ці функції нічого не роблять."));
    }
    reset(); hupd();
  });
})();
