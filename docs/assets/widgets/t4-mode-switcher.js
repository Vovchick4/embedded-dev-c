/* Тема 4, урок 2. Пульт режимів ArduCopter: що робить кожен режим, чи потрібен GPS,
 * номер custom_mode у HEARTBEAT і як увімкнути режим з C. */
(function () {
  "use strict";
  var h = EDC.h;

  var CSS =
    ".wid-t4-mode-switcher .ms-pad{display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px;margin:8px 0}" +
    ".wid-t4-mode-switcher .ms-pad .btn{display:flex;flex-direction:column;align-items:center;gap:1px;padding:9px 6px;font-weight:700;font-family:var(--mono)}" +
    ".wid-t4-mode-switcher .ms-pad .btn small{font:400 11px var(--font);color:var(--muted)}" +
    ".wid-t4-mode-switcher .ms-pad .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-t4-mode-switcher .ms-pad .btn[aria-pressed=true] small{color:var(--surface)}" +
    ".wid-t4-mode-switcher .ms-pad .btn.nogps{border-style:dashed}" +
    ".wid-t4-mode-switcher .ms-opts{display:flex;flex-wrap:wrap;gap:6px 18px;font-size:14px;margin:6px 0}" +
    ".wid-t4-mode-switcher .ms-opts label{display:flex;gap:6px;align-items:center}" +
    ".wid-t4-mode-switcher .ms-card{border:1px solid var(--line);border-radius:10px;padding:10px 14px;background:var(--surface-2);font-size:14.5px;line-height:1.55}" +
    ".wid-t4-mode-switcher .ms-card h4{margin:0 0 4px;font-size:17px;font-family:var(--mono)}" +
    ".wid-t4-mode-switcher .ms-kv{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:13.5px;margin:4px 0}" +
    ".wid-t4-mode-switcher .ms-kv b{font-family:var(--mono)}" +
    ".wid-t4-mode-switcher .w-term{min-height:0;white-space:pre-wrap;margin-top:8px}" +
    ".wid-t4-mode-switcher .w-code{margin-top:8px}";

  // [назва, custom_mode, що робить, GPS, коли, QGC-назва, «картинка»]
  var M = [
    ["STABILIZE", 0, "Тримає рівень; газ і напрямок — з пульта.", false, "ручний політ (у SITL без пульта не злетіти)", "Stabilize", "пілот тримає газ, дрон лише не перевертається"],
    ["ALT_HOLD", 2, "Тримає висоту за барометром; горизонтально — пілот.", false, "ручний політ", "Altitude", "висота стоїть, вітер зносить убік"],
    ["LOITER", 5, "Зависає на місці, тримає позицію за GPS.", true, "«стоп, чекаємо»; пілот перехоплює керування", "Hold", "висить у точці навіть на вітрі"],
    ["GUIDED", 4, "Летить туди, куди скаже GCS / програма.", true, "наші програми на C", "Guided", "чекає ціль: TAKEOFF, SET_POSITION_TARGET"],
    ["AUTO", 3, "Виконує завантажену місію.", true, "маршрути з GCS", "Mission", "летить по точках місії сам, навіть без зв'язку"],
    ["RTL", 6, "Набирає висоту RTL_ALT, летить додому по прямій, сідає.", true, "повернення, failsafe", "Return", "↑ RTL_ALT → по прямій до H → посадка"],
    ["LAND", 9, "Сідає там, де зараз; після торкання вимикає мотори.", false, "посадка, failsafe", "Land", "знижується на місці → DISARM"]
  ];

  EDC.register("t4-mode-switcher", "пульт режимів ArduCopter", function (body) {
    var wrap = h("div", { class: "wid-t4-mode-switcher" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("t4-mode-switcher", { cur: 0 });
    var cur = M[st.get().cur] ? st.get().cur : 0, prev = cur;
    var log = [];

    wrap.appendChild(h("p", { class: "w-hint" },
      "Перемикай режими, як перемикачем на пульті або списком у GCS. Потім «вимкни» GPS і спробуй LOITER чи RTL — " +
      "автопілот не дасть увімкнути режим, якому потрібна позиція. Пунктирні кнопки — режими без GPS."));
    var gps = h("input", { type: "checkbox", id: "ms4-gps" }); gps.checked = true;
    var air = h("input", { type: "checkbox", id: "ms4-air" });
    var sitl = h("input", { type: "checkbox", id: "ms4-sitl" }); sitl.checked = true;
    [gps, air, sitl].forEach(function (c) { c.addEventListener("change", function () { if (c === gps && !gps.checked && M[cur][3] && air.checked) gpsLost(); paint(); }); });
    wrap.appendChild(h("div", { class: "ms-opts" },
      h("label", { for: "ms4-gps" }, gps, "GPS / позиція EKF є"),
      h("label", { for: "ms4-air" }, air, "дрон у повітрі"),
      h("label", { for: "ms4-sitl" }, sitl, "SITL (пульта немає)")));
    var pad = h("div", { class: "ms-pad", role: "group", "aria-label": "Режими польоту" });
    var btns = M.map(function (m, i) {
      var b = h("button", { type: "button", class: "btn" + (m[3] ? "" : " nogps"), "data-mode": m[0], onclick: function () { pick(i); } }, m[0], h("small", null, "custom_mode " + m[1]));
      pad.appendChild(b);
      return b;
    });
    wrap.appendChild(pad);
    var card = h("div", { class: "ms-card", "aria-live": "polite" });
    var term = h("div", { class: "w-term", "aria-live": "polite" });
    var code = h("div", { class: "w-code" });
    wrap.appendChild(card);
    wrap.appendChild(code);
    wrap.appendChild(term);

    function gpsLost() {
      log.push("[автопілот] GPS зник у режимі " + M[cur][0] + " → EKF failsafe: LAND (урок 9)");
      cur = 6;
    }
    function pick(i) {
      var m = M[i];
      prev = cur;
      if (m[3] && !gps.checked) {
        log.push("DO_SET_MODE " + m[1] + " → COMMAND_ACK FAILED. [автопілот] Mode change to " + m[0] + " failed: requires position");
      } else {
        cur = i;
        log.push("DO_SET_MODE " + m[1] + " → ACCEPTED; у HEARTBEAT custom_mode = " + m[1] + " (" + m[0] + ")");
        if (sitl.checked && !air.checked && (i === 0 || i === 1)) log.push("  у SITL без пульта газу немає — злетіти в " + m[0] + " не вийде; літаємо в GUIDED");
        if (i === 4 && !air.checked) log.push("  ARM в AUTO ArduCopter не дає: ARM у GUIDED → AUTO → MAV_CMD_MISSION_START (урок 6)");
        if (i === 6 && !air.checked) log.push("  на землі LAND нічого не робить: дрон уже сів");
      }
      if (log.length > 6) log = log.slice(-6);
      paint();
    }
    function paint() {
      st.set({ cur: cur });
      btns.forEach(function (b, i) { b.setAttribute("aria-pressed", i === cur ? "true" : "false"); });
      var m = M[cur];
      card.innerHTML = "";
      card.appendChild(h("h4", null, m[0] + " (" + m[1] + ")"));
      card.appendChild(h("div", null, m[2]));
      card.appendChild(h("div", { class: "ms-kv" },
        h("span", null, "GPS: ", h("b", null, m[3] ? "потрібен" : "не потрібен")),
        h("span", null, "коли: ", h("b", null, m[4])),
        h("span", null, "у QGroundControl: ", h("b", null, m[5]))));
      card.appendChild(h("div", { class: "w-hint" }, "Що робить дрон: " + m[6] + "."));
      code.innerHTML = "";
      ["/* HEARTBEAT: автопілот повідомляє режим числом */",
        "uint32_t mode = hb.custom_mode;                 /* " + m[1] + " → copter_mode_name() = \"" + m[0] + "\" */",
        "/* увімкнути з C (урок 5): DO_SET_MODE, p1 = 1 (CUSTOM_MODE_ENABLED), p2 = " + m[1] + " */",
        "drone_command(d, MAV_CMD_DO_SET_MODE, MAV_MODE_FLAG_CUSTOM_MODE_ENABLED, " + m[1] + ", 0, 0, 0, 0, 0, 1000);"].forEach(function (l, i) {
        code.appendChild(h("span", { class: "ln" + (i === 1 || i === 3 ? " cur" : "") }, l));
      });
      term.textContent = log.length ? log.join("\n") : "Режим після старту SITL — STABILIZE (0).";
    }
    paint();
  });
})();
