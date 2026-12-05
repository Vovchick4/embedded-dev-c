/* Віджет теми 3, урок 14: пакет телеметрії — бінарний 28 байтів з CRC8 і текстовий CSV з *HH (формат telemetry.h). */
(function () {
  "use strict";
  var h = EDC.h;
  // Поля TelFrame: ім'я, тип, зсув у корисних даних, кількість байтів, межі
  var FIELDS = [
    { k: "seq", t: "uint16_t", off: 0, n: 2, min: 0, max: 65535, note: "номер пакета" },
    { k: "time_ms", t: "uint32_t", off: 2, n: 4, min: 0, max: 4294967295, note: "HAL_GetTick(), мс" },
    { k: "roll_cdeg", t: "int16_t", off: 6, n: 2, min: -32768, max: 32767, note: "крен, соті градуса" },
    { k: "pitch_cdeg", t: "int16_t", off: 8, n: 2, min: -32768, max: 32767, note: "тангаж, соті градуса" },
    { k: "alt_cm", t: "int32_t", off: 10, n: 4, min: -2147483648, max: 2147483647, note: "висота від старту, см" },
    { k: "lat_e7", t: "int32_t", off: 14, n: 4, min: -2147483648, max: 2147483647, note: "широта × 10^7" },
    { k: "lon_e7", t: "int32_t", off: 18, n: 4, min: -2147483648, max: 2147483647, note: "довгота × 10^7" },
    { k: "sats", t: "uint8_t", off: 22, n: 1, min: 0, max: 255, note: "супутників" },
    { k: "flags", t: "uint8_t", off: 23, n: 1, min: 0, max: 255, note: "біт0 IMU, біт1 BARO, біт2 GPS" }
  ];
  var PRESETS = [
    { label: "Приклад з уроку (#1)", v: { seq: 1, time_ms: 123456, roll_cdeg: -150, pitch_cdeg: 275, alt_cm: 15230, lat_e7: 504501000, lon_e7: 305234000, sats: 9, flags: 7 } },
    { label: "Без GPS-фіксу (#18)", v: { seq: 18, time_ms: 1902, roll_cdeg: -12, pitch_cdeg: 31, alt_cm: 2, lat_e7: 0, lon_e7: 0, sats: 0, flags: 3 } },
    { label: "З фіксом (#19)", v: { seq: 19, time_ms: 2002, roll_cdeg: -11, pitch_cdeg: 30, alt_cm: -3, lat_e7: 504501012, lon_e7: 305233987, sats: 7, flags: 7 } }
  ];

  // tel_crc8(): поліном 0x07, початок 0x00 (CRC-8/SMBUS)
  function crc8(bytes) {
    var crc = 0;
    for (var i = 0; i < bytes.length; i++) {
      crc ^= bytes[i];
      for (var b = 0; b < 8; b++) crc = (crc & 0x80) ? ((crc << 1) ^ 0x07) & 0xFF : (crc << 1) & 0xFF;
    }
    return crc;
  }
  function putLE(out, pos, v, n) { var u = v < 0 ? v + Math.pow(2, 8 * n) : v; for (var i = 0; i < n; i++) { out[pos + i] = u % 256; u = Math.floor(u / 256); } }
  function pack(f) {
    var out = new Array(28);
    out[0] = 0xAA; out[1] = 0x55; out[2] = 24;
    FIELDS.forEach(function (d) { putLE(out, 3 + d.off, f[d.k], d.n); });
    out[27] = crc8(out.slice(2, 27));
    return out;
  }
  function hx(v) { return ("0" + v.toString(16).toUpperCase()).slice(-2); }
  function strBytes(s) { var a = []; for (var i = 0; i < s.length; i++) a.push(s.charCodeAt(i) & 0xFF); return a; }
  function csvBase(f) {
    return "TEL," + f.seq + "," + f.time_ms + "," + f.roll_cdeg + "," + f.pitch_cdeg + "," + f.alt_cm + "," + f.lat_e7 + "," + f.lon_e7 + "," + f.sats + "," + f.flags;
  }

  EDC.register("t3-telemetry-frame", "пакет телеметрії: 28 байтів і CSV з CRC8", function (body) {
    var P = ".wid-t3-telemetry-frame";
    body.classList.add("wid-t3-telemetry-frame");
    body.appendChild(h("style", null,
      P + " .tf-presets .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      P + " .tf-in{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 12px;margin:8px 0}" +
      P + " .tf-in label{display:flex;flex-direction:column;font-size:12px;color:var(--muted);gap:2px}" +
      P + " .tf-in input[type=text]{font:14px var(--mono);padding:5px 7px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text);min-width:0}" +
      P + " input[aria-invalid=true]{border-color:var(--bad);background:var(--bad-soft)}" +
      P + " .tf-bytes{display:grid;grid-template-columns:repeat(auto-fill,minmax(38px,1fr));gap:3px;font:13px var(--mono)}" +
      P + " .tf-b{border:1px solid var(--line);border-radius:6px;text-align:center;padding:3px 0;background:var(--bg);cursor:pointer;color:var(--text);font:13px var(--mono)}" +
      P + " .tf-b small{display:block;font-size:9px;color:var(--muted)}" +
      P + " .tf-b.sync{background:var(--surface-2)} .wid-t3-telemetry-frame .tf-b.len{background:var(--warn-soft)}" +
      P + " .tf-b.crc{background:var(--good-soft);border-color:var(--good)} .wid-t3-telemetry-frame .tf-b.g0{background:var(--accent-soft)}" +
      P + " .tf-b.hl{outline:2px solid var(--accent)} .wid-t3-telemetry-frame .tf-b.flip{background:var(--bad-soft);border-color:var(--bad)}" +
      P + " .tf-legend{font-size:13px;color:var(--muted);margin:6px 0}" +
      P + " .tf-csv{font:14px var(--mono);background:var(--code-bg);border-radius:8px;padding:8px 10px;overflow-x:auto;white-space:nowrap}" +
      P + " .tf-csv .ck{background:var(--good-soft);border-radius:3px}" +
      P + " .tf-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .tf-box.ok{background:var(--good-soft)} .wid-t3-telemetry-frame .tf-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      P + " .tf-box.info{background:var(--surface-2)}"));

    var st = EDC.store("t3-telemetry-frame", PRESETS[0].v);
    var f = {}, raw = {}, S = st.get();
    FIELDS.forEach(function (d) { f[d.k] = typeof S[d.k] === "number" ? S[d.k] : PRESETS[0].v[d.k]; raw[d.k] = String(f[d.k]); });
    var flip = null, hlField = null;

    body.appendChild(h("p", { class: "w-hint" },
      "Зміни поля кадру — побачиш, які байти бінарного пакета змінюються (little-endian: молодший байт першим) і як міняються CRC8 та рядок CSV. " +
      "Клік по байту — «перешкода» інвертує в ньому біт, і приймач відкине пакет."));
    var pr = h("div", { class: "w-row tf-presets", role: "group", "aria-label": "Приклади кадрів" });
    var prBtns = PRESETS.map(function (p) {
      var b = h("button", { type: "button", class: "btn", onclick: function () { FIELDS.forEach(function (d) { f[d.k] = p.v[d.k]; raw[d.k] = String(p.v[d.k]); }); flip = null; syncInputs(); render(); } }, p.label);
      pr.appendChild(b); return b;
    });
    body.appendChild(pr);

    var inputs = {};
    var grid = h("div", { class: "tf-in" });
    FIELDS.forEach(function (d) {
      if (d.k === "flags") return;
      var inp = h("input", { type: "text", inputmode: "numeric", id: "tf-" + d.k, autocomplete: "off" });
      inp.addEventListener("input", function () { raw[d.k] = inp.value; flip = null; render(); });
      inp.addEventListener("focus", function () { hlField = d.k; render(); });
      inp.addEventListener("blur", function () { hlField = null; render(); });
      inputs[d.k] = inp;
      grid.appendChild(h("label", { for: "tf-" + d.k }, d.t + " " + d.k, inp));
    });
    body.appendChild(grid);
    var flagBox = h("div", { class: "w-row" });
    var flagCb = [["IMU OK", 1], ["BARO OK", 2], ["GPS-фікс", 4]].map(function (fl, i) {
      var c = h("input", { type: "checkbox", id: "tf-fl" + i });
      c.addEventListener("change", function () { f.flags = (f.flags & ~fl[1]) | (c.checked ? fl[1] : 0); raw.flags = String(f.flags); flip = null; render(); });
      flagBox.appendChild(h("label", { for: "tf-fl" + i, style: "display:inline-flex;gap:5px;align-items:center" }, c, fl[0] + " (0x0" + fl[1] + ")"));
      return c;
    });
    body.appendChild(flagBox);

    var errEl = h("div");
    var bytesEl = h("div", { class: "tf-bytes", role: "group", "aria-label": "Байти пакета" });
    var legend = h("div", { class: "tf-legend" });
    var rxEl = h("div", { "aria-live": "polite" });
    var csvEl = h("div", { class: "tf-csv" });
    var csvInfo = h("div");
    var code = h("div", { class: "w-code" });
    body.appendChild(errEl);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Бінарний пакет: tel_pack_frame() → 28 байтів"));
    body.appendChild(bytesEl); body.appendChild(legend); body.appendChild(rxEl);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Текстовий рядок: tel_format_csv()"));
    body.appendChild(csvEl); body.appendChild(csvInfo);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Код C"));
    body.appendChild(code);

    function syncInputs() { Object.keys(inputs).forEach(function (k) { inputs[k].value = raw[k]; }); }

    function render() {
      var bad = [];
      FIELDS.forEach(function (d) {
        var s = String(raw[d.k]).trim(), v = /^-?\d{1,10}$/.test(s) ? parseInt(s, 10) : NaN;
        var ok = isFinite(v) && v >= d.min && v <= d.max;
        if (inputs[d.k]) inputs[d.k].setAttribute("aria-invalid", ok ? "false" : "true");
        if (ok) f[d.k] = v; else bad.push(d);
      });
      st.set(f);
      flagCb.forEach(function (c, i) { c.checked = !!(f.flags & (1 << i)); });
      prBtns.forEach(function (b, i) {
        var same = FIELDS.every(function (d) { return f[d.k] === PRESETS[i].v[d.k]; });
        b.setAttribute("aria-pressed", same ? "true" : "false");
      });
      errEl.textContent = "";
      if (bad.length) errEl.appendChild(h("div", { class: "tf-box bad" }, bad.map(function (d) {
        return d.k + " (" + d.t + "): ціле від " + d.min + " до " + d.max;
      }).join("; ") + ". Поки поле некоректне, у пакеті — останнє правильне значення."));

      var frame = pack(f);
      var sent = frame.slice();
      if (flip) sent[flip.i] ^= (1 << flip.bit);

      bytesEl.textContent = "";
      sent.forEach(function (b, i) {
        var cls = "tf-b", lab = "";
        if (i < 2) { cls += " sync"; lab = "sync"; }
        else if (i === 2) { cls += " len"; lab = "LEN"; }
        else if (i === 27) { cls += " crc"; lab = "CRC8"; }
        else {
          var d = null; FIELDS.forEach(function (x, j) { if (i - 3 >= x.off && i - 3 < x.off + x.n) { d = x; d.j = j; } });
          cls += d.j % 2 ? "" : " g0"; lab = d.k.replace("_cdeg", "").replace("_ms", "").replace("_e7", "").replace("_cm", "");
          if (d.k === hlField) cls += " hl";
        }
        if (flip && flip.i === i) cls += " flip";
        bytesEl.appendChild(h("button", { type: "button", class: cls, title: "байт [" + i + "]", "aria-label": "байт " + i + " = 0x" + hx(b) + ", " + lab,
          onclick: function () { flip = (flip && flip.i === i) ? null : { i: i, bit: (i * 3) % 8 }; render(); } }, hx(b), h("small", null, "[" + i + "] " + lab)));
      });
      legend.textContent = "[0..1] 0xAA 0x55 — синхронізація; [2] LEN = 24; [3..26] дані (зсуви як у telemetry.h); [27] CRC8 від байтів [2..26]. " +
        "Приклад: time_ms = " + f.time_ms + " = 0x" + ("00000000" + f.time_ms.toString(16).toUpperCase()).slice(-8) + " → байти " +
        frame.slice(5, 9).map(hx).join(" ") + " (задом наперед — little-endian).";

      rxEl.textContent = "";
      var calc = crc8(sent.slice(2, 27));
      if (!flip) rxEl.appendChild(h("div", { class: "tf-box ok" },
        h("span", { class: "w-ok" }, "Приймач: CRC8 збігається (0x" + hx(calc) + "). "), "Пакет прийнято: крен " + (f.roll_cdeg / 100).toFixed(2) + "°, тангаж " +
        (f.pitch_cdeg / 100).toFixed(2) + "°, висота " + (f.alt_cm / 100).toFixed(2) + " м."));
      else rxEl.appendChild(h("div", { class: "tf-box bad" },
        h("b", { class: "w-bad" }, "Перешкода: "), "у байті [" + flip.i + "] інвертовано біт " + flip.bit + " (0x" + hx(frame[flip.i]) + " → 0x" + hx(sent[flip.i]) + "). " +
        (flip.i < 3 ? (flip.i < 2 ? "Зіпсовано маркер — приймач не впізнає початок пакета і шукатиме далі." : "LEN ≠ 24 — це не початок пакета, приймач шукає далі.") :
          "Приймач рахує CRC8 = 0x" + hx(calc) + ", а в пакеті 0x" + hx(sent[27]) + " → пакет відкинуто, лічильник «з помилкою CRC» +1.") +
        " Клікни той самий байт ще раз, щоб прибрати перешкоду."));

      var base = csvBase(f), crc = crc8(strBytes(base)), line = base + "*" + hx(crc);
      csvEl.textContent = "";
      csvEl.appendChild(document.createTextNode(base));
      csvEl.appendChild(h("span", { class: "ck" }, "*" + hx(crc)));
      csvEl.appendChild(document.createTextNode("\\n"));
      csvInfo.textContent = "";
      csvInfo.appendChild(h("div", { class: "tf-box info" }, "CRC8 рахується від усіх символів ДО '*' (від 'T' включно) — " + base.length + " байтів → 0x" + hx(crc) +
        ". Рядок займає " + (line.length + 1) + " байтів з '\\n', бінарний пакет — завжди 28. Самоперевірка алгоритму: crc8(\"123456789\") = 0x" + hx(crc8(strBytes("123456789"))) + " (еталон 0xF4)."));

      code.textContent = "";
      ["TelFrame f = {" + FIELDS.map(function (d) { return f[d.k]; }).join(", ") + "};", "uint8_t buf[TEL_FRAME_LEN];   /* 28 */",
        "size_t n = tel_pack_frame(&f, buf);     /* n = 28, buf[27] = 0x" + hx(frame[27]) + " */", "char line[96];",
        "tel_format_csv(&f, line, sizeof line);  /* \"" + line + "\\n\" */",
        "/* НЕ memcpy(buf, &f, sizeof f): після uint16_t seq компілятор вставить 2 байти «дірки» */"].forEach(function (l, i) {
        code.appendChild(h("span", { class: "ln" + (i === 2 || i === 4 ? " cur" : "") }, l));
      });
    }
    syncInputs();
    render();
  });
})();
