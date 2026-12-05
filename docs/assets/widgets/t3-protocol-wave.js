/* Віджет теми 3, урок 9: хвилі UART, I2C, SPI для байта/адреси — як у логічному аналізаторі. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var DEVICES = [
    { addr: 0x68, name: "MPU-6050", reg: 0x75, regName: "WHO_AM_I", id: 0x68 },
    { addr: 0x76, name: "BMP280", reg: 0xD0, regName: "chip id", id: 0x58 },
    { addr: 0x0D, name: "QMC5883L", reg: null },
    { addr: 0x3C, name: "SSD1306", reg: null }
  ];
  function hx(v) { return "0x" + ("0" + (v & 0xFF).toString(16).toUpperCase()).slice(-2); }
  function bin8(v) { return ("0000000" + (v & 0xFF).toString(2)).slice(-8); }
  function svg(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function num(s) { return String(s).replace(".", ","); }

  // Лінія: масив [час, рівень], рівень 0/1 або "x" (не визначено)
  function Lane(name, init) { this.name = name; this.seg = [[0, init]]; }
  Lane.prototype.set = function (t, l) { var last = this.seg[this.seg.length - 1]; if (last[1] !== l) this.seg.push([t, l]); };

  function draw(container, lanes, labels, tEnd, ppu) {
    container.textContent = "";
    var lh = 46, top = 8, left = 54, W = left + tEnd * ppu + 10;
    var rowsLab = 0; labels.forEach(function (L) { rowsLab = Math.max(rowsLab, L.row + 1); });
    var H = top + lanes.length * lh + rowsLab * 18 + 6;
    var s = svg("svg", { width: W, height: H, viewBox: "0 0 " + W + " " + H, role: "img" });
    lanes.forEach(function (ln, i) {
      var yH = top + i * lh + 6, yL = yH + 26, ym = (yH + yL) / 2;
      s.appendChild(svg("text", { x: 4, y: ym + 4, class: "pw-name" }, ln.name));
      for (var k = 0; k < ln.seg.length; k++) {
        var t0 = ln.seg[k][0], lv = ln.seg[k][1], t1 = k + 1 < ln.seg.length ? ln.seg[k + 1][0] : tEnd;
        var x0 = left + t0 * ppu, x1 = left + t1 * ppu;
        if (lv === "x") {
          s.appendChild(svg("rect", { x: x0, y: yH, width: x1 - x0, height: yL - yH, class: "pw-x" }));
        } else {
          var y = lv ? yH : yL;
          s.appendChild(svg("line", { x1: x0, y1: y, x2: x1, y2: y, class: "pw-sig" }));
        }
        if (k + 1 < ln.seg.length) {
          s.appendChild(svg("line", { x1: x1, y1: yH, x2: x1, y2: yL, class: "pw-sig" }));
        }
      }
    });
    labels.forEach(function (L) {
      var y = top + lanes.length * lh + L.row * 18 + 12;
      var x0 = left + L.t0 * ppu, x1 = left + L.t1 * ppu;
      s.appendChild(svg("rect", { x: x0 + 1, y: y - 11, width: Math.max(2, x1 - x0 - 2), height: 15, rx: 3, class: "pw-lab " + (L.cls || "") }));
      s.appendChild(svg("text", { x: (x0 + x1) / 2, y: y, class: "pw-lt", "text-anchor": "middle" }, L.text));
    });
    container.appendChild(s);
    return s;
  }

  EDC.register("t3-protocol-wave", "хвилі UART, I2C і SPI як у логічному аналізаторі", function (body) {
    var P = ".wid-t3-protocol-wave";
    body.classList.add("wid-t3-protocol-wave");
    body.appendChild(h("style", null,
      P + " .pw-tabs .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      P + " .pw-wave{background:var(--term-bg);border-radius:10px;padding:6px;overflow-x:auto;margin:8px 0}" +
      P + " .pw-wave svg{display:block}" +
      P + " .pw-sig{stroke:var(--good);stroke-width:2;fill:none}" +
      P + " .pw-x{fill:var(--term-text);opacity:.15}" +
      P + " .pw-name{fill:var(--term-text);font:12px var(--mono)}" +
      P + " .pw-lab{fill:var(--accent);opacity:.35} .wid-t3-protocol-wave .pw-lab.ack{fill:var(--good);opacity:.45} .wid-t3-protocol-wave .pw-lab.nack{fill:var(--bad);opacity:.6}" +
      P + " .pw-lab.ctl{fill:var(--warn);opacity:.5} .wid-t3-protocol-wave .pw-lab.bit{fill:none}" +
      P + " .pw-lt{fill:var(--term-text);font:11px var(--mono)}" +
      P + " input,.wid-t3-protocol-wave select{font:15px var(--mono);padding:5px 7px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text)}" +
      P + " input[aria-invalid=true]{border-color:var(--bad);background:var(--bad-soft)}" +
      P + " .pw-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px;background:var(--surface-2)}" +
      P + " .pw-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}"));

    var st = EDC.store("t3-protocol-wave", { tab: "uart", ch: "A", baud: 115200, dev: 0, op: "read", absent: false, noshift: false, reg: "0xD0", resp: "0x58" });
    var S = st.get();
    body.appendChild(h("p", { class: "w-hint" },
      "Обери протокол, введи байт або адресу датчика — побачиш рівні на дротах і підписи декодера, як у PulseView. " +
      "Широку діаграму можна прокручувати вбік."));
    var tabs = h("div", { class: "w-row pw-tabs", role: "group", "aria-label": "Протокол" });
    var tabBtns = [["uart", "UART"], ["i2c", "I2C"], ["spi", "SPI"]].map(function (t) {
      var b = h("button", { type: "button", class: "btn", "data-tab": t[0], onclick: function () { S.tab = t[0]; render(); } }, t[1]);
      tabs.appendChild(b); return b;
    });
    body.appendChild(tabs);
    var ctl = h("div");
    var wave = h("div", { class: "pw-wave" });
    var info = h("div", { "aria-live": "polite" });
    var code = h("div", { class: "w-code" });
    body.appendChild(ctl); body.appendChild(wave); body.appendChild(info);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Код HAL"));
    body.appendChild(code);

    function field(id, label, el) { return h("label", { for: id, style: "display:inline-flex;gap:6px;align-items:center" }, label, el); }
    function parseByte(s) {
      s = String(s).trim();
      if (/^0x[0-9a-f]{1,2}$/i.test(s)) return parseInt(s, 16);
      if (/^\d{1,3}$/.test(s) && +s <= 255) return +s;
      if (s.length === 1 && s.charCodeAt(0) < 128) return s.charCodeAt(0);
      return null;
    }
    function codeOut(lines) { code.textContent = ""; lines.forEach(function (l) { code.appendChild(h("span", { class: "ln" }, l || " ")); }); }
    function chk(id, label, key) {
      var c = h("input", { type: "checkbox", id: id });
      c.checked = !!S[key];
      c.addEventListener("change", function () { S[key] = c.checked; render(); });
      return h("label", { for: id, style: "display:inline-flex;gap:6px;align-items:center" }, c, label);
    }

    function renderUart() {
      var inp = h("input", { type: "text", id: "pw-ch", value: S.ch, size: 6, autocomplete: "off" });
      var sel = h("select", { id: "pw-baud" });
      [9600, 115200].forEach(function (b) { var o = h("option", { value: b }, b + " бод"); if (b === S.baud) o.selected = true; sel.appendChild(o); });
      inp.addEventListener("input", function () { S.ch = inp.value; draw1(); });
      sel.addEventListener("change", function () { S.baud = +sel.value; draw1(); });
      ctl.appendChild(h("div", { class: "w-row" }, field("pw-ch", "Байт (символ, 0x41 або 65):", inp), field("pw-baud", "Швидкість:", sel)));
      function draw1() {
        var v = parseByte(S.ch);
        inp.setAttribute("aria-invalid", v === null ? "true" : "false");
        st.set(S);
        info.textContent = ""; wave.textContent = "";
        if (v === null) { info.appendChild(h("div", { class: "pw-box warn" }, "Введи один ASCII-символ, число 0…255 або 0x00…0xFF.")); return; }
        var tx = new Lane("TX", 1), labels = [], t = 1.5;
        tx.set(t, 0); labels.push({ t0: t, t1: t + 1, text: "старт 0", row: 0, cls: "ctl" }); t += 1;
        for (var i = 0; i < 8; i++) {
          var b = (v >> i) & 1; tx.set(t, b);
          labels.push({ t0: t, t1: t + 1, text: "b" + i + "=" + b, row: 0, cls: "bit" }); t += 1;
        }
        labels.push({ t0: 2.5, t1: t, text: "дані " + hx(v) + (v >= 32 && v < 127 ? " '" + String.fromCharCode(v) + "'" : "") + " — молодший біт першим", row: 1 });
        tx.set(t, 1); labels.push({ t0: t, t1: t + 1, text: "стоп 1", row: 0, cls: "ctl" }); t += 1;
        draw(wave, [tx], labels, t + 1.5, 46).setAttribute("aria-label", "UART кадр 8N1 для " + hx(v));
        var bitUs = 1e6 / S.baud;
        info.appendChild(h("div", { class: "pw-box" },
          "Кадр 8N1: старт (0) + 8 бітів даних від b0 до b7 + стоп (1) = 10 бітів. У спокої лінія HIGH. " +
          "Двійково " + hx(v) + " = " + bin8(v) + ", але на дроті біти йдуть у зворотному порядку: " + bin8(v).split("").reverse().join("") + ". " +
          "1 біт = 1/" + S.baud + " с ≈ " + num(bitUs.toFixed(2)) + " мкс, увесь кадр ≈ " + num((bitUs * 10).toFixed(1)) + " мкс. " +
          "Аналізатор пиши щонайменше в 4–10 разів частіше за бодрейт (для 115200 — 1 МГц)."));
        codeOut(["uint8_t b = " + hx(v) + ";" + (v >= 32 && v < 127 ? "   /* '" + String.fromCharCode(v) + "' */" : ""),
          "huart2.Init.BaudRate = " + S.baud + ";", "huart2.Init.WordLength = UART_WORDLENGTH_8B;", "huart2.Init.StopBits = UART_STOPBITS_1;",
          "huart2.Init.Parity = UART_PARITY_NONE;", "HAL_UART_Transmit(&huart2, &b, 1, 10);   /* тайм-аут 10 мс */"]);
      }
      draw1();
    }

    function renderI2c() {
      var sel = h("select", { id: "pw-dev" });
      DEVICES.forEach(function (d, i) { var o = h("option", { value: i }, d.name + " — " + hx(d.addr)); if (i === S.dev) o.selected = true; sel.appendChild(o); });
      sel.addEventListener("change", function () { S.dev = +sel.value; render(); });
      var opSel = h("select", { id: "pw-op" });
      [["scan", "Сканер: HAL_I2C_IsDeviceReady"], ["read", "Читання ID: HAL_I2C_Mem_Read"]].forEach(function (o) {
        var e = h("option", { value: o[0] }, o[1]); if (o[0] === S.op) e.selected = true; opSel.appendChild(e);
      });
      opSel.addEventListener("change", function () { S.op = opSel.value; render(); });
      ctl.appendChild(h("div", { class: "w-row" }, field("pw-dev", "Датчик:", sel), field("pw-op", "Операція:", opSel)));
      ctl.appendChild(h("div", { class: "w-row" }, chk("pw-absent", "датчик не підключено", "absent"), chk("pw-noshift", "забув «<< 1» в HAL", "noshift")));
      st.set(S);
      var d = DEVICES[S.dev] || DEVICES[0];
      var op = d.reg === null ? "scan" : S.op;
      if (d.reg === null && S.op === "read") info.appendChild(h("div", { class: "pw-box" }, "Для " + d.name + " показуємо лише сканер (регістр ID у курсі читаємо для MPU-6050 і BMP280)."));
      var busAddr = S.noshift ? (d.addr >> 1) : d.addr;     // HAL отримав d.addr замість d.addr<<1 → на шині адреса d.addr>>1
      var present = !S.absent && !S.noshift;
      var sda = new Lane("SDA", 1), scl = new Lane("SCL", 1), labels = [], t = 0.6, nack = false;
      function start(rep) {
        if (rep) { sda.set(t + 0.15, 1); scl.set(t + 0.5, 1); sda.set(t + 0.9, 0); scl.set(t + 1.3, 0); labels.push({ t0: t, t1: t + 1.5, text: "Sr", row: 0, cls: "ctl" }); t += 1.5; }
        else { sda.set(t + 0.3, 0); scl.set(t + 0.7, 0); labels.push({ t0: t, t1: t + 1, text: "START", row: 0, cls: "ctl" }); t += 1; }
      }
      function bit(b) { sda.set(t + 0.15, b); scl.set(t + 0.5, 1); scl.set(t + 1, 0); t += 1; }
      function byte(v, text) {
        var t0 = t;
        for (var i = 7; i >= 0; i--) { labels.push({ t0: t, t1: t + 1, text: String((v >> i) & 1), row: 1, cls: "bit" }); bit((v >> i) & 1); }
        labels.push({ t0: t0, t1: t, text: text, row: 0 });
      }
      function ack(ok, who) { labels.push({ t0: t, t1: t + 1, text: ok ? "ACK" : "NACK", row: 0, cls: ok ? "ack" : "nack" }); bit(ok ? 0 : 1); if (!ok && who === "s") nack = true; }
      function stop() { sda.set(t + 0.15, 0); scl.set(t + 0.5, 1); sda.set(t + 0.8, 1); labels.push({ t0: t, t1: t + 1, text: "STOP", row: 0, cls: "ctl" }); t += 1; }
      start(false);
      byte((busAddr << 1) | 0, "Address write: " + busAddr.toString(16).toUpperCase());
      ack(present, "s");
      if (present && op === "read") {
        byte(d.reg, "Data write: " + d.reg.toString(16).toUpperCase() + " (регістр " + d.regName + ")"); ack(true, "s");
        start(true);
        byte((busAddr << 1) | 1, "Address read: " + busAddr.toString(16).toUpperCase()); ack(true, "s");
        byte(d.id, "Data read: " + d.id.toString(16).toUpperCase()); ack(false, "m");
      }
      stop();
      draw(wave, [scl, sda], labels, t + 0.6, 36).setAttribute("aria-label", "I2C транзакція з адресою " + hx(busAddr));
      var bits = labels.filter(function (l) { return l.cls === "bit"; }).length + labels.filter(function (l) { return l.cls === "ack" || l.cls === "nack"; }).length;
      var box = h("div", { class: "pw-box" + (nack ? " warn" : "") });
      box.appendChild(document.createTextNode("Байт адреси = адреса << 1 | R/W: " + hx(busAddr) + " << 1 | 0 = " + hx(busAddr << 1) + " (запис), | 1 = " + hx((busAddr << 1) | 1) + " (читання). " +
        "START — SDA падає, поки SCL = 1; STOP — SDA піднімається, поки SCL = 1. Дані змінюються лише при SCL = 0. "));
      if (S.noshift) box.appendChild(h("b", null, "Помилка: HAL чекає адресу вже зсунутою. Передав " + hx(d.addr) + " — на шину пішов байт " + hx(d.addr) +
        ", тобто пристрій " + hx(d.addr >> 1) + ". Такого немає → NACK → HAL_ERROR. Пиши " + hx(d.addr) + " << 1 = " + hx(d.addr << 1) + ". "));
      else if (S.absent) box.appendChild(h("b", null, "Пристрою з адресою " + hx(d.addr) + " на шині немає — ніхто не притягнув SDA до 0 у 9-му такті → NACK. "));
      box.appendChild(document.createTextNode("На 100 кГц 1 біт = 10 мкс, ця транзакція ≈ " + (bits * 10) + " мкс (без START/STOP)."));
      info.appendChild(box);
      var a = S.noshift ? hx(d.addr) : hx(d.addr) + " << 1";
      codeOut(op === "read" ? ["uint8_t id = 0;", "HAL_StatusTypeDef r = HAL_I2C_Mem_Read(&hi2c1, " + a + ", " + hx(d.reg) + ", I2C_MEMADD_SIZE_8BIT, &id, 1, 10);",
        present ? "/* r = HAL_OK, id = " + hx(d.id) + " */" : "/* r = HAL_ERROR (NACK) */"] :
        ["if (HAL_I2C_IsDeviceReady(&hi2c1, (uint16_t)(" + a + "), 2, 5) == HAL_OK) {", "    printf(\"  0x%02X  %s\\n\", addr, device_name(addr));",
          "}   /* " + (present ? "ACK → пристрій знайдено" : "NACK → пропускаємо") + " */"]);
    }

    function renderSpi() {
      var inReg = h("input", { type: "text", id: "pw-reg", value: S.reg, size: 6, autocomplete: "off" });
      var inResp = h("input", { type: "text", id: "pw-resp", value: S.resp, size: 6, autocomplete: "off" });
      inReg.addEventListener("input", function () { S.reg = inReg.value; draw2(); });
      inResp.addEventListener("input", function () { S.resp = inResp.value; draw2(); });
      ctl.appendChild(h("div", { class: "w-row" }, field("pw-reg", "Регістр BMP280:", inReg), field("pw-resp", "Відповідь датчика:", inResp)));
      function draw2() {
        var reg = parseByte(S.reg), resp = parseByte(S.resp);
        inReg.setAttribute("aria-invalid", reg === null ? "true" : "false");
        inResp.setAttribute("aria-invalid", resp === null ? "true" : "false");
        st.set(S); info.textContent = ""; wave.textContent = "";
        if (reg === null || resp === null) { info.appendChild(h("div", { class: "pw-box warn" }, "Введи байти як 0xD0 або 208.")); return; }
        var tx0 = (reg | 0x80) & 0xFF;
        var cs = new Lane("CS", 1), sck = new Lane("SCK", 0), mosi = new Lane("MOSI", "x"), miso = new Lane("MISO", "x"), labels = [], t = 0.6;
        cs.set(t, 0); labels.push({ t0: t, t1: t + 0.6, text: "CS↓", row: 0, cls: "ctl" }); t += 0.6;
        var bytes = [[tx0, null], [0x00, resp]];
        bytes.forEach(function (pr, bi) {
          var t0 = t;
          for (var i = 7; i >= 0; i--) {
            mosi.set(t, (pr[0] >> i) & 1);
            miso.set(t, pr[1] === null ? "x" : (pr[1] >> i) & 1);
            sck.set(t + 0.5, 1); sck.set(t + 1, 0);
            labels.push({ t0: t, t1: t + 1, text: String((pr[0] >> i) & 1), row: 1, cls: "bit" });
            t += 1;
          }
          labels.push({ t0: t0, t1: t, text: "MOSI " + hx(pr[0]) + (bi === 0 ? " = " + hx(reg) + " | 0x80" : " (заповнювач)"), row: 0 });
          labels.push({ t0: t0, t1: t, text: "MISO " + (pr[1] === null ? "сміття" : hx(pr[1])), row: 2, cls: pr[1] === null ? "nack" : "ack" });
        });
        mosi.set(t, "x"); miso.set(t, "x");
        cs.set(t + 0.4, 1); labels.push({ t0: t + 0.2, t1: t + 0.8, text: "CS↑", row: 0, cls: "ctl" }); t += 0.8;
        draw(wave, [cs, sck, mosi, miso], labels, t + 0.6, 32).setAttribute("aria-label", "SPI обмін двома байтами");
        info.appendChild(h("div", { class: "pw-box" },
          "Режим 0 (SPI_POLARITY_LOW, SPI_PHASE_1EDGE): SCK у спокої 0, біт читається на зростаючому фронті, старший біт першим (SPI_FIRSTBIT_MSB). " +
          "За кожен такт один біт іде в датчик (MOSI) і один — назад (MISO). Біт 7 = 1 у першому байті означає «читати». " +
          "Поки йшла адреса, датчик ще не знав, що відповідати, тому rx[0] — сміття, а відповідь — у rx[1]. " +
          "SPI1 на APB2: 84 МГц / 128 = 656.25 кГц, 1 біт ≈ 1.52 мкс, 16 бітів ≈ 24 мкс."));
        if (reg === 0xD0 && resp !== 0x58) info.appendChild(h("div", { class: "pw-box warn" }, "Справжній BMP280 на регістр 0xD0 відповідає 0x58. Інше значення — не той датчик або погане з'єднання."));
        codeOut(["uint8_t tx[2] = {" + hx(reg) + " | 0x80, 0x00};   /* «читати регістр " + hx(reg) + "» + заповнювач */", "uint8_t rx[2];",
          "HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_RESET);   /* CS = 0 (D10) */", "HAL_SPI_TransmitReceive(&hspi1, tx, rx, 2, 10);",
          "HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_SET);     /* CS = 1 */", "uint8_t id = rx[1];   /* = " + hx(resp) + " */"]);
      }
      draw2();
    }

    function render() {
      tabBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-tab") === S.tab ? "true" : "false"); });
      ctl.textContent = ""; info.textContent = ""; wave.textContent = "";
      if (S.tab === "i2c") renderI2c(); else if (S.tab === "spi") renderSpi(); else renderUart();
    }
    render();
  });
})();
