/* Тема 4, урок 1. Інтерактивна схема безпілотної системи: блоки, канали зв'язку,
 * перемикач «реальний дрон / SITL» — що підміняє симулятор і що лишається тим самим. */
(function () {
  "use strict";
  var h = EDC.h;
  var NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs) {
    var el = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }

  var CSS =
    ".wid-t4-system-diagram .sd-sw .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-t4-system-diagram svg{width:100%;display:block;margin:6px 0}" +
    ".wid-t4-system-diagram .sd-blk{cursor:pointer}" +
    ".wid-t4-system-diagram .sd-blk:focus{outline:none}" +
    ".wid-t4-system-diagram .sd-blk:focus rect.sd-r{stroke:var(--text);stroke-width:2.5}" +
    ".wid-t4-system-diagram .sd-lnk{cursor:pointer}" +
    ".wid-t4-system-diagram .sd-info{border:1px solid var(--line);border-radius:10px;padding:10px 14px;background:var(--surface-2);font-size:14.5px;line-height:1.55}" +
    ".wid-t4-system-diagram .sd-info h4{margin:0 0 4px;font-size:16px}" +
    ".wid-t4-system-diagram .sd-info ul{margin:4px 0;padding-left:20px}" +
    ".wid-t4-system-diagram .sd-sitl{border-left:3px solid var(--warn);padding-left:8px;margin-top:6px}" +
    ".wid-t4-system-diagram .sd-chips{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}" +
    ".wid-t4-system-diagram .sd-chips .btn{padding:3px 9px;font-size:13px}";

  // id: [назва (реальний), назва (SITL), роль, у SITL, де код / зв'язок з темами]
  var B = {
    sens: ["Датчики: IMU, барометр, компас", "Модель датчиків", "IMU (гіроскоп + акселерометр) — головний датчик стабілізації; барометр — висота за тиском; компас — курс. Опитуються сотні разів на секунду по SPI/I2C.", "Немає заліза: фізична модель «підробляє» показання IMU, барометра й компаса.", "Тема 3: SPI, I2C, BMP280."],
    gps: ["GPS", "Модель GPS", "Координати і швидкість 5–10 разів на секунду, UART. Не «правда»: позицію дає EKF, змішуючи GPS з IMU, барометром і компасом.", "Модель видає позицію навколо дому (у курсі — Київ, 50.4501, 30.5234, 180 м). Вимкнути можна параметром SIM_GPS1_ENABLE = 0 (урок 9).", "Тема 3: UART."],
    fc: ["Польотний контролер (STM32 + ArduPilot)", "ArduPilot SITL на твоєму ПК", "«Мозок»: датчики → EKF → регулятори → мікшер → ESC. Петлі стабілізації ~400 Гц — тому їх робить мікроконтролер, а не Linux.", "Той самий код ArduPilot, ті самі параметри, режими й MAVLink, але зібраний для ПК (build/sitl/bin/arducopter). Порти SERIAL0/1/2 стали TCP 5760/5762/5763.", "Тема 3: STM32, таймери, переривання. Своя логіка на борту — Lua (урок 7)."],
    esc: ["ESC → мотори", "Модель моторів і фізики", "ESC перетворює «газ X %» на трифазний струм безколекторного мотора. Команда від FC — PWM або DShot.", "Модель рахує тягу моторів, рух і вітер (SIM_WIND_SPD). Вібрації й перешкоди — лише приблизно: SITL не замінює польотних випробувань.", "Тема 3: ШІМ. Урок 8: DShot."],
    rc: ["RC-приймач (CRSF/ELRS)", "RC-приймача немає", "Ручне керування пілотом — окремий радіоканал з найвищим пріоритетом. Пілот будь-якої миті забирає керування в програми.", "Пульта немає: злетіти в STABILIZE не вийде, тому літаємо в GUIDED з GCS або з програми на C.", "Тема 3: UART (CRSF, SBUS)."],
    tel: ["Телеметрійний модем (SiK)", "TCP-порт 5760 (SERIAL0)", "Прозорий UART-міст на відстань. По ньому йде MAVLink. Повільний: 57600 бод ≈ 5760 Б/с — рахуй байти повідомлень.", "Замість радіо — TCP 127.0.0.1:5760. SITL чекає підключення GCS сюди і без нього не запускає симуляцію.", "Тема 3, урок 9: UART. Урок 1, вправа 3: завантаження каналу."],
    cc: ["Companion computer (Raspberry Pi 5)", "Твоя програма на C (TCP 5762)", "Бортовий комп'ютер: журнал, складна логіка місії, твій код на C + MAVLink C library. Підключений до TELEM2 по UART 921600. Моторами НЕ керує.", "Та сама програма підключається до tcp:127.0.0.1:5762 (SERIAL1). На дроні змінюється лише адреса: serial:/dev/serial0:921600.", "Уроки 3–9: mav_link.c, drone.c. Урок 8: Pi на дроні."],
    pult: ["Пульт RC (пілот)", "Пульта немає", "Стіки й перемикач режимів (STABILIZE / LOITER / RTL). Пілот з пультом — обов'язковий на кожному польоті реального дрона.", "Немає. Втрату пульта (RC failsafe) у SITL імітують окремо.", "Урок 9: FS_THR_ENABLE."],
    gcs: ["Наземна станція (GCS)", "GCS на ПК (Mission Planner / QGC)", "Карта, приладова панель, планування маршрутів, параметри. Твоя програма на C теж може бути GCS (sysid 245).", "Mission Planner / QGroundControl підключається до TCP 5760. Твоя програма — до 5762; ArduPilot маршрутизує MAVLink між ними.", "Уроки 3–7."]
  };
  // з'єднання: [від, до, підпис реальний, підпис SITL, пояснення]
  var LNK = [
    ["sens", "fc", "SPI / I2C", "у пам'яті процесу", "Датчики → контролер: сотні разів на секунду. У SITL модель передає дані функціями всередині процесу."],
    ["gps", "fc", "UART", "у пам'яті процесу", "GPS → контролер, протокол u-blox (SERIAL3)."],
    ["fc", "esc", "PWM / DShot", "у пам'яті процесу", "Газ кожного мотора після мікшера. Програма на C сюди не лізе — тільки високорівневі команди."],
    ["rc", "fc", "UART (CRSF)", "—", "Приймач → контролер: положення стіків, перемикач режимів."],
    ["fc", "tel", "UART TELEM1", "—", "MAVLink у модем: SERIAL1_PROTOCOL = 2, SERIAL1_BAUD = 57."],
    ["fc", "cc", "UART TELEM2, 921600, MAVLink", "TCP 5762 (SERIAL1)", "Companion-канал: те саме, що телеметрія, але по дроту й швидше. SERIAL2_PROTOCOL = 2, SERIAL2_BAUD = 921."],
    ["tel", "gcs", "радіо 433/868/915 МГц, MAVLink", "TCP 5760 (SERIAL0)", "Телеметрія: дрон ↔ GCS. Координати, батарея, режим; назад — команди й маршрути."],
    ["pult", "rc", "радіо 2.4 ГГц / 868 МГц (ELRS)", "—", "Канал RC: пульт пілота → дрон. Окремий від телеметрії, свій failsafe."]
  ];
  var WIDE = { w: 680, h: 430, board: [8, 8, 664, 280], ground: [8, 316, 664, 106],
    pos: { sens: [20, 36, 150, 56], gps: [20, 116, 150, 44], rc: [20, 196, 150, 50], fc: [235, 70, 180, 100], esc: [516, 36, 150, 56], cc: [516, 136, 150, 64], tel: [270, 214, 150, 50], pult: [20, 346, 150, 56], gcs: [270, 342, 200, 64] } };
  var NARROW = { w: 360, h: 640, board: [4, 4, 352, 432], ground: [4, 460, 352, 176],
    pos: { sens: [12, 32, 160, 52], esc: [188, 32, 160, 52], gps: [12, 100, 160, 42], fc: [96, 168, 168, 92], rc: [12, 290, 124, 50], cc: [224, 284, 124, 62], tel: [104, 370, 152, 50], pult: [12, 506, 150, 56], gcs: [184, 560, 164, 64] } };

  EDC.register("t4-system-diagram", "схема безпілотної системи: хто з ким і як", function (body) {
    var wrap = h("div", { class: "wid-t4-system-diagram" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("t4-system-diagram", { sitl: false, sel: "fc" });
    var S = st.get(), sitl = !!S.sitl, sel = S.sel || "fc", selLink = null;

    wrap.appendChild(h("p", { class: "w-hint" },
      "Клікни блок або лінію зв'язку — праворуч/нижче з'явиться, що він робить і як з'єднаний. " +
      "Перемкни на SITL: побачиш, що симулятор підміняє залізо, а автопілот і MAVLink лишаються тими самими."));
    var bReal = h("button", { type: "button", class: "btn", onclick: function () { sitl = false; paint(); } }, "Реальний дрон");
    var bSitl = h("button", { type: "button", class: "btn", onclick: function () { sitl = true; paint(); } }, "SITL (симулятор)");
    wrap.appendChild(h("div", { class: "w-row sd-sw", role: "group", "aria-label": "Режим схеми" }, bReal, bSitl));
    var svg = s("svg", { role: "group", "aria-label": "Схема системи" });
    wrap.appendChild(svg);
    var chips = h("div", { class: "sd-chips", role: "group", "aria-label": "Блоки схеми" });
    wrap.appendChild(chips);
    var info = h("div", { class: "sd-info", "aria-live": "polite" });
    wrap.appendChild(info);

    function txtLines(x, y, w, lines, size, weight, fill) {
      var t = s("text", { x: x + w / 2, y: y, "text-anchor": "middle", "font-size": size, "font-weight": weight, fill: fill, "font-family": "system-ui,sans-serif" });
      lines.forEach(function (l, i) { var sp = s("tspan", { x: x + w / 2, dy: i ? size * 1.2 : 0 }); sp.textContent = l; t.appendChild(sp); });
      return t;
    }
    function wrapText(str, max) {
      var words = str.split(" "), out = [], cur = "";
      words.forEach(function (w) { if ((cur + " " + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim(); });
      if (cur) out.push(cur);
      return out;
    }
    function label(x, y, str) {
      var t = s("text", { x: x, y: y, "font-size": 12, "font-weight": 700, fill: "var(--muted)", "font-family": "system-ui,sans-serif" });
      t.textContent = str;
      return t;
    }
    function edge(c, r, to) { // точка виходу променя з центру c до to з прямокутника r
      var dx = to[0] - c[0], dy = to[1] - c[1];
      var tx = dx ? ((dx > 0 ? r[0] + r[2] : r[0]) - c[0]) / dx : Infinity, ty = dy ? ((dy > 0 ? r[1] + r[3] : r[1]) - c[1]) / dy : Infinity;
      var t = Math.min(tx, ty);
      return [c[0] + dx * t, c[1] + dy * t];
    }
    function center(r) { return [r[0] + r[2] / 2, r[1] + r[3] / 2]; }
    function absent(id) { return sitl && (id === "rc" || id === "pult"); }

    function paint() {
      bReal.setAttribute("aria-pressed", sitl ? "false" : "true");
      bSitl.setAttribute("aria-pressed", sitl ? "true" : "false");
      st.set({ sitl: sitl, sel: sel });
      var L = (wrap.clientWidth || 700) < 560 ? NARROW : WIDE;
      svg.setAttribute("viewBox", "0 0 " + L.w + " " + L.h);
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var bd = L.board, gd = L.ground;
      svg.appendChild(s("rect", { x: bd[0], y: bd[1], width: bd[2], height: bd[3], rx: 12, fill: "none", stroke: "var(--line)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }));
      svg.appendChild(label(bd[0] + 12, bd[1] + 18, sitl ? "ПРОЦЕС arducopter НА ПК" : "БОРТ (на дроні)"));
      svg.appendChild(s("rect", { x: gd[0], y: gd[1], width: gd[2], height: gd[3], rx: 12, fill: "none", stroke: "var(--line)", "stroke-width": 1.5, "stroke-dasharray": "6 4" }));
      svg.appendChild(label(gd[0] + 12, gd[1] + 18, sitl ? "ТВІЙ ПК (той самий)" : "ЗЕМЛЯ"));
      // лінії
      var labels = [];
      LNK.forEach(function (k, i) {
        var a = center(L.pos[k[0]]), b = center(L.pos[k[1]]);
        var off = absent(k[0]) || absent(k[1]);
        var lab = sitl ? k[3] : k[2];
        if (sitl && k[0] === "fc" && k[1] === "tel") { lab = "—"; off = true; }
        var on = selLink === i;
        var g = s("g", { class: "sd-lnk", tabindex: 0, role: "button", "aria-label": "Зв'язок: " + B[k[0]][sitl ? 1 : 0] + " — " + B[k[1]][sitl ? 1 : 0] + ", " + lab });
        g.appendChild(s("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: "transparent", "stroke-width": 14 }));
        g.appendChild(s("line", { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: on ? "var(--accent)" : off ? "var(--line)" : "var(--muted)", "stroke-width": on ? 3 : 1.6, "stroke-dasharray": off ? "3 4" : (k[2].indexOf("радіо") === 0 && !sitl ? "7 4" : "") }));
        if (!off && lab !== "у пам'яті процесу") {
          var ea = edge(a, L.pos[k[0]], b), eb = edge(b, L.pos[k[1]], a);
          var m = [(ea[0] + eb[0]) / 2, (ea[1] + eb[1]) / 2];
          var lg = s("g", { "aria-hidden": "true", style: "pointer-events:none" });
          var lines = wrapText(lab, 15);
          var tw = Math.max.apply(null, lines.map(function (x) { return x.length; })) * 5.9 + 8;
          var y0 = m[1] - (lines.length * 12.5 + 5) / 2;
          lg.appendChild(s("rect", { x: m[0] - tw / 2, y: y0, width: tw, height: lines.length * 12.5 + 5, rx: 4, fill: "var(--surface)", stroke: on ? "var(--accent)" : "var(--line)" }));
          lg.appendChild(txtLines(m[0] - tw / 2, y0 + 12, tw, lines, 10, on ? 700 : 400, "var(--text)"));
          labels.push(lg);
        }
        g.addEventListener("click", function () { selLink = i; sel = null; paint(); });
        g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); selLink = i; sel = null; paint(); } });
        svg.appendChild(g);
      });
      // блоки
      Object.keys(L.pos).forEach(function (id) {
        var r = L.pos[id], on = sel === id, ab = absent(id);
        var changed = sitl && id !== "gcs";
        var g = s("g", { class: "sd-blk", tabindex: 0, role: "button", "data-b": id, "aria-label": B[id][sitl ? 1 : 0], "aria-pressed": on ? "true" : "false" });
        g.appendChild(s("rect", { class: "sd-r", x: r[0], y: r[1], width: r[2], height: r[3], rx: 9,
          fill: ab ? "var(--surface-2)" : id === "fc" ? "var(--accent-soft)" : changed ? "var(--warn-soft)" : "var(--surface)",
          stroke: on ? "var(--accent)" : ab ? "var(--line)" : id === "fc" ? "var(--accent)" : changed ? "var(--warn)" : "var(--muted)", "stroke-width": on ? 2.8 : 1.3, "stroke-dasharray": ab ? "4 3" : "" }));
        var lines = wrapText(B[id][sitl ? 1 : 0], Math.floor(r[2] / 6.6));
        g.appendChild(txtLines(r[0], r[1] + r[3] / 2 - (lines.length - 1) * 7 + 4, r[2], lines, 11.5, id === "fc" ? 700 : 600, ab ? "var(--muted)" : "var(--text)"));
        g.addEventListener("click", function () { sel = id; selLink = null; paint(); });
        g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sel = id; selLink = null; paint(); } });
        svg.appendChild(g);
      });
      labels.forEach(function (x) { svg.appendChild(x); });
      chips.innerHTML = "";
      Object.keys(B).forEach(function (id) {
        chips.appendChild(h("button", { type: "button", class: "btn", "aria-pressed": sel === id ? "true" : "false", onclick: function () { sel = id; selLink = null; paint(); } }, B[id][sitl ? 1 : 0].split(" (")[0]));
      });
      info.innerHTML = "";
      if (sel) {
        var b = B[sel];
        info.appendChild(h("h4", null, b[sitl ? 1 : 0]));
        info.appendChild(h("div", null, b[2]));
        var ch = LNK.filter(function (k) { return k[0] === sel || k[1] === sel; });
        info.appendChild(h("div", { style: "margin-top:6px" }, h("b", null, "Канали:")));
        info.appendChild(h("ul", null, ch.map(function (k) {
          var other = k[0] === sel ? k[1] : k[0];
          return h("li", null, (k[0] === sel ? "→ " : "← ") + B[other][sitl ? 1 : 0] + ": " + (sitl ? k[3] : k[2]));
        })));
        info.appendChild(h("div", { class: "sd-sitl" }, h("b", null, sitl ? "У SITL: " : "А в SITL: "), b[3]));
        info.appendChild(h("div", { class: "w-hint", style: "margin-top:4px" }, b[4]));
      } else if (selLink !== null) {
        var k = LNK[selLink];
        info.appendChild(h("h4", null, B[k[0]][sitl ? 1 : 0] + " ↔ " + B[k[1]][sitl ? 1 : 0]));
        info.appendChild(h("div", null, h("b", null, "Реальний дрон: "), k[2]));
        info.appendChild(h("div", null, h("b", null, "SITL: "), k[3]));
        info.appendChild(h("div", { style: "margin-top:4px" }, k[4]));
      }
      if (sitl) info.appendChild(h("p", { class: "w-hint", style: "margin:8px 0 0" },
        "Порти SITL: SERIAL0 — TCP 5760 (Mission Planner / QGC; SITL чекає на це підключення), SERIAL1 — TCP 5762 (наша програма), SERIAL2 — TCP 5763 (друга програма)."));
    }
    paint();
    var lastW = wrap.clientWidth;
    window.addEventListener("resize", function () { var w = wrap.clientWidth; if ((w < 560) !== (lastW < 560)) paint(); lastW = w; });
  });
})();
