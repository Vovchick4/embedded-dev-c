/* Тема 4, урок 7. Панель параметрів як lesson07_params: межі й одиниці («товсті пальці», --force),
 * обмін PARAM_REQUEST_READ → PARAM_VALUE → PARAM_SET → PARAM_VALUE (справжні байти MAVLink 2),
 * пастка param_id[16] без '\0'. */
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
    20: { name: "PARAM_REQUEST_READ", x: 214, f: [["param_index", "i16"], ["target_system", "u8"], ["target_component", "u8"], ["param_id", "c16"]] },
    22: { name: "PARAM_VALUE", x: 220, f: [["param_value", "f32"], ["param_count", "u16"], ["param_index", "u16"], ["param_id", "c16"], ["param_type", "u8"]] },
    23: { name: "PARAM_SET", x: 168, f: [["param_value", "f32"], ["target_system", "u8"], ["target_component", "u8"], ["param_id", "c16"], ["param_type", "u8"]] }
  };

  var CSS =
    ".wid-t4-param-panel .pp-tw{overflow-x:auto}" +
    ".wid-t4-param-panel table{display:table;width:100%;font-size:13.5px;margin:6px 0;border-collapse:collapse}" +
    ".wid-t4-param-panel td,.wid-t4-param-panel th{padding:3px 7px;text-align:left;white-space:nowrap}" +
    ".wid-t4-param-panel td.pp-m{white-space:normal;color:var(--muted);font-size:12.5px;min-width:180px}" +
    ".wid-t4-param-panel td code{font-family:var(--mono)}" +
    ".wid-t4-param-panel tr.sel td{background:var(--accent-soft)}" +
    ".wid-t4-param-panel tr.chg td:nth-child(2){color:var(--accent-text);font-weight:700}" +
    ".wid-t4-param-panel .pp-ed{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:8px 0;background:var(--surface-2)}" +
    ".wid-t4-param-panel .pp-ed input[type=number],.wid-t4-param-panel .pp-ed input[type=text]{font:15px var(--mono);width:9em;padding:4px 6px}" +
    ".wid-t4-param-panel .pp-u{font-size:14px;margin:4px 0}" +
    ".wid-t4-param-panel .w-term{min-height:0;white-space:pre-wrap}" +
    ".wid-t4-param-panel .w-term:empty{display:none}" +
    ".wid-t4-param-panel .pp-pk{border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:8px;padding:5px 9px;margin:5px 0;font-size:13px}" +
    ".wid-t4-param-panel .pp-pk.in{border-left-color:var(--warn)}" +
    ".wid-t4-param-panel .pp-pk div{font:12px var(--mono);word-break:break-all;color:var(--muted)}" +
    ".wid-t4-param-panel .pp-id{display:flex;flex-wrap:wrap;gap:3px;font:13px var(--mono);margin:6px 0}" +
    ".wid-t4-param-panel .pp-c{min-width:28px;text-align:center;border:1px solid var(--line);border-radius:6px;padding:3px 1px;background:var(--bg)}" +
    ".wid-t4-param-panel .pp-c small{display:block;font-size:9.5px;color:var(--muted)}" +
    ".wid-t4-param-panel .pp-c.ch{background:var(--accent-soft);border-color:var(--accent)}" +
    ".wid-t4-param-panel .pp-c.z{background:var(--good-soft);border-color:var(--good)}" +
    ".wid-t4-param-panel .pp-c.over{background:var(--bad-soft);border-color:var(--bad);border-style:dashed}" +
    ".wid-t4-param-panel .w-code{margin:6px 0}";

  var T = { 2: "INT8", 4: "INT16", 6: "INT32", 9: "REAL32" };
  // ім'я, значення, межі з lesson07_params.c, тип (як у ArduCopter 4.x), що означає, перерахунок для людини
  var PARAMS = [
    ["WPNAV_SPEED", 1000, 50, 2000, 9, "швидкість між точками, см/с", function (v) { return v / 100 + " м/с"; }],
    ["RTL_ALT", 1500, 200, 8000, 6, "висота повернення додому, см", function (v) { return v / 100 + " м"; }],
    ["LAND_SPEED", 50, 20, 200, 4, "швидкість посадки, см/с", function (v) { return v / 100 + " м/с"; }],
    ["DISARM_DELAY", 10, 0, 127, 2, "вимкнути мотори на землі через, с", function (v) { return v ? v + " с" : "0 — вимкнено"; }],
    ["FENCE_ENABLE", 0, 0, 1, 2, "геозона: 0 вимк, 1 увімк", function (v) { return v ? "увімкнено" : "вимкнено"; }],
    ["FENCE_TYPE", 7, 0, 15, 2, "типи (біти): 1 висота, 2 коло, 4 полігон", function (v) { var b = []; if (v & 1) b.push("макс. висота"); if (v & 2) b.push("коло"); if (v & 4) b.push("полігон"); if (v & 8) b.push("мін. висота"); return b.join(" + ") || "нічого"; }],
    ["FENCE_RADIUS", 150, 30, 10000, 9, "радіус кола, м", function (v) { return v + " м"; }],
    ["FENCE_ALT_MAX", 100, 10, 1000, 9, "максимальна висота, м", function (v) { return v + " м"; }],
    ["BATT_CAPACITY", 5200, 100, 50000, 6, "ємність батареї, мА*год", function (v) { return v / 1000 + " А·год"; }],
    ["BATT_LOW_VOLT", 10.5, 0, 60, 9, "поріг «низький заряд», В", function (v) { return v ? v + " В (3S: " + (v / 3).toFixed(2) + " В/банку)" : "0 — вимкнено!"; }],
    ["BATT_FS_LOW_ACT", 0, 0, 5, 2, "дія: 0 нічого, 1 LAND, 2 RTL", function (v) { return ["нічого", "LAND", "RTL"][v] || "інша дія (див. документацію)"; }],
    ["FS_GCS_ENABLE", 0, 0, 7, 2, "failsafe втрати GCS", function (v) { return v ? "увімкнено (1 — RTL)" : "вимкнено"; }],
    ["SCR_ENABLE", 0, 0, 1, 2, "Lua-скрипти: 1 увімк", function (v) { return v ? "увімкнено (після перезавантаження!)" : "вимкнено"; }],
    ["SIM_BATT_VOLTAGE", 12.6, 0, 60, 9, "SITL: напруга батареї, В", function (v) { return v + " В"; }],
    ["SIM_WIND_SPD", 0, 0, 30, 9, "SITL: швидкість вітру, м/с", function (v) { return v + " м/с"; }]
  ];
  var REBOOT = { SCR_ENABLE: 1 };

  function g(x) { // як %g у printf
    if (x === 0) return "0";
    var s = Number(x).toPrecision(6);
    if (s.indexOf("e") < 0 && s.indexOf(".") >= 0) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s;
  }

  EDC.register("t4-param-panel", "параметри автопілота: одиниці, межі, PARAM_SET і param_id[16]", function (body) {
    var wrap = h("div", { class: "wid-t4-param-panel" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var vals = {}, orig = {};
    PARAMS.forEach(function (p) { vals[p[0]] = p[1]; orig[p[0]] = p[1]; });
    var sel = 1, seqO = 0, seqI = 0;

    wrap.appendChild(h("p", { class: "w-hint" },
      "Обери параметр і впиши значення — як ./lesson07_params ІМ'Я ЗНАЧЕННЯ. Спробуй RTL_ALT = 15 (думав «метри»?) " +
      "і WPNAV_SPEED = 5. Нижче — пакети обміну і пастка param_id[16]."));

    var tbody = h("tbody");
    wrap.appendChild(h("div", { class: "pp-tw" }, h("table", null,
      h("thead", null, h("tr", null, h("th", null, "Параметр"), h("th", null, "Значення"), h("th", null, "Для людини"), h("th", null, "Межі"), h("th", null, "Що означає"))), tbody)));
    wrap.appendChild(h("p", { class: "w-hint", style: "margin:0" }, "Значення — як у виводі уроку; у твоєму SITL можуть відрізнятися. Тип (INT8/INT16/INT32/REAL32) — як в ArduCopter 4.x; точний тип автопілот повідомляє в PARAM_VALUE."));

    var nameEl = h("code");
    var valIn = h("input", { type: "number", step: "any", id: "pp-val" });
    var force = h("input", { type: "checkbox", id: "pp-force" });
    var unit = h("div", { class: "pp-u", "aria-live": "polite" });
    var out = h("div", { class: "w-term", "aria-live": "polite" });
    var pkts = h("div");
    var setBtn = h("button", { type: "button", class: "btn primary", onclick: doSet }, "Записати (PARAM_SET)");
    valIn.addEventListener("input", preview);
    valIn.addEventListener("keydown", function (e) { if (e.key === "Enter") doSet(); });
    wrap.appendChild(h("div", { class: "pp-ed" },
      h("div", { class: "w-row" }, h("label", { for: "pp-val" }, "./lesson07_params ", nameEl, " "), valIn,
        h("label", { for: "pp-force", style: "font-size:14px;display:flex;gap:5px;align-items:center" }, force, "--force"), setBtn),
      unit, out, pkts));

    function rowsPaint() {
      tbody.innerHTML = "";
      PARAMS.forEach(function (p, i) {
        var b = h("button", { type: "button", class: "btn", style: "padding:2px 8px;font:13px var(--mono)", "data-p": p[0], onclick: function () { sel = i; valIn.value = vals[p[0]]; rowsPaint(); preview(); out.textContent = ""; pkts.innerHTML = ""; valIn.focus(); } }, p[0]);
        tbody.appendChild(h("tr", { class: (i === sel ? "sel" : "") + (vals[p[0]] !== orig[p[0]] ? " chg" : "") },
          h("td", null, b), h("td", null, h("code", null, g(vals[p[0]]))), h("td", null, p[6](vals[p[0]])),
          h("td", null, h("code", null, g(p[2]) + ".." + g(p[3]))), h("td", { class: "pp-m" }, p[5] + " · " + T[p[4]])));
      });
      nameEl.textContent = PARAMS[sel][0];
    }
    function preview() {
      var p = PARAMS[sel], v = Number(valIn.value);
      unit.innerHTML = "";
      if (valIn.value === "" || !isFinite(v)) { unit.textContent = "Впиши число."; return; }
      var inR = v >= p[2] && v <= p[3];
      unit.appendChild(h("span", null, p[0] + " = " + g(v) + " → " + p[6](v) + "  "));
      unit.appendChild(h("span", { class: inR ? "w-ok" : "w-bad" }, inR ? "у розумних межах" : "поза межами " + g(p[2]) + ".." + g(p[3])));
      if (p[4] !== 9 && !Number.isInteger(v)) unit.appendChild(h("div", { class: "w-bad" }, "Параметр цілий (" + T[p[4]] + "), а значення дробове — підозріло. Перевір, що мав на увазі."));
      var f = Math.fround(v);
      if (f !== v) unit.appendChild(h("div", { class: "w-hint" }, "У MAVLink значення завжди float: " + g(v) + " → " + f.toPrecision(9) + ". Тому drone_param_set порівнює з допуском: fabsf(отримане − записане) < 1e-3f."));
    }
    function pk(dir, id, v, note) {
      var r = dir === "out" ? encode(id, DEFS[id], v, seqO++, 245, 190) : encode(id, DEFS[id], v, seqI++, 1, 1);
      pkts.appendChild(h("div", { class: "pp-pk" + (dir === "in" ? " in" : "") },
        h("b", null, (dir === "out" ? "→ " : "← ") + DEFS[id].name), " " + note + " (" + r.bytes.length + " Б)", h("div", null, hexs(r.bytes))));
    }
    function doSet() {
      var p = PARAMS[sel], name = p[0], v = Number(valIn.value);
      pkts.innerHTML = "";
      if (valIn.value === "" || !isFinite(v)) { out.textContent = "Використання: ./lesson07_params [ІМ'Я ЗНАЧЕННЯ [--force]] [--url АДРЕСА]"; return; }
      var L = ["Автопілот знайдено (sysid 1)"];
      if (!force.checked && (v < p[2] || v > p[3])) {
        L.push(name + " = " + g(v) + " поза розумними межами " + g(p[2]) + ".." + g(p[3]) + " (" + p[5] + ").");
        L.push("Перевір одиниці! Якщо впевнений — додай --force.");
        out.textContent = L.join("\n");
        pkts.appendChild(h("p", { class: "w-hint" }, "Жодного пакета не надіслано: перевірка — у нашій програмі, до PARAM_SET. Помилка одиниць на справжньому дроні коштує дорожче за зайве підтвердження."));
        return;
      }
      var old = vals[name], f = Math.fround(v);
      var stored = p[4] === 9 ? f : v; // для цілих не вигадуємо, що зробить автопілот з дробом
      L.push(name + ": було " + g(old));
      vals[name] = +g(stored);
      L.push(name + " = " + g(v) + " -> збережено");
      if (REBOOT[name]) L.push("(" + name + " діє лише після перезавантаження автопілота — у SITL перезапусти run_sitl.sh)");
      if (force.checked && (v < p[2] || v > p[3])) L.push("УВАГА: записано з --force поза розумними межами: " + p[6](v));
      out.textContent = L.join("\n");
      var cnt = 1300, idx = 100 + sel; // param_count / param_index умовні
      pk("out", 20, { param_index: -1, target_system: 1, target_component: 1, param_id: name }, "param_index = -1: шукати за іменем");
      pk("in", 22, { param_value: old, param_count: cnt, param_index: idx, param_id: name, param_type: p[4] }, "param_value = " + g(old) + ", param_type = " + p[4] + " (" + T[p[4]] + ")");
      pk("out", 23, { param_value: v, target_system: 1, target_component: 1, param_id: name, param_type: p[4] }, "param_value = " + g(v) + " (float)");
      pk("in", 22, { param_value: v, param_count: cnt, param_index: idx, param_id: name, param_type: p[4] }, "нове значення — це і є підтвердження");
      pkts.appendChild(h("p", { class: "w-hint" }, "param_count і param_index тут умовні. Окремого ACK у PARAM_SET немає; якщо параметра не існує, ArduPilot мовчить — тому тайм-аут і повтор."));
      rowsPaint();
    }

    // ---- пастка param_id[16] ----
    wrap.appendChild(h("h4", { style: "margin:14px 0 4px;font-size:15px" }, "Пастка param_id[16]"));
    var idIn = h("input", { type: "text", id: "pp-id", maxlength: 24, value: "RC_OVERRIDE_TIME", spellcheck: "false", style: "font:15px var(--mono);width:14em" });
    var cells = h("div", { class: "pp-id", "aria-label": "Байти поля param_id" });
    var idMsg = h("div", { class: "w-term", "aria-live": "polite" });
    var idCode = h("div", { class: "w-code" });
    idIn.addEventListener("input", idPaint);
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: "pp-id", style: "font-size:14px" }, "Ім'я в PARAM_VALUE:"), idIn,
      ["RTL_ALT", "WPNAV_SPEED", "BATT_LOW_TIMER", "RC_OVERRIDE_TIME"].map(function (n) {
        return h("button", { type: "button", class: "btn", onclick: function () { idIn.value = n; idPaint(); } }, n + " (" + n.length + ")");
      })));
    wrap.appendChild(cells);
    wrap.appendChild(idMsg);
    wrap.appendChild(idCode);
    function idPaint() {
      var n = idIn.value.replace(/[^\x20-\x7e]/g, "");
      cells.innerHTML = "";
      for (var i = 0; i < 16; i++) {
        var c = i < n.length ? n[i] : null;
        cells.appendChild(h("span", { class: "pp-c " + (c ? "ch" : "z") }, c ? c : "\\0", h("small", null, String(i))));
      }
      cells.appendChild(h("span", { class: "pp-c over", title: "наступне поле PARAM_VALUE — param_type" }, "09", h("small", null, "type")));
      var L = [];
      if (n.length > 16) {
        L.push("Ім'я параметра не довше 16 символів (" + n.length + "). fill_param_id() поверне false — нічого не надсилаємо.");
      } else if (n.length === 16) {
        L.push("16 символів: '\\0' у масиві НЕМАЄ.");
        L.push("printf(\"%s\", pv.param_id) читатиме далі: байт 0x09 (param_type), потім що завгодно в пам'яті —");
        L.push("невизначена поведінка. strcmp() так само вийде за межі масиву.");
      } else {
        L.push(n.length + " символів + " + (16 - n.length) + " нулів: '\\0' є, printf/strcmp працюють. Але покладатися на це не можна —");
        L.push("наступне 16-символьне ім'я зламає програму.");
      }
      L.push("");
      L.push("І навпаки, при надсиланні: mavlink_msg_param_set_pack() копіює рівно 16 байтів з вказівника.");
      L.push("Передаси літерал \"RTL_ALT\" (8 байтів) — бібліотека прочитає ще 8 байтів за ним (перевірено: у пакет потрапляє сміття).");
      idMsg.textContent = L.join("\n");
      idCode.innerHTML = "";
      ["/* прийом: копія в буфер на 17 */", "char name[17];", "memcpy(name, pv.param_id, 16);", "name[16] = '\\0';           /* тепер це завжди рядок */", "",
        "/* надсилання: fill_param_id() з common/drone.c */", "char id[16];", "memset(id, 0, 16);", "memcpy(id, \"" + (n.length <= 16 ? n : n.slice(0, 16) + "…") + "\", " + Math.min(n.length, 16) + ");   /* при 16 '\\0' не влізе — і це нормально */"].forEach(function (l, i) {
        idCode.appendChild(h("span", { class: "ln" + (n.length === 16 && i === 3 ? " cur" : "") }, l || " "));
      });
    }

    valIn.value = vals[PARAMS[sel][0]];
    rowsPaint();
    preview();
    idPaint();
  });
})();
