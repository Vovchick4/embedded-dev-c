/* Тема 4, урок 3. Конструктор і розбір кадру MAVLink 2: заголовок, payload little-endian,
 * обрізання нульових хвостових байтів (truncation), CRC-16/MCRF4XX з CRC_EXTRA.
 * Байти звірено з c_library_v2 (mavlink_msg_*_pack + mavlink_msg_to_send_buffer). */
(function () {
  "use strict";
  var h = EDC.h;

  // ---- MAVLink 2: кодування/розбір (звірено з c_library_v2) ----
  var TSZ = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4, i32: 4, f32: 4, c16: 16 };
  function crcAcc(b, crc) {
    var t = (b ^ (crc & 0xff)) & 0xff;
    t = (t ^ (t << 4)) & 0xff;
    return ((crc >> 8) ^ (t << 8) ^ (t << 3) ^ (t >> 4)) & 0xffff;
  }
  function layout(def) {
    var off = 0;
    return def.f.map(function (f) { var o = { n: f[0], t: f[1], off: off, sz: TSZ[f[1]] }; off += o.sz; return o; });
  }
  function fullLen(def) { return layout(def).reduce(function (a, f) { return a + f.sz; }, 0); }
  function putField(dv, f, v) {
    var o = f.off;
    switch (f.t) {
      case "u8": dv.setUint8(o, v & 0xff); break;
      case "i8": dv.setInt8(o, v); break;
      case "u16": dv.setUint16(o, v & 0xffff, true); break;
      case "i16": dv.setInt16(o, v, true); break;
      case "u32": dv.setUint32(o, v >>> 0, true); break;
      case "i32": dv.setInt32(o, v, true); break;
      case "f32": dv.setFloat32(o, v, true); break;
      case "c16": for (var i = 0; i < 16; i++) dv.setUint8(o + i, i < v.length ? v.charCodeAt(i) & 0x7f : 0); break;
    }
  }
  function getField(dv, f) {
    var o = f.off;
    switch (f.t) {
      case "u8": return dv.getUint8(o);
      case "i8": return dv.getInt8(o);
      case "u16": return dv.getUint16(o, true);
      case "i16": return dv.getInt16(o, true);
      case "u32": return dv.getUint32(o, true);
      case "i32": return dv.getInt32(o, true);
      case "f32": return dv.getFloat32(o, true);
      case "c16": var s = []; for (var i = 0; i < 16; i++) s.push(dv.getUint8(o + i)); return s;
    }
  }
  /* Повертає {bytes, len, full, lay}: як mavlink_msg_*_pack + mavlink_msg_to_send_buffer */
  function encode(id, def, vals, seq, sysid, compid) {
    var lay = layout(def), full = fullLen(def);
    var pl = new Uint8Array(full), dv = new DataView(pl.buffer);
    lay.forEach(function (f) { putField(dv, f, vals[f.n] === undefined ? (f.t === "c16" ? "" : 0) : vals[f.n]); });
    var len = full;
    while (len > 1 && pl[len - 1] === 0) len--;          /* _mav_trim_payload */
    var b = [0xFD, len, 0, 0, seq & 0xff, sysid & 0xff, compid & 0xff, id & 0xff, (id >> 8) & 0xff, (id >> 16) & 0xff];
    for (var i = 0; i < len; i++) b.push(pl[i]);
    var crc = 0xffff;
    for (i = 1; i < b.length; i++) crc = crcAcc(b[i], crc);
    crc = crcAcc(def.x, crc);
    b.push(crc & 0xff, crc >> 8);
    return { bytes: b, len: len, full: full, lay: lay, crc: crc };
  }
  function hex2(n) { return (n < 16 ? "0" : "") + n.toString(16).toUpperCase(); }
  function hexs(a) { return a.map(hex2).join(" "); }
  var DEFS = {
    0: { name: "HEARTBEAT", x: 50, f: [["custom_mode", "u32"], ["type", "u8"], ["autopilot", "u8"], ["base_mode", "u8"], ["system_status", "u8"], ["mavlink_version", "u8"]] },
    1: { name: "SYS_STATUS", x: 124, f: [["onboard_control_sensors_present", "u32"], ["onboard_control_sensors_enabled", "u32"], ["onboard_control_sensors_health", "u32"], ["load", "u16"], ["voltage_battery", "u16"], ["current_battery", "i16"], ["drop_rate_comm", "u16"], ["errors_comm", "u16"], ["errors_count1", "u16"], ["errors_count2", "u16"], ["errors_count3", "u16"], ["errors_count4", "u16"], ["battery_remaining", "i8"], ["onboard_control_sensors_present_extended", "u32"], ["onboard_control_sensors_enabled_extended", "u32"], ["onboard_control_sensors_health_extended", "u32"]] },
    11: { name: "SET_MODE", x: 89, f: [["custom_mode", "u32"], ["target_system", "u8"], ["base_mode", "u8"]] },
    22: { name: "PARAM_VALUE", x: 220, f: [["param_value", "f32"], ["param_count", "u16"], ["param_index", "u16"], ["param_id", "c16"], ["param_type", "u8"]] },
    23: { name: "PARAM_SET", x: 168, f: [["param_value", "f32"], ["target_system", "u8"], ["target_component", "u8"], ["param_id", "c16"], ["param_type", "u8"]] },
    33: { name: "GLOBAL_POSITION_INT", x: 104, f: [["time_boot_ms", "u32"], ["lat", "i32"], ["lon", "i32"], ["alt", "i32"], ["relative_alt", "i32"], ["vx", "i16"], ["vy", "i16"], ["vz", "i16"], ["hdg", "u16"]] },
    76: { name: "COMMAND_LONG", x: 152, f: [["param1", "f32"], ["param2", "f32"], ["param3", "f32"], ["param4", "f32"], ["param5", "f32"], ["param6", "f32"], ["param7", "f32"], ["command", "u16"], ["target_system", "u8"], ["target_component", "u8"], ["confirmation", "u8"]] },
    77: { name: "COMMAND_ACK", x: 143, f: [["command", "u16"], ["result", "u8"], ["progress", "u8"], ["result_param2", "i32"], ["target_system", "u8"], ["target_component", "u8"]] },
    86: { name: "SET_POSITION_TARGET_GLOBAL_INT", x: 5, f: [["time_boot_ms", "u32"], ["lat_int", "i32"], ["lon_int", "i32"], ["alt", "f32"], ["vx", "f32"], ["vy", "f32"], ["vz", "f32"], ["afx", "f32"], ["afy", "f32"], ["afz", "f32"], ["yaw", "f32"], ["yaw_rate", "f32"], ["type_mask", "u16"], ["target_system", "u8"], ["target_component", "u8"], ["coordinate_frame", "u8"]] }
  };

  var CSS =
    ".wid-t4-mavlink-frame .mf-tabs .btn[aria-pressed=true],.wid-t4-mavlink-frame .mf-msgs .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-t4-mavlink-frame .mf-form{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px 12px;margin:8px 0}" +
    ".wid-t4-mavlink-frame .mf-form label{display:flex;flex-direction:column;font-size:13px;color:var(--muted);gap:2px}" +
    ".wid-t4-mavlink-frame .mf-form input,.wid-t4-mavlink-frame .mf-form select{font:14px var(--mono);padding:4px 6px;min-width:0}" +
    ".wid-t4-mavlink-frame .mf-form label b{color:var(--text);font:600 13px var(--mono)}" +
    ".wid-t4-mavlink-frame .mf-hdr{grid-column:1/-1;font-size:13px;font-weight:600;margin-top:4px}" +
    ".wid-t4-mavlink-frame .mf-bytes{display:flex;flex-wrap:wrap;gap:3px;font:13px var(--mono);margin:8px 0}" +
    ".wid-t4-mavlink-frame .mf-b{min-width:30px;padding:3px 2px 2px;text-align:center;border:1px solid var(--line);border-radius:6px;background:var(--bg);cursor:default}" +
    ".wid-t4-mavlink-frame .mf-b small{display:block;font-size:9.5px;color:var(--muted);max-width:44px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
    ".wid-t4-mavlink-frame .mf-b.k-st{background:var(--bad-soft);border-color:var(--bad)}" +
    ".wid-t4-mavlink-frame .mf-b.k-hd{background:var(--surface-2)}" +
    ".wid-t4-mavlink-frame .mf-b.k-id{background:var(--warn-soft);border-color:var(--warn)}" +
    ".wid-t4-mavlink-frame .mf-b.k-pl{background:var(--accent-soft);border-color:var(--accent)}" +
    ".wid-t4-mavlink-frame .mf-b.k-pl2{background:var(--good-soft);border-color:var(--good)}" +
    ".wid-t4-mavlink-frame .mf-b.k-crc{background:var(--bad-soft);border-color:var(--bad);font-weight:700}" +
    ".wid-t4-mavlink-frame .mf-b.k-cut{opacity:.55;border-style:dashed;text-decoration:line-through}" +
    ".wid-t4-mavlink-frame .mf-b.hl{outline:2px solid var(--text);outline-offset:1px}" +
    ".wid-t4-mavlink-frame .mf-sum{font-size:14px;margin:6px 0;line-height:1.55}" +
    ".wid-t4-mavlink-frame .mf-sum code{font-family:var(--mono)}" +
    ".wid-t4-mavlink-frame .w-term{min-height:0;white-space:pre-wrap;word-break:break-all}" +
    ".wid-t4-mavlink-frame textarea{width:100%;box-sizing:border-box;font:14px var(--mono);min-height:64px;padding:6px}" +
    ".wid-t4-mavlink-frame .mf-tw{overflow-x:auto}" +
    ".wid-t4-mavlink-frame table{font:13px var(--mono);margin:6px 0;display:table;width:auto}" +
    ".wid-t4-mavlink-frame td,.wid-t4-mavlink-frame th{padding:3px 9px;white-space:nowrap}" +
    ".wid-t4-mavlink-frame .w-code{margin-top:8px}";

  // Повідомлення конструктора: які поля редагуються (решта = 0)
  var BUILD = {
    hb: { id: 0, label: "HEARTBEAT (0)", edit: [["custom_mode", "режим (4 = GUIDED)"], ["type", "MAV_TYPE (6 = GCS, 2 = квадро)"], ["autopilot", "MAV_AUTOPILOT (3 = ArduPilot, 8 = INVALID)"], ["base_mode", "біти; 128 = ARMED"], ["system_status", "MAV_STATE (4 = ACTIVE)"], ["mavlink_version", "3"]],
      def: { custom_mode: 0, type: 6, autopilot: 8, base_mode: 0, system_status: 4, mavlink_version: 3 }, hdr: [0, 245, 190],
      c: function (v, H) { return ["mavlink_msg_heartbeat_pack(" + H[1] + ", " + H[2] + ", &msg,", "        " + v.type + " /* type */, " + v.autopilot + " /* autopilot */, " + v.base_mode + " /* base_mode */,", "        " + v.custom_mode + " /* custom_mode */, " + v.system_status + " /* system_status */);"]; } },
    ss: { id: 1, label: "SYS_STATUS (1, спрощено)", edit: [["voltage_battery", "мВ; 65535 = невідомо"], ["current_battery", "сА (10 мА); -1 = невідомо"], ["battery_remaining", "%; -1 = невідомо"]],
      def: { voltage_battery: 12600, current_battery: 1530, battery_remaining: 87 }, hdr: [3, 1, 1],
      c: function (v, H) { return ["/* бітові маски датчиків, load, лічильники помилок і розширення = 0 */", "mavlink_msg_sys_status_pack(" + H[1] + ", " + H[2] + ", &msg, 0, 0, 0, 0,", "        " + v.voltage_battery + " /* voltage_battery, мВ */, " + v.current_battery + " /* current, сА */,", "        " + v.battery_remaining + " /* battery_remaining, % */, 0, 0, 0, 0, 0, 0, 0, 0, 0);"]; } },
    gp: { id: 33, label: "GLOBAL_POSITION_INT (33)", edit: [["time_boot_ms", "мс від старту"], ["lat", "градуси × 10⁷"], ["lon", "градуси × 10⁷"], ["alt", "мм над морем"], ["relative_alt", "мм над домом"], ["vx", "см/с, північ"], ["vy", "см/с, схід"], ["vz", "см/с, ВНИЗ"], ["hdg", "сотні градуса; 65535 = невідомо"]],
      def: { time_boot_ms: 123456, lat: 504501000, lon: 305234000, alt: 195000, relative_alt: 15000, vx: -150, vy: 230, vz: -200, hdg: 9000 }, hdr: [10, 1, 1],
      c: function (v, H) { return ["mavlink_msg_global_position_int_pack(" + H[1] + ", " + H[2] + ", &msg, " + v.time_boot_ms + ",", "        " + v.lat + ", " + v.lon + ",   /* lat, lon: градуси * 1e7 */", "        " + v.alt + ", " + v.relative_alt + ",   /* alt AMSL, relative_alt: мм */", "        " + v.vx + ", " + v.vy + ", " + v.vz + ", " + v.hdg + ");   /* см/с; hdg — сотні градуса */"]; } },
    cl: { id: 76, label: "COMMAND_LONG ARM (76)", edit: [["target_system", "кому: sysid"], ["target_component", "кому: compid"], ["command", "400 = ARM_DISARM"], ["confirmation", "0, 1, 2 — номер повтору"], ["param1", "1 = ARM, 0 = DISARM"], ["param2", "21196 = примусово (не треба!)"]],
      def: { target_system: 1, target_component: 1, command: 400, confirmation: 0, param1: 1, param2: 0 }, hdr: [0, 245, 190],
      c: function (v, H) { return ["mavlink_msg_command_long_pack(" + H[1] + ", " + H[2] + ", &msg, " + v.target_system + ", " + v.target_component + ",", "        " + v.command + " /* MAV_CMD_COMPONENT_ARM_DISARM */, " + v.confirmation + " /* confirmation */,", "        " + fnum(v.param1) + ", " + fnum(v.param2) + ", 0, 0, 0, 0, 0);   /* param1..param7 */"]; } }
  };
  var ORDER = ["hb", "ss", "gp", "cl"];
  var RANGE = { u8: [0, 255], i8: [-128, 127], u16: [0, 65535], i16: [-32768, 32767], u32: [0, 4294967295], i32: [-2147483648, 2147483647] };

  function fnum(x) { var s = String(x); return /[.e]/.test(s) ? s + "f" : s + ".0f"; }

  var EXAMPLES = [
    ["наш HEARTBEAT (урок 3)", "FD 09 00 00 00 F5 BE 00 00 00 00 00 00 00 06 08 00 04 03 1B 89"],
    ["HEARTBEAT автопілота", "FD 09 00 00 03 01 01 00 00 00 04 00 00 00 02 03 81 04 03 22 CC"],
    ["COMMAND_ACK (14 Б)", "FD 02 00 00 07 01 01 4D 00 00 90 01 42 B1"],
    ["MAVLink 1 від імітатора", "FE 09 00 01 01 00 00 00 00 00 02 03 01 03 03 6E 84"],
    ["зіпсований байт", "FD 09 00 00 00 F5 BE 00 00 00 00 00 00 00 06 08 00 04 07 1B 89"]
  ];

  EDC.register("t4-mavlink-frame", "кадр MAVLink 2 по байтах: зібрати і розібрати", function (body) {
    var wrap = h("div", { class: "wid-t4-mavlink-frame" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("t4-mavlink-frame", { tab: "build", msg: "hb" });
    var S = st.get();
    var tab = S.tab === "parse" ? "parse" : "build", cur = BUILD[S.msg] ? S.msg : "hb";
    var vals = {}, hdr = {};
    ORDER.forEach(function (k) { vals[k] = Object.assign({}, BUILD[k].def); hdr[k] = BUILD[k].hdr.slice(); });

    wrap.appendChild(h("p", { class: "w-hint" },
      "Обери повідомлення і зміни поля — під ними з'являться байти кадру саме такі, як дасть MAVLink C library. " +
      "Зроби останні поля нулями й подивись, як зменшується len (обрізання). Вкладка «Розібрати» — навпаки: встав байти й перевір CRC."));

    var tBuild = h("button", { type: "button", class: "btn", onclick: function () { tab = "build"; render(); } }, "Зібрати кадр");
    var tParse = h("button", { type: "button", class: "btn", onclick: function () { tab = "parse"; render(); } }, "Розібрати hex");
    wrap.appendChild(h("div", { class: "w-row mf-tabs", role: "group", "aria-label": "Режим" }, tBuild, tParse));

    // ---------- Конструктор ----------
    var paneB = h("div");
    var msgBtns = ORDER.map(function (k) {
      return h("button", { type: "button", class: "btn", "data-k": k, onclick: function () { cur = k; render(); } }, BUILD[k].label);
    });
    paneB.appendChild(h("div", { class: "w-row mf-msgs", role: "group", "aria-label": "Повідомлення" }, msgBtns));
    var form = h("div", { class: "mf-form" });
    var bytesBox = h("div", { class: "mf-bytes", "aria-label": "Байти кадру" });
    var sum = h("div", { class: "mf-sum", "aria-live": "polite" });
    var hexOut = h("div", { class: "w-term", "aria-label": "Кадр у hex" });
    var code = h("div", { class: "w-code", "aria-label": "Код на C" });
    var toParse = h("button", { type: "button", class: "btn", onclick: function () { ta.value = hexOut.textContent; tab = "parse"; render(); doParse(); } }, "Розібрати ці байти →");
    paneB.appendChild(form);
    paneB.appendChild(bytesBox);
    paneB.appendChild(sum);
    paneB.appendChild(hexOut);
    paneB.appendChild(h("div", { class: "w-row" }, toParse));
    paneB.appendChild(code);
    wrap.appendChild(paneB);

    function buildForm() {
      form.innerHTML = "";
      var b = BUILD[cur], def = DEFS[b.id], lay = layout(def);
      form.appendChild(h("div", { class: "mf-hdr" }, "Заголовок"));
      ["seq", "sysid", "compid"].forEach(function (n, i) {
        var inp = h("input", { type: "number", min: 0, max: 255, step: 1, value: hdr[cur][i], id: "mf-h-" + n, "data-f": n });
        inp.addEventListener("input", function () { hdr[cur][i] = clampInt(inp, 0, 255); update(); });
        form.appendChild(h("label", { for: "mf-h-" + n }, h("b", null, n), i === 0 ? "номер пакета 0..255" : i === 1 ? "хто надіслав: апарат" : "хто надіслав: пристрій", inp));
      });
      form.appendChild(h("div", { class: "mf-hdr" }, "Поля " + def.name));
      b.edit.forEach(function (e) {
        var f = lay.filter(function (x) { return x.n === e[0]; })[0];
        var inp = h("input", { type: "number", value: vals[cur][e[0]], id: "mf-f-" + e[0], "data-f": e[0], step: f.t === "f32" ? "any" : 1 });
        inp.addEventListener("input", function () {
          if (f.t === "f32") { var x = parseFloat(inp.value); vals[cur][e[0]] = isFinite(x) ? x : 0; }
          else { var r = RANGE[f.t]; vals[cur][e[0]] = clampInt(inp, r[0], r[1]); }
          update();
        });
        form.appendChild(h("label", { for: "mf-f-" + e[0] }, h("b", null, e[0] + " (" + ctype(f.t) + ")"), e[1], inp));
      });
    }
    function clampInt(inp, lo, hi) {
      var x = Math.round(Number(inp.value));
      if (!isFinite(x)) x = 0;
      var y = Math.min(hi, Math.max(lo, x));
      inp.style.borderColor = y !== x ? "var(--bad)" : "";
      inp.title = y !== x ? "Поза межами типу: обрізано до " + y : "";
      return y;
    }
    function ctype(t) { return { u8: "uint8_t", i8: "int8_t", u16: "uint16_t", i16: "int16_t", u32: "uint32_t", i32: "int32_t", f32: "float", c16: "char[16]" }[t]; }

    function cell(v, cls, lab, title, fld) {
      return h("span", { class: "mf-b " + cls, title: title, "data-fld": fld || "" }, hex2(v), h("small", null, lab));
    }
    function update() {
      var b = BUILD[cur], def = DEFS[b.id], H = hdr[cur];
      var r = encode(b.id, def, vals[cur], H[0], H[1], H[2]);
      bytesBox.innerHTML = "";
      var heads = [["k-st", "старт", "0xFD — початок MAVLink 2"], ["k-hd", "len", "довжина payload після обрізання"], ["k-hd", "incompat", "incompat_flags (біт 0 = підпис)"], ["k-hd", "compat", "compat_flags"], ["k-hd", "seq", "номер пакета"], ["k-hd", "sysid", "хто надіслав: апарат"], ["k-hd", "compid", "хто надіслав: пристрій"], ["k-id", "msgid₀", "msgid, молодший байт"], ["k-id", "msgid₁", "msgid, середній байт"], ["k-id", "msgid₂", "msgid, старший байт"]];
      heads.forEach(function (x, i) { bytesBox.appendChild(cell(r.bytes[i], x[0], x[1], x[2])); });
      // payload: повний, з позначкою обрізаних
      var pl = new Uint8Array(r.full), dv = new DataView(pl.buffer);
      r.lay.forEach(function (f) { putField(dv, f, vals[cur][f.n] === undefined ? 0 : vals[cur][f.n]); });
      r.lay.forEach(function (f, fi) {
        for (var k = 0; k < f.sz; k++) {
          var off = f.off + k, cut = off >= r.len;
          var lab = f.sz === 1 ? short(f.n) : short(f.n) + "[" + k + "]";
          bytesBox.appendChild(cell(pl[off], (fi % 2 ? "k-pl2" : "k-pl") + (cut ? " k-cut" : ""), lab,
            f.n + " (" + ctype(f.t) + "), байт " + k + " з " + f.sz + ", зсув у payload " + off + (cut ? " — НЕ передається (обрізано)" : ""), f.n));
        }
      });
      bytesBox.appendChild(cell(r.crc & 0xff, "k-crc", "CRC lo", "контрольна сума, молодший байт"));
      bytesBox.appendChild(cell(r.crc >> 8, "k-crc", "CRC hi", "контрольна сума, старший байт"));
      bytesBox.querySelectorAll("[data-fld]").forEach(function (el) {
        if (!el.dataset.fld) return;
        el.addEventListener("mouseenter", function () { hl(el.dataset.fld, true); });
        el.addEventListener("mouseleave", function () { hl(el.dataset.fld, false); });
      });
      var cutN = r.full - r.len;
      sum.innerHTML = "";
      sum.appendChild(h("div", null, "msgid " + b.id + " → байти ", h("code", null, hexs(r.bytes.slice(7, 10))), " (3 байти, little-endian). Payload: повна довжина " + r.full + " Б, ",
        cutN ? h("b", null, "обрізано " + cutN + " нульов" + (cutN === 1 ? "ий байт" : cutN < 5 ? "і байти" : "их байтів") + " у кінці") : "нічого не обрізано (останній байт не 0)",
        " → len = " + r.len + " (0x" + hex2(r.len) + ")."));
      sum.appendChild(h("div", null, "CRC-16/MCRF4XX від байта len до кінця payload + CRC_EXTRA = " + def.x + " → ", h("code", null, "0x" + hex2(r.crc >> 8) + hex2(r.crc & 0xff)), ", у кадрі молодший байт перший: ", h("code", null, hex2(r.crc & 0xff) + " " + hex2(r.crc >> 8)), "."));
      sum.appendChild(h("div", null, "Разом " + r.bytes.length + " Б = 10 заголовок + " + r.len + " payload + 2 CRC."));
      hexOut.textContent = hexs(r.bytes);
      var lines = ["mavlink_message_t msg;", "uint8_t buf[MAVLINK_MAX_PACKET_LEN];"].concat(b.c(vals[cur], H));
      lines.push("uint16_t len = mavlink_msg_to_send_buffer(buf, &msg);   /* len = " + r.bytes.length + " */");
      lines.push("/* seq = " + H[0] + " бібліотека бере з лічильника каналу MAVLINK_COMM_0 і сама збільшує */");
      code.innerHTML = "";
      lines.forEach(function (l) { code.appendChild(h("span", { class: "ln" }, l)); });
      st.set({ tab: tab, msg: cur });
    }
    function short(n) {
      var m = { custom_mode: "custom", mavlink_version: "ver", system_status: "status", base_mode: "base", autopilot: "autop", time_boot_ms: "time", relative_alt: "rel_alt", voltage_battery: "volt", current_battery: "curr", battery_remaining: "remain", target_system: "tgt_sys", target_component: "tgt_comp", confirmation: "confirm", command: "cmd" };
      if (m[n]) return m[n];
      if (/^onboard_control_sensors_(\w+?)(_extended)?$/.test(n)) { var mm = n.match(/^onboard_control_sensors_(\w+?)(_extended)?$/); return "sens_" + mm[1].slice(0, 4) + (mm[2] ? "X" : ""); }
      if (/^errors_count/.test(n)) return "err" + n.slice(-1);
      return n.length > 8 ? n.slice(0, 8) : n;
    }
    function hl(fld, on) {
      bytesBox.querySelectorAll(".mf-b").forEach(function (el) { if (el.dataset.fld === fld) el.classList.toggle("hl", on); });
    }

    // ---------- Розбір ----------
    var paneP = h("div");
    var ta = h("textarea", { id: "mf-hex", spellcheck: "false", "aria-label": "Байти кадру в hex" });
    var parseBtn = h("button", { type: "button", class: "btn primary", onclick: function () { doParse(); } }, "Розібрати");
    var res = h("div", { "aria-live": "polite" });
    paneP.appendChild(h("label", { for: "mf-hex", class: "w-hint" }, "Байти в hex (пробіли, коми, 0x — не заважають):"));
    paneP.appendChild(ta);
    paneP.appendChild(h("div", { class: "w-row" }, parseBtn, h("span", { class: "w-hint" }, "Приклади:"),
      EXAMPLES.map(function (e) { return h("button", { type: "button", class: "btn mf-ex", onclick: function () { ta.value = e[1]; doParse(); } }, e[0]); })));
    paneP.appendChild(res);
    wrap.appendChild(paneP);
    ta.value = EXAMPLES[0][1];

    function doParse() {
      res.innerHTML = "";
      var txt = ta.value.replace(/0x/gi, " ").replace(/[^0-9a-fA-F]+/g, " ").trim();
      var toks = txt ? txt.split(" ") : [];
      var bytes = [];
      for (var i = 0; i < toks.length; i++) {
        var t = toks[i];
        if (t.length > 2 && t.length % 2 === 0 && toks.length === 1) { for (var j = 0; j < t.length; j += 2) bytes.push(parseInt(t.substr(j, 2), 16)); }
        else if (t.length <= 2) bytes.push(parseInt(t, 16));
        else return bad("«" + t + "» — не байт: пиши по два hex-символи (FD 09 ...).");
      }
      if (!bytes.length) return bad("Порожньо. Встав байти або натисни приклад.");
      var v1 = bytes[0] === 0xFE;
      if (bytes[0] !== 0xFD && !v1) return bad("Перший байт 0x" + hex2(bytes[0]) + " — не 0xFD (MAVLink 2) і не 0xFE (MAVLink 1). mavlink_parse_char пропускатиме байти, доки не знайде старт.");
      var HL = v1 ? 6 : 10;
      if (bytes.length < HL + 2) return bad("Замало байтів: лише заголовок займає " + HL + " Б, ще 2 — CRC.");
      var len = bytes[1], need = HL + len + 2;
      if (bytes.length < need) return bad("len = " + len + ", отже кадр має бути " + need + " Б, а є " + bytes.length + ". Бібліотека чекала б решту байтів (TCP/UART — потік!).");
      var seq, sysid, compid, msgid, inc = 0, cmp = 0;
      if (v1) { seq = bytes[2]; sysid = bytes[3]; compid = bytes[4]; msgid = bytes[5]; }
      else { inc = bytes[2]; cmp = bytes[3]; seq = bytes[4]; sysid = bytes[5]; compid = bytes[6]; msgid = bytes[7] | (bytes[8] << 8) | (bytes[9] << 16); }
      var def = DEFS[msgid];
      var rows = [["старт", "0x" + hex2(bytes[0]), v1 ? "MAVLink 1: заголовок 6 Б, msgid 1 Б" : "MAVLink 2"], ["len", len, "байтів payload"]];
      if (!v1) { rows.push(["incompat_flags", "0x" + hex2(inc), inc & 1 ? "ПІДПИСАНИЙ: ще 13 Б підпису після CRC" : inc ? "невідомий біт — бібліотека відкине пакет" : "0 — без підпису"]); rows.push(["compat_flags", "0x" + hex2(cmp), ""]); }
      rows.push(["seq", seq, ""], ["sysid", sysid, sysid === 245 ? "наша програма-GCS" : sysid === 255 ? "Mission Planner / QGC" : sysid === 1 ? "дрон (автопілот або бортовий комп'ютер)" : ""], ["compid", compid, compid === 1 ? "MAV_COMP_ID_AUTOPILOT1" : compid === 190 ? "MAV_COMP_ID_MISSIONPLANNER" : compid === 191 ? "MAV_COMP_ID_ONBOARD_COMPUTER" : ""], ["msgid", msgid, def ? def.name : "невідоме цьому віджету"]);
      var rx = bytes[HL + len] | (bytes[HL + len + 1] << 8);
      var crcLine;
      if (def) {
        var crc = 0xffff;
        for (i = 1; i < HL + len; i++) crc = crcAcc(bytes[i], crc);
        crc = crcAcc(def.x, crc);
        var ok = crc === rx;
        rows.push(["CRC у кадрі", "0x" + hex2(rx >> 8) + hex2(rx & 0xff), ""]);
        rows.push(["CRC пораховано", "0x" + hex2(crc >> 8) + hex2(crc & 0xff), "від len до кінця payload + CRC_EXTRA " + def.x]);
        crcLine = ok ? h("p", { class: "w-ok" }, "CRC збіглася — mavlink_parse_char поверне 1, пакет прийнято.")
          : h("p", { class: "w-bad" }, "CRC НЕ збіглася — пакет зіпсовано в дорозі. Бібліотека мовчки відкине його і збільшить status.packet_rx_drop_count.");
      } else {
        crcLine = h("p", { class: "w-bad" }, "Для msgid " + msgid + " віджет не знає CRC_EXTRA, тому перевірити CRC не може — так само й бібліотека відкидає повідомлення, яких немає в її діалекті.");
      }
      res.appendChild(h("div", { class: "mf-tw" }, table(["Поле", "Значення", "Що це"], rows)));
      res.appendChild(crcLine);
      if (def) {
        var full = fullLen(def), pl = new Uint8Array(Math.max(full, len)), dv = new DataView(pl.buffer);
        for (i = 0; i < len; i++) pl[i] = bytes[HL + i];
        var frows = layout(def).map(function (f) {
          var v = getField(dv, f);
          if (f.t === "c16") v = "\"" + v.map(function (c) { return c ? String.fromCharCode(c) : ""; }).join("").replace(/\u0000/g, "") + "\"";
          else if (f.t === "f32") v = String(+v.toPrecision(7));
          return [f.n, ctype(f.t), v, f.off >= len ? "доповнено нулем (не передавалось)" : "зсув " + f.off];
        });
        res.appendChild(h("p", { class: "w-hint" }, "Поля " + def.name + " (як після mavlink_msg_" + def.name.toLowerCase() + "_decode). Повна довжина payload " + full + " Б, у кадрі " + len + " Б" + (len < full ? " — решту приймач доповнює нулями." : ".")));
        res.appendChild(h("div", { class: "mf-tw" }, table(["Поле", "Тип", "Значення", ""], frows)));
      }
    }
    function bad(msg) { res.innerHTML = ""; res.appendChild(h("p", { class: "w-bad" }, msg)); }
    function table(head, rows) {
      return h("table", null, h("thead", null, h("tr", null, head.map(function (x) { return h("th", null, x); }))),
        h("tbody", null, rows.map(function (r) { return h("tr", null, r.map(function (c) { return h("td", null, String(c)); })); })));
    }

    function render() {
      tBuild.setAttribute("aria-pressed", tab === "build" ? "true" : "false");
      tParse.setAttribute("aria-pressed", tab === "parse" ? "true" : "false");
      paneB.hidden = tab !== "build";
      paneP.hidden = tab !== "parse";
      msgBtns.forEach(function (x) { x.setAttribute("aria-pressed", x.dataset.k === cur ? "true" : "false"); });
      buildForm();
      update();
    }
    render();
    doParse();
    wrap.appendChild(h("p", { class: "w-hint" },
      "Наведи на байт payload — підсвітиться все поле. Перевір: HEARTBEAT нашої програми дає рівно FD 09 00 00 00 F5 BE 00 00 00 00 00 00 00 06 08 00 04 03 1B 89, як в уроці."));
  });
})();
