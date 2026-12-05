/* Тема 4, урок 9. Симулятор pre-arm checks і failsafe ArduPilot: батарея, GPS/EKF, GCS, пульт, геозона.
 * Логіка спрощена до правил уроку: «можна безпечно повернутися — RTL; ні — LAND на місці». */
(function () {
  "use strict";
  var h = EDC.h;

  var CSS =
    ".wid-t4-failsafe-sim .fs-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:start}" +
    "@media (max-width:860px){.wid-t4-failsafe-sim .fs-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-t4-failsafe-sim fieldset{border:1px solid var(--line);border-radius:10px;padding:8px 12px;margin:0 0 10px}" +
    ".wid-t4-failsafe-sim legend{font-weight:700;font-size:14px;padding:0 4px}" +
    ".wid-t4-failsafe-sim .fs-r{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;font-size:14px;margin:5px 0}" +
    ".wid-t4-failsafe-sim .fs-r input[type=range]{flex:1 1 140px;min-width:120px}" +
    ".wid-t4-failsafe-sim .fs-r b{font-family:var(--mono);min-width:4.5em}" +
    ".wid-t4-failsafe-sim .fs-r select{max-width:100%}" +
    ".wid-t4-failsafe-sim .fs-r select,.wid-t4-failsafe-sim .fs-r input[type=number]{font:13px var(--mono);padding:2px 4px}" +
    ".wid-t4-failsafe-sim .fs-r input[type=number]{width:4.6em}" +
    ".wid-t4-failsafe-sim .fs-pa{list-style:none;padding:0;margin:4px 0;font-size:13.5px}" +
    ".wid-t4-failsafe-sim .fs-pa li{padding:3px 0;border-bottom:1px solid var(--line)}" +
    ".wid-t4-failsafe-sim .fs-pa code{font-family:var(--mono);font-size:12.5px}" +
    ".wid-t4-failsafe-sim .fs-state{display:flex;flex-wrap:wrap;gap:6px 16px;font:14px var(--mono);padding:8px 10px;border-radius:8px;background:var(--surface-2);margin:6px 0}" +
    ".wid-t4-failsafe-sim .fs-mode{font-weight:700;padding:1px 8px;border-radius:6px}" +
    ".wid-t4-failsafe-sim .fs-mode.RTL{background:var(--warn-soft);color:var(--warn)}" +
    ".wid-t4-failsafe-sim .fs-mode.LAND{background:var(--bad-soft);color:var(--bad)}" +
    ".wid-t4-failsafe-sim .fs-mode.GUIDED{background:var(--accent-soft);color:var(--accent-text)}" +
    ".wid-t4-failsafe-sim .fs-tl{position:relative;height:34px;border-radius:8px;background:var(--surface-2);border:1px solid var(--line);margin:8px 0;overflow:hidden}" +
    ".wid-t4-failsafe-sim .fs-tl span{position:absolute;top:0;bottom:0;width:3px;border-radius:2px}" +
    ".wid-t4-failsafe-sim .fs-tl i{position:absolute;top:0;bottom:0;width:2px;background:var(--text)}" +
    ".wid-t4-failsafe-sim .w-term{min-height:110px;max-height:220px;overflow-y:auto;white-space:pre-wrap;font-size:13px}" +
    ".wid-t4-failsafe-sim .fs-ck{list-style:none;padding:0;margin:6px 0;font-size:14px}" +
    ".wid-t4-failsafe-sim .fs-ck li{padding:3px 0}" +
    ".wid-t4-failsafe-sim .fs-ck label{display:flex;gap:8px;align-items:flex-start}" +
    ".wid-t4-failsafe-sim .fs-ck input{width:18px;height:18px;flex:none;margin-top:1px;accent-color:var(--accent)}";

  var CHECK = [
    "Пропелери зняті. Дрон закріплений. LiPo — у вогнетривкому мішку поруч.",
    "Напруга батареї в Mission Planner збігається з мультиметром (±0.1 В).",
    "GPS: 3D Fix, ≥ 8 супутників; компас показує правильний курс.",
    "Нахил дрона — нахил на HUD (ліво/право, ніс угору/вниз).",
    "Пульт: стіки рухають правильні канали; перемикач режимів працює; failsafe пульта налаштовано.",
    "Motor Test: правильний мотор, правильний напрямок.",
    "Телеметрія через SiK: дані йдуть, seq без великих пропусків.",
    "Raspberry Pi бачить контролер, програма журналу пише CSV."
  ];

  EDC.register("t4-failsafe-sim", "pre-arm checks і failsafe: що спрацює і коли", function (body) {
    var wrap = h("div", { class: "wid-t4-failsafe-sim" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("t4-failsafe-sim", { ck: [] });
    var ck = (st.get().ck || []).slice();

    var E = { volt: 12.6, fix: 6, sats: 14, hdop: 0.8, ekf: true, comp: true, rcal: true, fence: false, gcs: true, rc: true };
    var P = { BATT_LOW_VOLT: 10.5, BATT_CRT_VOLT: 10.0, BATT_FS_LOW_ACT: 2, BATT_FS_CRT_ACT: 1, BATT_LOW_TIMER: 10, FS_GCS_ENABLE: 1, FS_GCS_TIMEOUT: 5, FS_THR_ENABLE: 1, FS_EKF_ACTION: 1, gcsid: 255 };
    var F = null, timer = null;

    wrap.appendChild(h("p", { class: "w-hint" },
      "На землі рухай повзунки — праворуч видно, які pre-arm checks не проходять. Коли ARM дозволено, натисни «Злетіти» і " +
      "в польоті «зламай» щось: знизь напругу, вимкни GPS, зв'язок GCS чи пульт. Дивись, яка failsafe-дія спрацює і коли."));

    function rng(id, label, min, max, step, key, fmt) {
      var inp = h("input", { type: "range", min: min, max: max, step: step, value: E[key], id: id });
      var out = h("b");
      function u() { E[key] = +inp.value; out.textContent = fmt(E[key]); }
      inp.addEventListener("input", function () { u(); upd(); });
      u();
      return h("div", { class: "fs-r" }, h("label", { for: id }, label), out, inp);
    }
    function chk(id, label, key) {
      var inp = h("input", { type: "checkbox", id: id, "data-k": key });
      inp.checked = E[key];
      inp.addEventListener("change", function () { E[key] = inp.checked; upd(); });
      return h("div", { class: "fs-r" }, h("label", { for: id, style: "display:flex;gap:6px;align-items:center" }, inp, label));
    }
    function num(key, min, max, step) {
      var inp = h("input", { type: "number", min: min, max: max, step: step, value: P[key], id: "fs-p-" + key, "data-p": key });
      inp.addEventListener("input", function () { var x = Number(inp.value); if (isFinite(x)) P[key] = x; upd(); });
      return h("div", { class: "fs-r" }, h("label", { for: "fs-p-" + key }, h("code", null, key)), inp);
    }
    function sel(key, opts) {
      var se = h("select", { id: "fs-p-" + key, "data-p": key }, opts.map(function (o) { return h("option", { value: o[0] }, o[1]); }));
      se.value = String(P[key]);
      se.addEventListener("change", function () { P[key] = +se.value; upd(); });
      return h("div", { class: "fs-r" }, h("label", { for: "fs-p-" + key }, key === "gcsid" ? "sysid нашої GCS" : h("code", null, key)), se);
    }
    var fixSel = h("select", { id: "fs-fix" }, [[0, "0 — немає"], [2, "2 — 2D"], [3, "3 — 3D"], [6, "6 — RTK"]].map(function (o) { return h("option", { value: o[0] }, o[1]); }));
    fixSel.value = String(E.fix);
    fixSel.addEventListener("change", function () { E.fix = +fixSel.value; upd(); });

    var left = h("div", null,
      h("fieldset", null, h("legend", null, "Стан дрона і зв'язку"),
        rng("fs-v", "Батарея (3S, SITL)", 9, 12.6, 0.1, "volt", function (v) { return v.toFixed(1) + " В"; }),
        h("div", { class: "fs-r" }, h("label", { for: "fs-fix" }, "GPS fix_type"), fixSel),
        rng("fs-s", "Супутників", 0, 20, 1, "sats", function (v) { return String(v); }),
        rng("fs-h", "HDOP", 0.6, 5, 0.1, "hdop", function (v) { return v.toFixed(1); }),
        chk("fs-ekf", "EKF зійшовся (після 30–60 с)", "ekf"),
        chk("fs-comp", "компас відкалібровано", "comp"),
        chk("fs-rcal", "пульт відкалібровано", "rcal"),
        chk("fs-fence", "дрон за межею геозони", "fence"),
        chk("fs-gcs", "HEARTBEAT від GCS приходить", "gcs"),
        chk("fs-rc", "сигнал пульта є", "rc")),
      h("fieldset", null, h("legend", null, "Параметри failsafe (урок 9)"),
        num("BATT_LOW_VOLT", 0, 60, 0.1), num("BATT_CRT_VOLT", 0, 60, 0.1),
        sel("BATT_FS_LOW_ACT", [[0, "0 — нічого"], [1, "1 — LAND"], [2, "2 — RTL"]]),
        sel("BATT_FS_CRT_ACT", [[0, "0 — нічого"], [1, "1 — LAND"], [2, "2 — RTL"]]),
        num("BATT_LOW_TIMER", 0, 120, 1),
        sel("FS_GCS_ENABLE", [[0, "0 — вимкнено"], [1, "1 — RTL"]]), num("FS_GCS_TIMEOUT", 1, 120, 1),
        sel("FS_THR_ENABLE", [[0, "0 — вимкнено"], [1, "1 — RTL"]]),
        sel("FS_EKF_ACTION", [[1, "1 — LAND"], [2, "2 — ALT_HOLD"]]),
        sel("gcsid", [[255, "255 — Mission Planner (= SYSID_MYGCS)"], [245, "245 — наша програма"]])));

    var paList = h("ul", { class: "fs-pa", "aria-live": "polite" });
    var armMsg = h("div", { style: "font-size:14px;margin:6px 0" });
    var flyBtn = h("button", { type: "button", class: "btn primary", onclick: takeoff }, "Злетіти (GUIDED, 10 м)");
    var resetBtn = h("button", { type: "button", class: "btn", onclick: function () { stop(); F = null; upd(); } }, "Скинути політ");
    var state = h("div", { class: "fs-state", "aria-live": "polite" });
    var tl = h("div", { class: "fs-tl", "aria-label": "Часова шкала польоту" });
    var term = h("div", { class: "w-term", "aria-live": "polite" });
    var right = h("div", null,
      h("div", { class: "w-hint", style: "margin:0" }, "Pre-arm checks — перевіряються перед ARM (тексти STATUSTEXT — приклади, у версіях різняться):"), paList, armMsg,
      h("div", { class: "w-row" }, flyBtn, resetBtn), state, tl, term);
    wrap.appendChild(h("div", { class: "fs-grid" }, left, right));

    // ---- чекліст ----
    var ckOut = h("div", { style: "font-size:14px;margin:4px 0" });
    var ckList = h("ul", { class: "fs-ck" }, CHECK.map(function (t, i) {
      var cb = h("input", { type: "checkbox", id: "fs-ck-" + i });
      cb.checked = ck.indexOf(i) >= 0;
      cb.addEventListener("change", function () { ck = ck.filter(function (x) { return x !== i; }); if (cb.checked) ck.push(i); st.set({ ck: ck }); ckPaint(); });
      return h("li", null, h("label", { for: "fs-ck-" + i }, cb, t));
    }));
    wrap.appendChild(h("h4", { style: "margin:14px 0 2px;font-size:15px" }, "Передпольотна перевірка на стенді — БЕЗ ПРОПЕЛЕРІВ (урок 8)"));
    wrap.appendChild(ckList);
    wrap.appendChild(ckOut);
    wrap.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn", onclick: function () { ck = []; st.set({ ck: ck }); ckList.querySelectorAll("input").forEach(function (c) { c.checked = false; }); ckPaint(); } }, "Зняти всі галочки")));
    function ckPaint() {
      var n = ck.length;
      ckOut.innerHTML = "";
      ckOut.appendChild(n === CHECK.length ? h("span", { class: "w-ok" }, "Усі " + n + " пунктів пройдено. Політ — лише на полігоні, з пілотом з пультом, і рішення ухвалює керівник польотів.")
        : h("span", { class: "w-bad" }, "Пройдено " + n + " з " + CHECK.length + " — не готово." + (n === 0 ? " (Порожній чекліст — це «нічого не перевіряли», а не «все добре».)" : "")));
    }
    ckPaint();

    function prearm() {
      var r = [];
      r.push([E.fix >= 3, "GPS: 3D-фікс", "PreArm: Need 3D Fix"]);
      r.push([E.ekf, "EKF готовий", "PreArm: EKF3 waiting for GPS config data"]);
      r.push([E.hdop <= 1.4, "GPS HDOP ≤ 1.4 (GPS_HDOP_GOOD = 140)", "PreArm: GPS HDOP high (текст різниться)"]);
      r.push([E.comp, "компас відкалібровано", "PreArm: Compass not calibrated"]);
      r.push([E.rcal, "пульт відкалібровано", "PreArm: RC not calibrated"]);
      r.push([!(P.BATT_LOW_VOLT > 0 && E.volt < P.BATT_LOW_VOLT), "батарея вище порогу (спрощено: BATT_LOW_VOLT; в ArduPilot є й BATT_ARM_VOLT)", "PreArm: Battery below minimum arming voltage"]);
      r.push([!E.fence, "дрон усередині геозони", "PreArm: Fence: vehicle outside fence"]);
      return r;
    }
    function hasGPS() { return E.fix >= 3; }

    function takeoff() {
      if (F) return;
      F = { t: 0, mode: "GUIDED", alt: 0, armed: true, log: ["  0 с  ARM: успішно, зліт на 10 м у GUIDED"], ev: [], low: null, crt: null, gcsLost: null, rcLost: null, gpsLost: null, lowDone: false, crtDone: false, gcsDone: false, rcDone: false, ekfDone: false, fenceDone: false };
      timer = setInterval(tick, 250);
      upd();
    }
    function stop() { if (timer) clearInterval(timer); timer = null; }
    function L(s, kind) { F.log.push(String(F.t).padStart(3) + " с  " + s); if (kind) F.ev.push([F.t, kind]); }
    function rank(m) { return m === "LAND" ? 2 : m === "RTL" ? 1 : 0; }
    function goMode(m, why) {
      if (m === "RTL" && !hasGPS()) { L(why + " → потрібен RTL, але GPS немає: RTL неможливий → LAND", "bad"); m = "LAND"; }
      if (rank(m) > rank(F.mode) || (F.mode === "GUIDED" && m !== "GUIDED")) { F.mode = m; L(why + " → режим " + m, m === "LAND" ? "bad" : "warn"); }
      else L(why + " → дія " + m + ", але вже " + F.mode + " (важливіше)", "info");
    }
    function act(a) { return a === 1 ? "LAND" : a === 2 ? "RTL" : null; }
    function tick() {
      if (!F) return;
      F.t += 1;
      var t = F.t;
      // зліт / рух
      if (F.mode === "GUIDED" && F.alt < 10) F.alt = Math.min(10, F.alt + 2.5);
      if (F.mode === "RTL") { F.alt = Math.max(F.alt, Math.min(15, F.alt + 2.5)); F.rtlT = (F.rtlT || 0) + 1; if (F.rtlT > 8) F.alt = Math.max(0, F.alt - 1.5); }
      if (F.mode === "LAND") F.alt = Math.max(0, F.alt - (F.alt > 10 ? 1.5 : 1));
      // батарея
      if (P.BATT_LOW_VOLT > 0 && E.volt < P.BATT_LOW_VOLT) { if (F.low === null) { F.low = t; L("напруга " + E.volt.toFixed(1) + " В < BATT_LOW_VOLT " + P.BATT_LOW_VOLT + " — чекаємо BATT_LOW_TIMER " + P.BATT_LOW_TIMER + " с", "info"); } }
      else F.low = null;
      if (F.low !== null && !F.lowDone && t - F.low >= P.BATT_LOW_TIMER) {
        F.lowDone = true; L("[автопілот] Battery 1 is low " + E.volt.toFixed(2) + "V", "warn");
        var a = act(P.BATT_FS_LOW_ACT); if (a) goMode(a, "батарея LOW (BATT_FS_LOW_ACT = " + P.BATT_FS_LOW_ACT + ")"); else L("BATT_FS_LOW_ACT = 0: лише повідомлення — дрон летить далі!", "bad");
      }
      if (P.BATT_CRT_VOLT > 0 && E.volt < P.BATT_CRT_VOLT) { if (F.crt === null) F.crt = t; } else F.crt = null;
      if (F.crt !== null && !F.crtDone && t - F.crt >= P.BATT_LOW_TIMER) {
        F.crtDone = true; L("[автопілот] Battery 1 is critical " + E.volt.toFixed(2) + "V", "bad");
        var a2 = act(P.BATT_FS_CRT_ACT); if (a2) goMode(a2, "батарея CRITICAL (BATT_FS_CRT_ACT = " + P.BATT_FS_CRT_ACT + ")");
      }
      // GCS
      if (!E.gcs) { if (F.gcsLost === null) { F.gcsLost = t; L("HEARTBEAT від GCS зник", "info"); } } else F.gcsLost = null;
      if (F.gcsLost !== null && !F.gcsDone && t - F.gcsLost >= P.FS_GCS_TIMEOUT) {
        F.gcsDone = true;
        if (!P.FS_GCS_ENABLE) L("FS_GCS_ENABLE = 0: втрату GCS автопілот ігнорує", "info");
        else if (P.gcsid !== 255) L("GCS — наша програма (sysid 245), а SYSID_MYGCS = 255: автопілот її HEARTBEAT не враховує, failsafe GCS не спрацьовує", "bad");
        else goMode("RTL", "втрата GCS понад FS_GCS_TIMEOUT " + P.FS_GCS_TIMEOUT + " с");
      }
      // пульт
      if (!E.rc) { if (F.rcLost === null) { F.rcLost = t; L("сигнал пульта зник", "info"); } } else F.rcLost = null;
      if (F.rcLost !== null && !F.rcDone && t - F.rcLost >= 1) {
        F.rcDone = true;
        if (P.FS_THR_ENABLE) goMode("RTL", "втрата пульта (FS_THR_ENABLE = 1, ≈1 с)"); else L("FS_THR_ENABLE = 0: втрату пульта ігнорує — небезпечно!", "bad");
      }
      // GPS / EKF
      if (!hasGPS()) { if (F.gpsLost === null) { F.gpsLost = t; L("GPS зник: EKF якийсь час тримає позицію за IMU", "info"); } } else F.gpsLost = null;
      if (F.gpsLost !== null && !F.ekfDone && t - F.gpsLost >= 3) {
        F.ekfDone = true; L("[автопілот] EKF variance", "bad");
        goMode(P.FS_EKF_ACTION === 2 ? "ALT_HOLD" : "LAND", "EKF failsafe (FS_EKF_ACTION = " + P.FS_EKF_ACTION + ")");
      }
      if (E.fence && !F.fenceDone) { F.fenceDone = true; L("[автопілот] Fence Breach", "warn"); goMode("RTL", "геозона (FENCE_ACTION = 1)"); }
      if (F.alt <= 0 && F.mode !== "GUIDED" && F.mode !== "ALT_HOLD" && t > 2) { L("сіли, DISARM" + (F.mode === "RTL" ? " (біля дому)" : " (там, де були)"), "info"); F.armed = false; stop(); }
      if (t >= 120) { L("120 с — кінець симуляції"); stop(); }
      upd();
    }

    function upd() {
      var r = prearm(), ok = r.every(function (x) { return x[0]; });
      paList.innerHTML = "";
      r.forEach(function (x) {
        paList.appendChild(h("li", null, h("span", { class: x[0] ? "w-ok" : "w-bad" }, x[0] ? "✓ " : "✗ "), x[1], x[0] ? null : h("div", null, h("code", null, x[2]))));
      });
      paList.appendChild(h("li", null, h("span", { class: E.sats >= 8 && E.fix >= 3 ? "w-ok" : "w-bad" }, E.sats >= 8 && E.fix >= 3 ? "✓ " : "✗ "), "чекліст курсу: 3D і ≥ 8 супутників для GUIDED (не перевірка автопілота)"));
      armMsg.innerHTML = "";
      if (!F) {
        armMsg.appendChild(ok ? h("span", { class: "w-ok" }, "ARM дозволено.") : h("span", { class: "w-bad" }, "ARM відхилено: COMMAND_ACK FAILED, причина — у STATUSTEXT. Ніколи не вимикай ARMING_CHECK."));
        if (ok && !E.gcs) armMsg.appendChild(h("div", { class: "w-hint" }, "Зв'язку з GCS немає — злетіти можна, але подумай, чи варто."));
      }
      flyBtn.disabled = !!F || !ok;
      state.innerHTML = "";
      if (F) {
        state.appendChild(h("span", null, "t: ", h("b", null, F.t + " с")));
        state.appendChild(h("span", null, "режим: ", h("span", { class: "fs-mode " + F.mode }, F.mode)));
        state.appendChild(h("span", null, "висота: ", h("b", null, F.alt.toFixed(1) + " м")));
        state.appendChild(h("span", null, F.armed ? "ARMED" : "DISARMED"));
        tl.innerHTML = "";
        var span = Math.max(60, F.t + 5);
        F.ev.forEach(function (e) { tl.appendChild(h("span", { style: "left:" + (e[0] / span * 100) + "%;background:var(--" + (e[1] === "bad" ? "bad" : e[1] === "warn" ? "warn" : "muted") + ")", title: e[0] + " с" })); });
        tl.appendChild(h("i", { style: "left:" + (F.t / span * 100) + "%" }));
        term.textContent = F.log.join("\n");
        term.scrollTop = term.scrollHeight;
      } else {
        tl.innerHTML = "";
        term.textContent = "Політ ще не почався.";
      }
    }
    upd();
  });
})();
