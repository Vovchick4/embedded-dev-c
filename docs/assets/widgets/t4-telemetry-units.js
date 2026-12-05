/* Тема 4, урок 4. «Сирі» поля телеметрії MAVLink ↔ людські одиниці:
 * GLOBAL_POSITION_INT (×1e7, мм, см/с, сотні градуса), SYS_STATUS (мВ, сА, %), HEARTBEAT (custom_mode, base_mode). */
(function () {
  "use strict";
  var h = EDC.h;

  var CSS =
    ".wid-t4-telemetry-units .tu-tabs .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-t4-telemetry-units .tu-tw{overflow-x:auto}" +
    ".wid-t4-telemetry-units table{display:table;width:100%;font-size:14px;margin:6px 0;border-collapse:collapse}" +
    ".wid-t4-telemetry-units td,.wid-t4-telemetry-units th{padding:4px 6px;vertical-align:middle;text-align:left}" +
    ".wid-t4-telemetry-units td code{font-family:var(--mono);font-size:13px}" +
    ".wid-t4-telemetry-units input[type=number]{font:14px var(--mono);width:8.5em;padding:3px 5px}" +
    ".wid-t4-telemetry-units .tu-u{color:var(--muted);font-size:12.5px}" +
    ".wid-t4-telemetry-units .tu-warn{color:var(--bad);font-size:12.5px;display:block}" +
    ".wid-t4-telemetry-units .tu-box{margin:8px 0;padding:8px 12px;border-radius:8px;background:var(--surface-2);font-size:14px;line-height:1.55}" +
    ".wid-t4-telemetry-units .tu-bits{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}" +
    ".wid-t4-telemetry-units .tu-bit{display:flex;flex-direction:column;align-items:center;gap:2px;border:1px solid var(--line);border-radius:7px;padding:4px 6px;font:12px var(--mono);min-width:62px;background:var(--bg)}" +
    ".wid-t4-telemetry-units .tu-bit.on{background:var(--accent-soft);border-color:var(--accent)}" +
    ".wid-t4-telemetry-units .tu-bit.arm.on{background:var(--bad-soft);border-color:var(--bad)}" +
    ".wid-t4-telemetry-units .tu-bit small{font-size:9.5px;color:var(--muted);text-align:center}" +
    ".wid-t4-telemetry-units .w-term{min-height:0;white-space:pre;overflow-x:auto}" +
    ".wid-t4-telemetry-units td.tu-hum{white-space:nowrap}" +
    ".wid-t4-telemetry-units .tu-big{font-size:18px;font-weight:700}" +
    "@media (max-width:600px){.wid-t4-telemetry-units table.tu-conv thead{display:none}.wid-t4-telemetry-units table.tu-conv tr{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--line);padding:4px 0}" +
    ".wid-t4-telemetry-units table.tu-conv td:first-child,.wid-t4-telemetry-units table.tu-conv td:last-child{grid-column:1/-1}.wid-t4-telemetry-units input[type=number]{width:100%;box-sizing:border-box}.wid-t4-telemetry-units td.tu-hum{white-space:normal}}";

  var R = { i32: [-2147483648, 2147483647], i16: [-32768, 32767], u16: [0, 65535], i8: [-128, 127] };
  function wrapT(x, t) { // що буде, якщо записати x у тип t (як у C: переповнення по модулю 2^n)
    var bits = { i32: 32, i16: 16, u16: 16, i8: 8 }[t], m = Math.pow(2, bits);
    var y = ((x % m) + m) % m;
    if (t[0] === "i" && y >= m / 2) y -= m;
    return y;
  }
  function lround(x) { return x < 0 ? -Math.round(-x) : Math.round(x); }
  function fx(x, d) { return Number(x).toFixed(d); }
  var DIRS = ["Пн", "ПнСх", "Сх", "ПдСх", "Пд", "ПдЗх", "Зх", "ПнЗх"];
  function compass(deg) { var d = ((deg % 360) + 360) % 360; return DIRS[Math.floor((d + 22.5) / 45) % 8]; }

  // GLOBAL_POSITION_INT: поле, тип, коефіцієнт (людське = сире / k), одиниця, підказка
  var GP = [
    ["lat", "i32", 1e7, "°", "градуси × 10⁷; + північ, − південь", 7],
    ["lon", "i32", 1e7, "°", "градуси × 10⁷; + схід, − захід", 7],
    ["alt", "i32", 1000, "м", "мм над рівнем моря (AMSL)", 3],
    ["relative_alt", "i32", 1000, "м", "мм над домом", 3],
    ["vx", "i16", 100, "м/с", "см/с, на північ", 2],
    ["vy", "i16", 100, "м/с", "см/с, на схід", 2],
    ["vz", "i16", 100, "м/с", "см/с, ВНИЗ (від'ємне — угору!)", 2],
    ["hdg", "u16", 100, "°", "сотні градуса 0..35999; 65535 — невідомо", 2]
  ];
  var SS = [
    ["voltage_battery", "u16", 1000, "В", "мВ; 65535 (UINT16_MAX) — невідомо", 3],
    ["current_battery", "i16", 100, "А", "сА = 10 мА; -1 — невідомо", 2],
    ["battery_remaining", "i8", 1, "%", "0..100; -1 — невідомо", 0]
  ];
  var MODES = [[0, "STABILIZE", "ні"], [2, "ALT_HOLD", "ні"], [3, "AUTO", "так"], [4, "GUIDED", "так"], [5, "LOITER", "так"], [6, "RTL", "так"], [9, "LAND", "ні"], [16, "POSHOLD", "так"], [21, "SMART_RTL", "так"]];
  var BITS = [[128, "SAFETY_ARMED", "мотори увімкнено"], [64, "MANUAL_INPUT", "ручне введення"], [32, "HIL", "HIL"], [16, "STABILIZE", "стабілізація"], [8, "GUIDED", "навігація"], [4, "AUTO", "авто"], [2, "TEST", "тест"], [1, "CUSTOM_MODE", "custom_mode дійсний"]];

  EDC.register("t4-telemetry-units", "сирі поля телеметрії → людські одиниці і назад", function (body) {
    var wrap = h("div", { class: "wid-t4-telemetry-units" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("t4-telemetry-units", { tab: "gp" });
    var tab = st.get().tab || "gp";
    var gp = { lat: 504501000, lon: 305234000, alt: 195000, relative_alt: 15000, vx: 300, vy: 400, vz: -200, hdg: 9000 };
    var ss = { voltage_battery: 12600, current_battery: 1530, battery_remaining: 87 };
    var hb = { custom_mode: 0, base_mode: 81, type: 2 };
    var cells = 3;

    wrap.appendChild(h("p", { class: "w-hint" },
      "Змінюй будь-яку колонку: «як прийшло в MAVLink» (ціле число) або «для людини» — друга перерахується. " +
      "Внизу — що надрукує C і де пастки. Спробуй vz = 200, hdg = 65535, battery_remaining = -1."));
    var tabs = [["gp", "GLOBAL_POSITION_INT"], ["ss", "SYS_STATUS"], ["hb", "HEARTBEAT"]].map(function (t) {
      return h("button", { type: "button", class: "btn", "data-t": t[0], onclick: function () { tab = t[0]; render(); } }, t[1]);
    });
    wrap.appendChild(h("div", { class: "w-row tu-tabs", role: "group", "aria-label": "Повідомлення" }, tabs));
    var pane = h("div");
    wrap.appendChild(pane);

    // ---- таблиця конверсії: rows = [поле, тип, k, одиниця, підказка, знаків] ----
    function convTable(rows, obj, onChange) {
      var refs = {};
      var tb = h("tbody");
      rows.forEach(function (r) {
        var raw = h("input", { type: "number", step: 1, id: "tu-r-" + r[0], "data-raw": r[0], "aria-label": r[0] + " як у MAVLink" });
        var hum = h("input", { type: "number", step: "any", id: "tu-h-" + r[0], "data-hum": r[0], "aria-label": r[0] + " у " + r[3] });
        var warn = h("span", { class: "tu-warn" });
        raw.addEventListener("input", function () { var x = Math.round(Number(raw.value)); if (raw.value === "" || !isFinite(x)) return; obj[r[0]] = x; sync(r[0], "raw"); onChange(); });
        hum.addEventListener("input", function () { var x = Number(hum.value); if (hum.value === "" || !isFinite(x)) return; obj[r[0]] = lround(x * r[2]); sync(r[0], "hum"); onChange(); });
        refs[r[0]] = { raw: raw, hum: hum, warn: warn, r: r };
        tb.appendChild(h("tr", null,
          h("td", null, h("code", null, r[0]), h("br"), h("span", { class: "tu-u" }, { i32: "int32_t", i16: "int16_t", u16: "uint16_t", i8: "int8_t" }[r[1]])),
          h("td", null, raw, warn), h("td", { class: "tu-hum" }, hum, " ", h("span", { class: "tu-u" }, r[3])),
          h("td", { class: "tu-u" }, r[4])));
      });
      function sync(name, from) {
        var o = refs[name], r = o.r, v = obj[name], rg = R[r[1]];
        o.warn.textContent = "";
        if (v < rg[0] || v > rg[1]) {
          var w = wrapT(v, r[1]);
          o.warn.textContent = "Не влазить у " + { i32: "int32_t", i16: "int16_t", u16: "uint16_t", i8: "int8_t" }[r[1]] + " (" + rg[0] + ".." + rg[1] + "): по дроту прийде " + w + "!";
          obj[name] = w; v = w;
        }
        if (from !== "raw") o.raw.value = v;
        if (from !== "hum") o.hum.value = +(v / r[2]).toFixed(r[5]);
      }
      Object.keys(refs).forEach(function (k) { sync(k, null); });
      return h("div", { class: "tu-tw" }, h("table", { class: "tu-conv" },
        h("thead", null, h("tr", null, h("th", null, "Поле"), h("th", null, "Як у MAVLink"), h("th", null, "Для людини"), h("th", null, "Одиниці"))), tb));
    }

    function renderGP() {
      var out = h("div", { class: "w-term", "aria-live": "polite" });
      var box = h("div", { class: "tu-box" });
      pane.appendChild(convTable(GP, gp, upd));
      pane.appendChild(box);
      pane.appendChild(h("div", { class: "w-hint", style: "margin:4px 0" }, "Що надрукує C (double, як у lesson04_telemetry.c):"));
      pane.appendChild(out);
      function upd() {
        var lat = gp.lat / 1e7, lon = gp.lon / 1e7;
        var gs = Math.sqrt(gp.vx * gp.vx + gp.vy * gp.vy) / 100;
        var climb = gp.vz < -30 ? "набір висоти" : gp.vz > 30 ? "зниження" : "горизонтально";
        var fl = Math.fround(lat), errM = Math.abs(fl - lat) * Math.PI / 180 * 6371000;
        var L = [];
        if (gp.lat === 0 && gp.lon === 0) L.push("lat = lon = 0: EKF ще не знає позиції — пропускаємо (інакше «дрон» в океані біля Африки)");
        L.push("p.lat / 1e7          = " + fx(lat, 7) + "°");
        L.push("p.lat / 10000000     = " + Math.trunc(gp.lat / 10000000) + "      ← int / int: дріб відкинуто!");
        L.push("(float)(p.lat / 1e7) = " + fx(fl, 7) + "  ← похибка " + (errM < 0.01 ? "< 1 см" : fx(errM, 2) + " м") + " (float ≈ 7 цифр)");
        L.push("висота над домом     = " + fx(gp.relative_alt / 1000, 1) + " м   (оператору — ЦЕ)");
        L.push("висота AMSL          = " + fx(gp.alt / 1000, 1) + " м");
        L.push("швидкість            = " + fx(gs, 2) + " м/с, " + climb + " (vz " + (gp.vz < 0 ? "< 0 → угору" : gp.vz > 0 ? "> 0 → униз" : "= 0") + ")");
        L.push("курс                 = " + (gp.hdg === 65535 ? "невідомо (65535)" : fx(gp.hdg / 100, 2) + "° → " + compass(gp.hdg / 100) + (gp.hdg > 35999 ? "  (> 35999 — некоректне значення!)" : "")));
        out.textContent = L.join("\n");
        box.innerHTML = "";
        var home = (gp.alt - gp.relative_alt) / 1000;
        box.appendChild(h("div", null, h("b", null, "Дві висоти: "), "дім = alt − relative_alt = " + fx(home, 1) + " м над морем" +
          (Math.abs(home - 180) < 0.05 ? " (SITL курсу: дім у Києві, 50.4501, 30.5234, 180 м)." : ".") +
          " Якщо показати оператору alt, на землі він побачить «" + fx(home, 0) + " м»."));
        box.appendChild(h("div", null, h("b", null, "Чому цілі: "), "int32_t × 10⁷ — 4 байти і крок ~1 см; double — 8 байтів. Діапазон lon ±1 800 000 000 ще влазить у int32_t (max 2 147 483 647)."));
      }
      upd();
      pane.appendChild(h("div", { class: "w-row" },
        h("button", { type: "button", class: "btn", onclick: function () { Object.assign(gp, { lat: 504501000, lon: 305234000, alt: 180000, relative_alt: 0, vx: 0, vy: 0, vz: 0, hdg: 0 }); render(); } }, "Дрон на землі (Київ)"),
        h("button", { type: "button", class: "btn", onclick: function () { Object.assign(gp, { lat: 0, lon: 0, alt: 0, relative_alt: 0, vx: 0, vy: 0, vz: 0, hdg: 65535 }); render(); } }, "EKF не готовий"),
        h("button", { type: "button", class: "btn", onclick: function () { Object.assign(gp, { lat: -353632610, lon: 1491652300, alt: 599000, relative_alt: 15000, vx: -500, vy: 0, vz: 150, hdg: 18000 }); render(); } }, "Канберра (південь)")));
    }

    function renderSS() {
      var out = h("div", { class: "w-term", "aria-live": "polite" });
      pane.appendChild(convTable(SS, ss, upd));
      var cellSel = h("select", { id: "tu-cells" }, h("option", { value: 3 }, "3S (SITL, 12.6 В повна)"), h("option", { value: 4 }, "4S (дрон курсу, 16.8 В повна)"));
      cellSel.value = String(cells);
      cellSel.addEventListener("change", function () { cells = +cellSel.value; upd(); });
      pane.appendChild(h("div", { class: "w-row" }, h("label", { for: "tu-cells", style: "font-size:14px" }, "Батарея:"), cellSel));
      pane.appendChild(out);
      function upd() {
        var L = [];
        if (ss.voltage_battery === 65535) L.push("напруга: невідомо (65535)");
        else {
          var v = ss.voltage_battery / 1000, c = v / cells;
          L.push("напруга " + fx(v, 2) + " В → " + fx(c, 2) + " В на банку (" + cells + "S)" + (c < 3.5 ? "  ← < 3.5 В/банку під навантаженням: пора сідати" : ""));
        }
        L.push(ss.current_battery === -1 ? "струм: невідомо (-1)" : "струм " + fx(ss.current_battery / 100, 2) + " А");
        var p = ss.battery_remaining;
        var lvl = p < 0 ? "НЕВІДОМО" : p < 20 ? "КРИТИЧНИЙ" : p < 40 ? "НИЗЬКИЙ" : "НОРМА";
        L.push("заряд: " + (p < 0 ? "невідомо (" + p + ")" : p + " %") + " → рівень для оператора: " + lvl);
        if (p < 0) L.push("пастка: прочитай int8_t як uint8_t — і побачиш «" + (p & 0xff) + " %»; а «-1 %» — це не «сіла»!");
        if (p > 100) L.push("більше 100 % — некоректне значення");
        L.push("% рахує автопілот зі струму і BATT_CAPACITY: без каліброваного датчика струму він бреше — дивись і на напругу.");
        out.textContent = L.join("\n");
      }
      upd();
      pane.appendChild(h("div", { class: "w-row" },
        h("button", { type: "button", class: "btn", onclick: function () { Object.assign(ss, { voltage_battery: 65535, current_battery: -1, battery_remaining: -1 }); render(); } }, "Датчика немає"),
        h("button", { type: "button", class: "btn", onclick: function () { Object.assign(ss, { voltage_battery: 10000, current_battery: 2100, battery_remaining: 18 }); cells = 3; render(); } }, "SIM_BATT_VOLTAGE = 10.0 (урок 9)")));
    }

    function renderHB() {
      var sel = h("select", { id: "tu-mode" }, MODES.map(function (m) { return h("option", { value: m[0] }, m[0] + " — " + m[1]); }), h("option", { value: "x" }, "інше число…"));
      var num = h("input", { type: "number", min: 0, max: 4294967295, step: 1, id: "tu-cm", value: hb.custom_mode, "aria-label": "custom_mode числом" });
      var typeSel = h("select", { id: "tu-type" }, h("option", { value: 2 }, "2 — MAV_TYPE_QUADROTOR"), h("option", { value: 6 }, "6 — MAV_TYPE_GCS"));
      typeSel.value = String(hb.type);
      var bm = h("input", { type: "number", min: 0, max: 255, step: 1, id: "tu-bm", value: hb.base_mode, "aria-label": "base_mode числом" });
      var bits = h("div", { class: "tu-bits", role: "group", "aria-label": "Біти base_mode" });
      var res = h("div", { class: "tu-box", "aria-live": "polite" });
      var code = h("div", { class: "w-code" });
      pane.appendChild(h("div", { class: "w-row" }, h("label", { for: "tu-type", style: "font-size:14px" }, "type:"), typeSel));
      pane.appendChild(h("div", { class: "w-row" }, h("label", { for: "tu-mode", style: "font-size:14px" }, "custom_mode:"), sel, num));
      pane.appendChild(h("div", { class: "w-row" }, h("label", { for: "tu-bm", style: "font-size:14px" }, "base_mode:"), bm, h("span", { class: "tu-u" }, "клікай біти нижче")));
      pane.appendChild(bits);
      var boxes = BITS.map(function (b) {
        var cb = h("input", { type: "checkbox", id: "tu-bit-" + b[0], "data-bit": b[0] });
        cb.addEventListener("change", function () { hb.base_mode = cb.checked ? hb.base_mode | b[0] : hb.base_mode & ~b[0]; bm.value = hb.base_mode; upd(); });
        bits.appendChild(h("label", { class: "tu-bit" + (b[0] === 128 ? " arm" : ""), for: "tu-bit-" + b[0] }, cb, h("b", null, String(b[0])), h("small", null, b[1])));
        return cb;
      });
      pane.appendChild(res);
      pane.appendChild(code);
      pane.appendChild(h("div", { class: "w-row" }, h("span", { class: "tu-u" }, "Як формує base_mode ArduCopter 4.x (за кодом автопілота; версії можуть відрізнятися):"),
        [["STABILIZE, DISARMED", 0, 81], ["GUIDED, DISARMED", 4, 89], ["GUIDED, ARMED", 4, 217], ["LAND, ARMED", 9, 209]].map(function (p) {
          return h("button", { type: "button", class: "btn", onclick: function () { hb.custom_mode = p[1]; hb.base_mode = p[2]; hb.type = 2; render(); } }, p[0] + " (" + p[2] + ")");
        })));
      sel.addEventListener("change", function () { if (sel.value !== "x") { hb.custom_mode = +sel.value; num.value = hb.custom_mode; } upd(); });
      num.addEventListener("input", function () { var x = Math.round(Number(num.value)); if (isFinite(x) && x >= 0) { hb.custom_mode = x; } upd(); });
      bm.addEventListener("input", function () { var x = Math.round(Number(bm.value)); if (isFinite(x)) hb.base_mode = Math.min(255, Math.max(0, x)); upd(); });
      typeSel.addEventListener("change", function () { hb.type = +typeSel.value; upd(); });
      function upd() {
        var m = MODES.filter(function (x) { return x[0] === hb.custom_mode; })[0];
        sel.value = m ? String(m[0]) : "x";
        boxes.forEach(function (cb) { cb.checked = (hb.base_mode & +cb.dataset.bit) !== 0; cb.parentNode.classList.toggle("on", cb.checked); });
        var armed = (hb.base_mode & 128) !== 0;
        res.innerHTML = "";
        if (hb.type === 6) {
          res.appendChild(h("div", null, h("span", { class: "w-bad" }, "Це HEARTBEAT наземної станції (type 6), не дрона. "), "Програма робить return і не чіпає режим та armed — інакше режим «стрибав» би на 0, а armed скидався б."));
        } else {
          res.appendChild(h("div", { class: "tu-big" }, "Режим: " + (m ? m[1] : "UNKNOWN") + " (" + hb.custom_mode + ") · " + (armed ? "ARMED" : "DISARMED")));
          res.appendChild(h("div", null, "base_mode = " + hb.base_mode + " = 0b" + ("0000000" + hb.base_mode.toString(2)).slice(-8) + "; " +
            hb.base_mode + " & 128 = " + (hb.base_mode & 128) + " → " + (armed ? "мотори увімкнено" : "мотори вимкнено") + "."));
          if (m) res.appendChild(h("div", null, "GPS для режиму " + m[1] + ": " + m[2] + "."));
          else res.appendChild(h("div", null, "Такого номера немає в таблиці уроку 2 — copter_mode_name() поверне \"UNKNOWN\". Не виводь число як режим навмання."));
        }
        code.innerHTML = "";
        ["mavlink_heartbeat_t hb;", "mavlink_msg_heartbeat_decode(msg, &hb);",
          "if (hb.type == MAV_TYPE_GCS) {        /* " + hb.type + " == 6 → " + (hb.type === 6 ? "так, виходимо" : "ні") + " */", "    return;", "}",
          "bool armed = (hb.base_mode & MAV_MODE_FLAG_SAFETY_ARMED) != 0;   /* " + hb.base_mode + " & 128 → " + ((hb.base_mode & 128) !== 0) + " */",
          "uint32_t mode = hb.custom_mode;       /* " + hb.custom_mode + " → \"" + (m ? m[1] : "UNKNOWN") + "\" */"].forEach(function (l, i) {
          code.appendChild(h("span", { class: "ln" + ((hb.type === 6 ? i === 2 || i === 3 : i === 5 || i === 6) ? " cur" : "") }, l));
        });
      }
      upd();
    }

    function render() {
      tabs.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.t === tab ? "true" : "false"); });
      pane.innerHTML = "";
      if (tab === "gp") renderGP(); else if (tab === "ss") renderSS(); else renderHB();
      st.set({ tab: tab });
    }
    render();
  });
})();
