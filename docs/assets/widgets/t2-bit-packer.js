/* Віджет теми 2, урок 10: пакет телеметрії A5 | alt lo | alt hi | battery | flags | CRC8. */
(function () {
  "use strict";
  var h = EDC.h;

  /* core:begin — як у уроці 10: little-endian, CRC-8 поліном 0x07, початкове 0x00 */
  var START_BYTE = 0xA5, TELEM_LEN = 6;
  var FLAGS = [["ARMED", 0, "мотори активовані"], ["GPS_OK", 1, "є GPS-фікс"], ["BATT_LOW", 2, "низький заряд"], ["FAILSAFE", 3, "аварійний режим"]];
  function crc8(bytes, n) {
    var crc = 0x00;
    for (var i = 0; i < n; i++) {
      crc ^= bytes[i];
      for (var bit = 0; bit < 8; bit++) {
        if (crc & 0x80) crc = ((crc << 1) ^ 0x07) & 0xFF;
        else crc = (crc << 1) & 0xFF;
      }
    }
    return crc;
  }
  function packTelemetry(t) {
    var b = [START_BYTE, t.alt_dm & 0xFF, (t.alt_dm >> 8) & 0xFF, t.battery & 0xFF, t.flags & 0xFF, 0];
    b[5] = crc8(b, 5);
    return b;
  }
  /* повертає {ok, why, t} — перевірки як в unpack_telemetry */
  function unpackTelemetry(p) {
    if (p.length !== TELEM_LEN) return { ok: false, why: "len" };
    if (p[0] !== START_BYTE) return { ok: false, why: "start" };
    var c = crc8(p, 5);
    if (c !== p[5]) return { ok: false, why: "crc", crc: c };
    if (p[3] > 100) return { ok: false, why: "batt", crc: c };
    return { ok: true, crc: c, t: { alt_dm: p[1] | (p[2] << 8), battery: p[3], flags: p[4] } };
  }
  /* core:end */

  function hx(b) { return "0x" + ("0" + b.toString(16).toUpperCase()).slice(-2); }
  function bin(b) { var s = ("0000000" + b.toString(2)).slice(-8); return s.slice(0, 4) + " " + s.slice(4); }
  var NAMES = ["старт", "alt lo", "alt hi", "battery", "flags", "CRC8"];
  var ETALON = "123456789".split("").map(function (c) { return c.charCodeAt(0); });

  EDC.register("t2-bit-packer", "пакет телеметрії: біти, байти, little-endian і CRC8", function (body) {
    body.classList.add("wid-t2-bit-packer");
    body.appendChild(h("style", null,
      ".wid-t2-bit-packer input[type=range]{width:100%;max-width:360px}" +
      ".wid-t2-bit-packer input[type=number]{font:inherit;font-family:var(--mono);padding:4px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text);width:100px}" +
      ".wid-t2-bit-packer .bp-f{display:grid;grid-template-columns:120px minmax(0,1fr);gap:6px 12px;align-items:center}" +
      "@media (max-width:480px){.wid-t2-bit-packer .bp-f{grid-template-columns:minmax(0,1fr)}}" +
      ".wid-t2-bit-packer .bp-flags label{display:inline-flex;gap:5px;align-items:center;margin-right:12px;font-family:var(--mono);font-size:14px}" +
      ".wid-t2-bit-packer .bp-pkt{overflow-x:auto;padding:4px 0}" +
      ".wid-t2-bit-packer .bp-row{display:flex;flex-wrap:wrap;gap:6px}" +
      ".wid-t2-bit-packer .bp-b{border:1px solid var(--line);border-radius:8px;padding:6px;background:var(--bg);text-align:center;min-width:88px;flex:1 1 88px;max-width:120px}" +
      ".wid-t2-bit-packer .bp-b .nm{font-size:11px;color:var(--muted)}" +
      ".wid-t2-bit-packer .bp-b .hx{font:700 17px var(--mono)}" +
      ".wid-t2-bit-packer .bp-b.crc{background:var(--accent-soft);border-color:var(--accent)}" +
      ".wid-t2-bit-packer .bp-b.bad{background:var(--bad-soft);border-color:var(--bad)}" +
      ".wid-t2-bit-packer .bp-bits{display:flex;gap:1px;justify-content:center;margin-top:3px}" +
      ".wid-t2-bit-packer .bp-bit{width:10px;font:11px var(--mono);border:none;background:none;color:var(--text);padding:1px 0;border-radius:2px;cursor:default}" +
      ".wid-t2-bit-packer .bp-bit.one{background:var(--accent-soft)}" +
      ".wid-t2-bit-packer .bp-bit.gap{margin-left:4px}" +
      ".wid-t2-bit-packer .rx .bp-bit{cursor:pointer;width:11px}" +
      ".wid-t2-bit-packer .bp-bit.flip{background:var(--bad);color:var(--surface);font-weight:700}" +
      ".wid-t2-bit-packer .bp-out{font:14px/1.7 var(--mono);background:var(--surface-2);border-radius:10px;padding:8px 12px;overflow-x:auto;overflow-wrap:anywhere}" +
      ".wid-t2-bit-packer .bp-msg{padding:8px 12px;border-radius:10px;margin:8px 0}" +
      ".wid-t2-bit-packer .bp-msg.ok{background:var(--good-soft)}" +
      ".wid-t2-bit-packer .bp-msg.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      ".wid-t2-bit-packer .bp-sec{font-weight:600;margin:12px 0 4px}"));

    var st = EDC.store("t2-bit-packer", { alt: 1234, bat: 87, flags: 3 });
    var S = st.get();
    var alt = S.alt >= 0 && S.alt <= 65535 ? S.alt : 1234, bat = S.bat >= 0 && S.bat <= 100 ? S.bat : 87, flags = S.flags >= 0 && S.flags <= 15 ? S.flags : 3;
    var err = [0, 0, 0, 0, 0, 0];

    body.appendChild(h("p", { class: "w-hint" },
      "Зміни поля телеметрії — пакет з 6 байтів перерахується. Потім у блоці «Приймач» клацай по бітах, щоб «зіпсувати» їх у радіоканалі: " +
      "приймач порахує CRC8 сам і відкине пакет, якщо вона не збіглась."));

    var f = h("div", { class: "bp-f" });
    var altR = h("input", { type: "range", min: "0", max: "65535", step: "1", id: "bp-alt-r", "aria-label": "alt_dm, дециметри" });
    var altN = h("input", { type: "number", min: "0", max: "65535", step: "1", id: "bp-alt" });
    var batR = h("input", { type: "range", min: "0", max: "100", step: "1", id: "bp-bat-r", "aria-label": "battery, %" });
    var batN = h("input", { type: "number", min: "0", max: "100", step: "1", id: "bp-bat" });
    var altLbl = h("span", { class: "w-hint" });
    f.appendChild(h("label", { for: "bp-alt" }, "alt_dm (uint16_t)"));
    f.appendChild(h("div", null, h("div", { class: "w-row", style: "margin:0" }, altN, altLbl), altR));
    f.appendChild(h("label", { for: "bp-bat" }, "battery, %"));
    f.appendChild(h("div", null, batN, batR));
    var flagBox = h("div", { class: "bp-flags", role: "group", "aria-label": "Прапорці flags" });
    var cbs = FLAGS.map(function (fl) {
      var cb = h("input", { type: "checkbox", "data-flag": fl[0] });
      cb.addEventListener("change", function () { flags = cb.checked ? flags | (1 << fl[1]) : flags & ~(1 << fl[1]); render(); });
      flagBox.appendChild(h("label", { title: fl[2] }, cb, "FLAG_" + fl[0]));
      return cb;
    });
    f.appendChild(h("span", null, "flags (uint8_t)"));
    f.appendChild(flagBox);
    body.appendChild(f);
    function clampSet(kind, v) {
      v = Math.round(+v); if (isNaN(v)) return;
      if (kind === "alt") alt = Math.max(0, Math.min(65535, v)); else bat = Math.max(0, Math.min(100, v));
      render();
    }
    altR.addEventListener("input", function () { clampSet("alt", altR.value); });
    altN.addEventListener("change", function () { clampSet("alt", altN.value); });
    batR.addEventListener("input", function () { clampSet("bat", batR.value); });
    batN.addEventListener("change", function () { clampSet("bat", batN.value); });
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", "data-act": "lesson", onclick: function () { alt = 1234; bat = 87; flags = 3; err = [0, 0, 0, 0, 0, 0]; render(); } }, "Як у вправі: {1234, 87, ARMED | GPS_OK}"),
      h("button", { type: "button", class: "btn", "data-act": "max", onclick: function () { alt = 65535; bat = 100; flags = 15; render(); } }, "Максимум {65535, 100, 0x0F}")));

    var split = h("div", { class: "bp-out", "data-out": "split" });
    body.appendChild(split);
    body.appendChild(h("div", { class: "bp-sec" }, "Відправник: пакет у радіоканал"));
    var txRow = h("div", { class: "bp-row" });
    body.appendChild(h("div", { class: "bp-pkt" }, txRow));
    var crcSteps = h("div", { class: "bp-out", "data-out": "crcsteps" });
    body.appendChild(crcSteps);

    body.appendChild(h("div", { class: "bp-sec" }, "Приймач (клацни по біту, щоб його перевернути)"));
    var rxRow = h("div", { class: "bp-row rx" });
    body.appendChild(h("div", { class: "bp-pkt" }, rxRow));
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn bad", "data-act": "corrupt", onclick: function () {
        var i = 1 + Math.floor(Math.random() * 5), b = Math.floor(Math.random() * 8); err[i] ^= 1 << b; render();
      } }, "Зіпсувати випадковий біт"),
      h("button", { type: "button", class: "btn", "data-act": "fix", onclick: function () { err = [0, 0, 0, 0, 0, 0]; render(); } }, "Чистий канал")));
    var rxMsg = h("div", { class: "bp-msg", "aria-live": "polite", "data-out": "rx" });
    body.appendChild(rxMsg);

    var code = h("div", { class: "w-code" });
    body.appendChild(code);
    var etal = h("p", { class: "w-hint", "data-out": "etalon" });
    body.appendChild(etal);

    function byteBox(b, i, rx, sentByte) {
      var box = h("div", { class: "bp-b" + (i === 5 ? " crc" : "") + (rx && b !== sentByte ? " bad" : ""), "data-byte": String(i) },
        h("div", { class: "nm" }, "[" + i + "] " + NAMES[i]), h("div", { class: "hx" }, hx(b)));
      var bits = h("div", { class: "bp-bits" });
      for (var k = 7; k >= 0; k--) {
        var one = (b >> k) & 1, flipped = rx && ((err[i] >> k) & 1);
        var attrs = { class: "bp-bit" + (one ? " one" : "") + (k === 3 ? " gap" : "") + (flipped ? " flip" : ""), title: "біт " + k };
        if (rx) {
          (function (kk) {
            attrs.type = "button"; attrs["aria-label"] = "байт " + i + ", біт " + kk + " = " + one + (flipped ? " (зіпсований)" : "");
            attrs["data-bit"] = i + ":" + kk; attrs.onclick = function () { err[i] ^= 1 << kk; render(); var nb = body.querySelector('[data-bit="' + i + ":" + kk + '"]'); if (nb) nb.focus(); };
          })(k);
          bits.appendChild(h("button", attrs, String(one)));
        } else bits.appendChild(h("span", attrs, String(one)));
      }
      box.appendChild(bits);
      return box;
    }

    function render() {
      st.set({ alt: alt, bat: bat, flags: flags });
      if (document.activeElement !== altN) altN.value = String(alt);
      if (document.activeElement !== batN) batN.value = String(bat);
      altR.value = String(alt); batR.value = String(bat);
      altR.setAttribute("aria-valuetext", alt + " дм = " + (alt / 10).toFixed(1) + " м");
      altLbl.textContent = "= " + (alt / 10).toFixed(1) + " м";
      cbs.forEach(function (cb, i) { cb.checked = !!(flags & (1 << FLAGS[i][1])); });

      var pkt = packTelemetry({ alt_dm: alt, battery: bat, flags: flags });
      var rx = pkt.map(function (b, i) { return b ^ err[i]; });

      split.textContent = "";
      split.appendChild(h("div", null, alt + " = 0x" + ("000" + alt.toString(16).toUpperCase()).slice(-4) + " = " + bin(alt >> 8) + "  " + bin(alt & 0xFF)));
      split.appendChild(h("div", null, "молодший (alt & 0xFF) = " + hx(alt & 0xFF) + " → buf[1];  старший (alt >> 8) = " + hx(alt >> 8) + " → buf[2]   (little-endian)"));
      var names = FLAGS.filter(function (fl) { return flags & (1 << fl[1]); }).map(function (fl) { return "FLAG_" + fl[0]; });
      split.appendChild(h("div", null, "flags = " + (names.length ? names.join(" | ") : "0") + " = " + bin(flags) + " = " + hx(flags)));

      txRow.textContent = ""; rxRow.textContent = "";
      pkt.forEach(function (b, i) { txRow.appendChild(byteBox(b, i, false)); rxRow.appendChild(byteBox(rx[i], i, true, b)); });

      var c = 0, parts = [], i;
      for (i = 0; i < 5; i++) { c = crc8Step(c, pkt[i]); parts.push("[" + i + "]→" + hx(c)); }
      crcSteps.textContent = "CRC-8 (поліном 0x07, старт 0x00) по байтах [0]..[4]: " + parts.join("  ") + "  ⇒ buf[5] = " + hx(pkt[5]);

      var u = unpackTelemetry(rx), nerr = err.reduce(function (a, e) { var n = 0; while (e) { n += e & 1; e >>= 1; } return a + n; }, 0);
      rxMsg.textContent = "";
      if (u.ok) {
        rxMsg.className = "bp-msg ok";
        rxMsg.appendChild(h("b", null, "unpack_telemetry → true. "));
        rxMsg.appendChild(document.createTextNode("CRC8 приймача " + hx(u.crc) + " == " + hx(rx[5]) + ". alt_dm = " + u.t.alt_dm + " (" + (u.t.alt_dm / 10).toFixed(1) + " м), battery = " + u.t.battery + "%, flags = " + hx(u.t.flags) + "." +
          (nerr ? " Увага: біти зіпсовано (" + nerr + "), але CRC випадково збіглась — так буває з імовірністю ~1/256 при багатьох помилках." : "")));
      } else {
        rxMsg.className = "bp-msg bad";
        rxMsg.appendChild(h("b", null, "unpack_telemetry → false. "));
        rxMsg.appendChild(document.createTextNode(
          u.why === "start" ? "Перший байт " + hx(rx[0]) + " ≠ 0xA5 — це не початок пакета." :
            u.why === "crc" ? "Приймач порахував CRC8 = " + hx(u.crc) + ", а в пакеті " + hx(rx[5]) + " — не збігається, пакет відкинуто, *out не змінено." :
              "CRC збіглась, але battery = " + rx[3] + " > 100 — неможливе значення."));
      }

      code.textContent = "";
      ["Telemetry t = {" + alt + ", " + bat + ", " + (names.length ? "(uint8_t)(" + names.join(" | ") + ")" : "0") + "};",
        "uint8_t pkt[TELEM_LEN];",
        "size_t len = pack_telemetry(&t, pkt, sizeof(pkt));   // 6",
        "// pkt = {" + pkt.map(hx).join(", ") + "}",
        "// всередині: write_u16_le(&pkt[1], t.alt_dm);  pkt[1] = " + hx(pkt[1]) + ", pkt[2] = " + hx(pkt[2]),
        "// і pkt[5] = crc8(pkt, 5);  = " + hx(pkt[5])].forEach(function (l, k) {
        code.appendChild(h("span", { class: "ln" + (k === 3 ? " cur" : "") }, l));
      });
      var e = crc8(ETALON, 9);
      etal.textContent = "Перевірка реалізації за еталоном: crc8(\"123456789\", 9) = " + hx(e) + (e === 0xF4 ? " ✓ (еталон CRC-8/0x07 — 0xF4)" : " ✗");
    }
    function crc8Step(crc, byte) {
      crc ^= byte;
      for (var bit = 0; bit < 8; bit++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xFF : (crc << 1) & 0xFF;
      return crc;
    }
    render();
  });
})();
