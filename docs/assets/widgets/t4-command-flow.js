/* Тема 4, урок 5. Послідовність керування як діаграма станів: GUIDED → ARM (з повторами) →
 * TAKEOFF → висота → SET_POSITION_TARGET_GLOBAL_INT → LAND → DISARM. Симулятор автопілота відповідає
 * COMMAND_ACK; байти пакетів — справжні MAVLink 2 (звірено з c_library_v2). */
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
    11: { name: "SET_MODE", x: 89, f: [["custom_mode", "u32"], ["target_system", "u8"], ["base_mode", "u8"]] },
    76: { name: "COMMAND_LONG", x: 152, f: [["param1", "f32"], ["param2", "f32"], ["param3", "f32"], ["param4", "f32"], ["param5", "f32"], ["param6", "f32"], ["param7", "f32"], ["command", "u16"], ["target_system", "u8"], ["target_component", "u8"], ["confirmation", "u8"]] },
    77: { name: "COMMAND_ACK", x: 143, f: [["command", "u16"], ["result", "u8"], ["progress", "u8"], ["result_param2", "i32"], ["target_system", "u8"], ["target_component", "u8"]] },
    86: { name: "SET_POSITION_TARGET_GLOBAL_INT", x: 5, f: [["time_boot_ms", "u32"], ["lat_int", "i32"], ["lon_int", "i32"], ["alt", "f32"], ["vx", "f32"], ["vy", "f32"], ["vz", "f32"], ["afx", "f32"], ["afy", "f32"], ["afz", "f32"], ["yaw", "f32"], ["yaw_rate", "f32"], ["type_mask", "u16"], ["target_system", "u8"], ["target_component", "u8"], ["coordinate_frame", "u8"]] }
  };

  var CSS =
    ".wid-t4-command-flow .cf-states{display:flex;flex-wrap:wrap;gap:4px;align-items:center;margin:8px 0;font-size:12.5px}" +
    ".wid-t4-command-flow .cf-st{padding:5px 8px;border:1px solid var(--line);border-radius:999px;background:var(--bg);color:var(--muted)}" +
    ".wid-t4-command-flow .cf-st.done{color:var(--text);border-color:var(--good);background:var(--good-soft)}" +
    ".wid-t4-command-flow .cf-st.now{color:var(--text);border-color:var(--accent);background:var(--accent-soft);font-weight:700}" +
    ".wid-t4-command-flow .cf-ar{color:var(--muted)}" +
    ".wid-t4-command-flow .cf-steps{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:6px;margin:8px 0}" +
    ".wid-t4-command-flow .cf-steps .btn{text-align:left;font-size:13.5px;padding:7px 10px}" +
    ".wid-t4-command-flow .cf-steps .btn small{display:block;word-break:break-all;color:var(--muted);font-size:11.5px;font-family:var(--mono)}" +
    ".wid-t4-command-flow .cf-tel{display:flex;flex-wrap:wrap;gap:6px 16px;font:13px var(--mono);padding:8px 10px;border-radius:8px;background:var(--surface-2);margin:8px 0}" +
    ".wid-t4-command-flow .cf-tel b{font-weight:700}" +
    ".wid-t4-command-flow .cf-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:start}" +
    "@media (max-width:860px){.wid-t4-command-flow .cf-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-t4-command-flow .cf-pk{border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin:6px 0;font-size:13px}" +
    ".wid-t4-command-flow .cf-pk.out{border-left:4px solid var(--accent)}" +
    ".wid-t4-command-flow .cf-pk.in{border-left:4px solid var(--warn)}" +
    ".wid-t4-command-flow .cf-pk.lost{opacity:.6;border-style:dashed}" +
    ".wid-t4-command-flow .cf-pk .cf-hx{font:12px var(--mono);word-break:break-all;color:var(--muted);margin-top:3px}" +
    ".wid-t4-command-flow .cf-pk .cf-f{font:12.5px var(--mono)}" +
    ".wid-t4-command-flow .w-term{min-height:200px;max-height:320px;overflow-y:auto;white-space:pre-wrap}" +
    ".wid-t4-command-flow .w-code{margin:6px 0}" +
    ".wid-t4-command-flow .cf-res{display:flex;flex-wrap:wrap;gap:4px;font:11.5px var(--mono);margin:4px 0}" +
    ".wid-t4-command-flow .cf-res span{padding:2px 6px;border:1px solid var(--line);border-radius:6px}" +
    ".wid-t4-command-flow .cf-res span.on{border-color:var(--text);font-weight:700;background:var(--surface-2)}" +
    ".wid-t4-command-flow .cf-opts{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px}" +
    ".wid-t4-command-flow .cf-opts label{display:flex;gap:6px;align-items:center}";

  var RES = ["ACCEPTED", "TEMPORARILY_REJECTED", "DENIED", "UNSUPPORTED", "FAILED"];
  var MODE = { 0: "STABILIZE", 4: "GUIDED", 9: "LAND" };
  var HOME = { lat: 50.4501, lon: 30.5234 };
  var R_E = 6371000;
  function offset(n, e) { // geo_offset_m з common/geo.c
    var d = Math.PI / 180;
    return { lat: HOME.lat + (n / R_E) / d, lon: HOME.lon + (e / (R_E * Math.cos(HOME.lat * d))) / d };
  }
  function e7(x) { return x < 0 ? -Math.round(-x * 1e7) : Math.round(x * 1e7); }
  var TGT = offset(50, 30);
  var TYPE_MASK = 0x0DF8;
  var STATES = ["STABILIZE, DISARMED", "GUIDED", "ARMED", "у повітрі 10 м", "летить у точку", "LAND", "сіли, DISARMED"];

  EDC.register("t4-command-flow", "команди керування: GUIDED → ARM → TAKEOFF → точка → LAND", function (body) {
    var wrap = h("div", { class: "wid-t4-command-flow" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var S;
    function reset() {
      S = { t: 3, mode: 0, armed: false, armedAt: 0, alt: 0, flying: false, n: 0, e: 0, goto: false, landing: false, done: false,
        seqOut: 0, seqIn: 0, armTry: 0, log: ["Підключаюся до tcp:127.0.0.1:5762 ...", "Автопілот знайдено (sysid 1)."] };
    }
    reset();

    wrap.appendChild(h("p", { class: "w-hint" },
      "Ти — програма lesson05. Натискай кроки в будь-якому порядку: симулятор ArduCopter відповідає, як справжній. " +
      "Спробуй ARM одразу після старту (EKF ще «прогрівається»), TAKEOFF без GUIDED, а після ARM почекай понад 10 с."));

    var states = h("div", { class: "cf-states", "aria-label": "Стан дрона" });
    var tel = h("div", { class: "cf-tel", "aria-live": "polite" });
    wrap.appendChild(states);
    wrap.appendChild(tel);

    var optSetMode = h("input", { type: "checkbox", id: "cf-sm" });
    var optLoss = h("input", { type: "checkbox", id: "cf-loss" });
    wrap.appendChild(h("div", { class: "cf-opts" },
      h("label", { for: "cf-sm" }, optSetMode, "режим старим повідомленням SET_MODE (без ACK)"),
      h("label", { for: "cf-loss" }, optLoss, "радіоканал губить перший пакет команди")));

    var STEPS = [
      ["mode4", "Режим GUIDED", "DO_SET_MODE p2=4"],
      ["arm", "ARM", "COMMAND_LONG 400, p1=1"],
      ["spin3", "Почекати 3 с", "drone_spin(&d, 3000)"],
      ["takeoff", "TAKEOFF 10 м", "COMMAND_LONG 22, p7=10"],
      ["waitalt", "Чекати висоту", "rel_alt ≥ 95 % (9.5 м)"],
      ["goto", "Летіти: 50 м пн, 30 м сх", "SET_POSITION_TARGET_GLOBAL_INT"],
      ["waitgo", "Чекати «долетіли»", "відстань < 2 м"],
      ["land", "LAND", "DO_SET_MODE p2=9"],
      ["waitdis", "Чекати DISARM", "drone_wait_disarmed"]
    ];
    var btns = STEPS.map(function (s) {
      return h("button", { type: "button", class: "btn", "data-step": s[0], onclick: function () { act(s[0]); } }, s[1], h("small", null, s[2]));
    });
    wrap.appendChild(h("div", { class: "cf-steps", role: "group", "aria-label": "Кроки програми" }, btns));
    wrap.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn bad", onclick: function () { reset(); detail.innerHTML = ""; detail.appendChild(h("p", { class: "w-hint" }, "SITL перезапущено. Час від старту — 3 с.")); paint(); } }, "Перезапустити SITL")));

    var term = h("div", { class: "w-term", "aria-label": "Вивід програми", "aria-live": "polite" });
    var detail = h("div", { "aria-live": "polite" });
    wrap.appendChild(h("div", { class: "cf-grid" },
      h("div", null, h("div", { class: "w-hint" }, "Пакети і код останнього кроку:"), detail),
      h("div", null, h("div", { class: "w-hint" }, "Вивід програми:"), term)));
    detail.appendChild(h("p", { class: "w-hint" }, "Натисни перший крок."));

    function log(s) { S.log.push(s); }
    function code(lines) { var c = h("div", { class: "w-code" }); lines.forEach(function (l) { c.appendChild(h("span", { class: "ln" }, l)); }); detail.appendChild(c); }
    function pk(dir, id, vals, note, lost) {
      var def = DEFS[id];
      var r = dir === "out" ? encode(id, def, vals, S.seqOut++, 245, 190) : encode(id, def, vals, S.seqIn++, 1, 1);
      var shown = Object.keys(vals).filter(function (k) { return vals[k] !== 0 || k === "result" || k === "confirmation"; })
        .map(function (k) { return k + "=" + (typeof vals[k] === "number" && !Number.isInteger(vals[k]) ? vals[k].toFixed(1) : vals[k]); }).join(", ");
      detail.appendChild(h("div", { class: "cf-pk " + dir + (lost ? " lost" : "") },
        h("div", null, h("b", null, (dir === "out" ? "→ " : "← ") + def.name), " (msgid " + id + ", " + r.bytes.length + " Б, len " + r.len + " з " + r.full + ")" + (note ? " — " + note : "")),
        h("div", { class: "cf-f" }, shown), h("div", { class: "cf-hx" }, hexs(r.bytes))));
    }
    function resRow(res) {
      detail.appendChild(h("div", { class: "cf-res", "aria-label": "MAV_RESULT" }, RES.map(function (n, i) { return h("span", { class: i === res ? "on" : "" }, i + " " + n); })));
    }
    /* COMMAND_LONG + COMMAND_ACK, як drone_command(): до 3 спроб, confirmation 0,1,2 */
    function command(cmd, p, decide) {
      var lose = optLoss.checked;
      var conf = 0;
      if (lose) {
        pk("out", 76, cl(cmd, p, conf), "загубився в радіоканалі", true);
        log("  (немає ACK за 1500 мс — повтор, confirmation " + (conf + 1) + ")");
        S.t += 1.5; tick(1.5);
        conf++;
      }
      pk("out", 76, cl(cmd, p, conf));
      var res = decide();
      pk("in", 77, { command: cmd, result: res, progress: 0, result_param2: 0, target_system: 245, target_component: 190 }, MAV_NAME(res));
      resRow(res);
      return res;
    }
    function MAV_NAME(r) { return "result " + r + " = MAV_RESULT_" + RES[r]; }
    function cl(cmd, p, conf) {
      var v = { param1: p[0] || 0, param2: p[1] || 0, param3: 0, param4: 0, param5: 0, param6: 0, param7: p[6] || 0, command: cmd, target_system: 1, target_component: 1, confirmation: conf };
      return v;
    }
    function text(s) { log("  [автопілот] " + s); }
    // фізика й автоматика автопілота за dt секунд
    function tick(dt) {
      var steps = Math.round(dt * 2);
      for (var i = 0; i < steps; i++) {
        var d = 0.5;
        if (S.armed && !S.flying && S.mode !== 9 && S.t - S.armedAt > 10) {
          S.armed = false; text("Disarming motors"); log("  (мотори крутились на землі довше DISARM_DELAY = 10 с — автопілот вимкнув їх сам)");
        }
        if (S.flying && S.mode === 4 && !S.landing && S.alt < 10) S.alt = Math.min(10, S.alt + 2.5 * d);
        if (S.flying && S.mode === 4 && S.goto) {
          var dn = 50 - S.n, de = 30 - S.e, dist = Math.sqrt(dn * dn + de * de), step = 10 * d;
          if (dist <= step) { S.n = 50; S.e = 30; } else { S.n += dn / dist * step; S.e += de / dist * step; }
        }
        if (S.flying && S.mode === 9) {
          S.alt = Math.max(0, S.alt - (S.alt > 10 ? 1.5 : 0.5) * d);
          if (S.alt <= 0) { S.flying = false; S.armed = false; S.done = true; text("Land complete"); text("Disarming motors"); }
        }
      }
    }
    function dist() { var dn = 50 - S.n, de = 30 - S.e; return Math.sqrt(dn * dn + de * de); }
    function setMode(m) {
      var name = MODE[m];
      var allowed = !(m === 4 && S.t < 10);
      if (optSetMode.checked) {
        pk("out", 11, { custom_mode: m, target_system: 1, base_mode: 1 }, "ACK не буде");
        code(["mavlink_msg_set_mode_pack(sysid, compid, &msg, target_system,", "                        MAV_MODE_FLAG_CUSTOM_MODE_ENABLED, " + m + ");", "/* потім чекаємо, поки custom_mode у HEARTBEAT стане " + m + " */"]);
        if (allowed) { S.mode = m; log("Режим " + name + " (побачили custom_mode " + m + " у HEARTBEAT)."); }
        else { text("Mode change to GUIDED failed: requires position"); log("Режим не змінився: у HEARTBEAT досі custom_mode " + S.mode + ". ACK немає — дізнались лише з телеметрії."); }
        S.t += 1; tick(1);
        return allowed;
      }
      var r = command(176, [1, m], function () { return allowed ? 0 : 4; });
      code(["int r = drone_command(d, MAV_CMD_DO_SET_MODE, MAV_MODE_FLAG_CUSTOM_MODE_ENABLED,", "                      " + (m === 4 ? "COPTER_GUIDED /* 4 */" : "COPTER_LAND /* 9 */") + ", 0, 0, 0, 0, 0, 1000);   /* r = " + r + " */"]);
      if (r === 0) { S.mode = m; log("Режим " + name + "."); }
      else { text("Mode change to GUIDED failed: requires position"); log("Режим " + name + ": відмова (FAILED)"); }
      S.t += 1; tick(1);
      return r === 0;
    }

    function act(k) {
      if (S.done && k !== "waitdis") { /* після посадки можна почати знову */ }
      detail.innerHTML = "";
      if (k === "mode4") {
        if (S.flying && S.mode === 9) { log("Вже сідаємо — GUIDED під час посадки не вмикаємо."); }
        setMode(4);
      } else if (k === "arm") {
        if (S.armed) { log("Мотори вже увімкнено."); detail.appendChild(h("p", { class: "w-hint" }, "ARM не потрібен: armed = true (біт 128 у base_mode).")); }
        else {
          S.armTry++;
          var ready = S.t >= 25;
          var r = command(400, [1], function () { return ready ? 0 : 4; });
          code(["int r = drone_command(&d, MAV_CMD_COMPONENT_ARM_DISARM, 1, 0, 0, 0, 0, 0, 0, 1500);", "if (r == MAV_RESULT_ACCEPTED) { drone_spin(&d, 500); armed = d.armed; }", "if (!armed) { drone_spin(&d, 3000); }   /* чекаємо, АЛЕ читаємо повідомлення! */"]);
          if (ready) { S.armed = true; S.armedAt = S.t; text("Arming motors"); log("ARM: успішно (спроба " + S.armTry + ")"); S.armTry = 0; S.t += 0.5; tick(0.5); }
          else {
            text("PreArm: EKF3 waiting for GPS config data");
            log("ARM: відмова (FAILED), спроба " + S.armTry + "/10");
            detail.appendChild(h("p", null, h("span", { class: "w-bad" }, "Pre-arm checks не пройдено. "), "EKF ще не готовий (у SITL — перші десятки секунд). Не здавайся і не вимикай ARMING_CHECK: почекай 3 с і повтори. Зараз t = " + S.t.toFixed(1) + " с."));
          }
        }
      } else if (k === "spin3") {
        code(["drone_spin(&d, 3000);   /* 3 с читаємо HEARTBEAT, позицію, STATUSTEXT — стан свіжий */"]);
        S.t += 3; tick(3);
        log("(минуло 3 с, t = " + S.t.toFixed(1) + " с)");
        detail.appendChild(h("p", { class: "w-hint" }, "Не sleep(3): за ці 3 с прийдуть десятки повідомлень, їх треба прочитати, інакше стан застаріє, а буфер сокета переповниться."));
      } else if (k === "takeoff") {
        var ok = S.mode === 4 && S.armed && !S.flying;
        var why = S.mode !== 4 ? "режим не GUIDED" : !S.armed ? "мотори не увімкнено" : S.flying ? "вже в повітрі" : "";
        var rt = command(22, [0, 0, 0, 0, 0, 0, 10], function () { return ok ? 0 : 4; });
        code(["drone_command(&d, MAV_CMD_NAV_TAKEOFF, 0, 0, 0, 0, 0, 0, 10.0f /* p7: висота, м */, 1500);   /* " + RES[rt] + " */"]);
        if (ok) { S.flying = true; log("Злітаю на 10 м ..."); detail.appendChild(h("p", null, h("span", { class: "w-ok" }, "ACCEPTED "), "означає «прийняв команду», а не «злетів». Висоту перевіряємо телеметрією.")); }
        else { log("TAKEOFF: відмова (FAILED) — " + why); detail.appendChild(h("p", null, h("span", { class: "w-bad" }, "FAILED: "), why + ". Порядок: GUIDED → ARM → одразу TAKEOFF.")); }
        S.t += 0.5; tick(0.5);
      } else if (k === "waitalt") {
        code(["for (int s = 0; s < 40 && d.rel_alt_m < 10.0 * 0.95; s++) {", "    drone_spin(&d, 1000);", "}"]);
        var it = 0;
        while (it < 40 && S.alt < 9.5) { log("  висота " + S.alt.toFixed(1) + " м"); S.t += 1; tick(1); it++; if (!S.flying && !S.armed) break; }
        if (S.alt >= 9.5) { log("  висота " + S.alt.toFixed(1) + " м"); log("Висоту набрано."); }
        else { log("Висоти не дочекались за " + it + " с (тайм-аут). Дрон у повітрі? Режим GUIDED?"); }
        detail.appendChild(h("p", { class: "w-hint" }, "Порівнюємо з 95 % цілі: автопілот зупиняється «біля» 10 м. І обов'язково тайм-аут — " + it + " ітерацій із 40."));
      } else if (k === "goto") {
        var la = e7(TGT.lat), lo = e7(TGT.lon);
        pk("out", 86, { time_boot_ms: 0, lat_int: la, lon_int: lo, alt: 10, vx: 0, vy: 0, vz: 0, afx: 0, afy: 0, afz: 0, yaw: 0, yaw_rate: 0, type_mask: TYPE_MASK, target_system: 1, target_component: 1, coordinate_frame: 6 }, "ACK у цього повідомлення немає");
        code(["LatLon target = geo_offset_m(d.home, 50.0, 30.0);   /* " + TGT.lat.toFixed(7) + ", " + TGT.lon.toFixed(7) + " */",
          "mavlink_msg_set_position_target_global_int_pack(sysid, compid, &msg, 0, 1, 1,",
          "    MAV_FRAME_GLOBAL_RELATIVE_ALT_INT /* 6 */, 0x0DF8 /* лише позиція */,",
          "    " + la + ", " + lo + ", 10.0f, 0, 0, 0, 0, 0, 0, 0, 0);"]);
        if (S.mode === 4 && S.flying) {
          S.goto = true;
          log("Ціль: " + TGT.lat.toFixed(7) + ", " + TGT.lon.toFixed(7) + " (відстань " + dist().toFixed(1) + " м)");
          if (S.alt < 9.5) { log("  УВАГА: висота лише " + S.alt.toFixed(1) + " м — летимо «по траві»! Треба було дочекатися висоти."); detail.appendChild(h("p", { class: "w-bad" }, "Не дочекались висоти: дрон полетить на " + S.alt.toFixed(1) + " м.")); }
        } else {
          log("Ціль надіслано, але дрон " + (S.flying ? "не в GUIDED" : "на землі") + " — автопілот її проігнорує. ACK немає, помилку видно лише з телеметрії.");
          detail.appendChild(h("p", { class: "w-bad" }, "Нічого не станеться: ціль діє лише в GUIDED і в повітрі. Без ACK про це скаже тільки телеметрія."));
        }
        S.t += 0.5; tick(0.5);
      } else if (k === "waitgo") {
        code(["/* drone_goto(): раз на секунду */", "double dist = geo_distance_m(d.pos, target);   /* haversine */", "if (dist < 2.0) { /* прилетіли */ }", "if (d.custom_mode != COPTER_GUIDED) { /* пілот перехопив — стоп */ }"]);
        var j = 0;
        while (j < 60 && dist() >= 2 && S.goto && S.mode === 4) { log("  до точки " + dist().toFixed(1) + " м, висота " + S.alt.toFixed(1) + " м"); S.t += 1; tick(1); j++; }
        if (S.goto && dist() < 2) log("  до точки " + dist().toFixed(1) + " м — прилетіли.");
        else log("Не летимо до точки: " + (!S.goto ? "ціль не задано" : "режим не GUIDED") + ".");
      } else if (k === "land") {
        if (!S.armed && !S.flying) { log("LAND: дрон і так на землі."); }
        setMode(9);
        if (S.mode === 9) { S.goto = false; log("LAND: режим увімкнено."); }
      } else if (k === "waitdis") {
        code(["drone_wait_disarmed(&d, 60);   /* кінець польоту — ARMED зникло з HEARTBEAT */"]);
        var q = 0;
        while (q < 60 && S.armed) { if (S.flying) log("  висота " + S.alt.toFixed(1) + " м, режим " + (MODE[S.mode] || S.mode)); S.t += 1; tick(1); q++; }
        if (!S.armed) log(S.done ? "Сіли за " + Math.sqrt(S.n * S.n + S.e * S.e).toFixed(1) + " м від дому, мотори вимкнено. Готово." : "Мотори вимкнено.");
        else log("За 60 с DISARM не дочекались: дрон ще в повітрі? (режим " + (MODE[S.mode] || S.mode) + ")");
      }
      paint();
    }

    function stage() {
      if (S.done) return 6;
      if (S.mode === 9 && (S.flying || S.armed)) return 5;
      if (S.goto && S.flying) return 4;
      if (S.flying) return 3;
      if (S.armed) return 2;
      if (S.mode === 4) return 1;
      return 0;
    }
    function paint() {
      var sg = stage();
      states.innerHTML = "";
      STATES.forEach(function (s, i) {
        if (i) states.appendChild(h("span", { class: "cf-ar", "aria-hidden": "true" }, "→"));
        states.appendChild(h("span", { class: "cf-st" + (i === sg ? " now" : i < sg ? " done" : "") }, s));
      });
      tel.innerHTML = "";
      [["t", S.t.toFixed(1) + " с"], ["EKF", S.t >= 25 ? "готовий" : S.t >= 10 ? "є позиція, pre-arm ще ні" : "прогрівається"], ["режим", (MODE[S.mode] || S.mode) + " (" + S.mode + ")"],
        ["armed", S.armed ? "так" : "ні"], ["висота", S.alt.toFixed(1) + " м"], ["до цілі", S.goto ? dist().toFixed(1) + " м" : "—"]].forEach(function (p) {
        tel.appendChild(h("span", null, p[0] + ": ", h("b", null, p[1])));
      });
      term.textContent = S.log.join("\n");
      term.scrollTop = term.scrollHeight;
    }
    paint();
  });
})();
