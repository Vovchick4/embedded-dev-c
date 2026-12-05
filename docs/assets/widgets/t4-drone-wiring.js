/* Тема 4, урок 8. Схема з'єднань навчального дрона (Pixhawk 6C, Raspberry Pi 5 на TELEM2, окремий BEC):
 * клік по з'єднанню — сигнали, параметри ArduPilot, типові помилки; «діагностика» підключення Pi.
 * Дані — за уроком 8; розпіновку роз'ємів звіряй з документацією своєї плати. */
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
    ".wid-t4-drone-wiring .dw-scroll{overflow-x:auto;border:1px solid var(--line);border-radius:10px;background:var(--surface-2)}" +
    ".wid-t4-drone-wiring svg{display:block;width:100%;min-width:600px}" +
    ".wid-t4-drone-wiring .dw-c{cursor:pointer}" +
    ".wid-t4-drone-wiring .dw-c:focus{outline:none}" +
    ".wid-t4-drone-wiring .dw-c:focus path.dw-v{stroke-width:4}" +
    ".wid-t4-drone-wiring .dw-chips{display:flex;flex-wrap:wrap;gap:4px;margin:8px 0}" +
    ".wid-t4-drone-wiring .dw-chips .btn{padding:3px 9px;font-size:13px}" +
    ".wid-t4-drone-wiring .dw-chips .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-t4-drone-wiring .dw-info{border:1px solid var(--line);border-radius:10px;padding:10px 14px;font-size:14.5px;line-height:1.55}" +
    ".wid-t4-drone-wiring .dw-info h4{margin:0 0 4px;font-size:16px}" +
    ".wid-t4-drone-wiring .dw-info ul{margin:4px 0;padding-left:20px}" +
    ".wid-t4-drone-wiring .dw-tw{overflow-x:auto}" +
    ".wid-t4-drone-wiring table{display:table;width:auto;font:13px var(--mono);margin:6px 0}" +
    ".wid-t4-drone-wiring td,.wid-t4-drone-wiring th{padding:3px 8px;white-space:nowrap}" +
    ".wid-t4-drone-wiring .dw-note{font-size:13px;color:var(--warn);margin:6px 0}" +
    ".wid-t4-drone-wiring .dw-diag{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 14px;margin:8px 0;font-size:14px}" +
    ".wid-t4-drone-wiring .dw-diag label{display:flex;flex-direction:column;gap:2px}" +
    ".wid-t4-drone-wiring .dw-diag select{font-size:14px;padding:3px}" +
    ".wid-t4-drone-wiring .w-term{min-height:0;white-space:pre-wrap}";

  // Компоненти: [x, y, w, h, назва, підпис]
  var COMP = {
    bat: [20, 20, 140, 46, "LiPo 4S", "14.8–16.8 В, 5000 мА·год"],
    pm: [20, 110, 140, 46, "Модуль живлення", "V, I, 5 В"],
    gps: [20, 190, 140, 50, "GPS M10 + компас", "на щоглі, стрілка вперед"],
    lap: [20, 280, 140, 46, "Ноутбук", "Mission Planner"],
    pdb: [200, 26, 140, 36, "Плата розподілу", ""],
    esc1: [560, 20, 112, 34, "ESC1 → M1", ""], esc2: [560, 62, 112, 34, "ESC2 → M2", ""],
    esc3: [560, 104, 112, 34, "ESC3 → M3", ""], esc4: [560, 146, 112, 34, "ESC4 → M4", ""],
    sik: [520, 214, 152, 42, "SiK-модем", "433/868/915 МГц"],
    pi: [520, 286, 152, 56, "Raspberry Pi 5", "GPIO14/15, GND"],
    bec: [520, 382, 152, 40, "BEC 5 В 5 А", "окремий!"],
    elrs: [262, 372, 150, 42, "ELRS-приймач", "CRSF"]
  };
  var FC = [240, 110, 200, 220];
  var PORTS = [[240, 133, "POWER", "l"], [240, 215, "GPS1", "l"], [240, 303, "USB", "l"], [440, 150, "MAIN OUT M1..M4", "r"], [440, 235, "TELEM1", "r"], [440, 300, "TELEM2", "r"], [337, 330, "UART (SERIALx)", "b"]];

  // З'єднання: id, path, назва, сигнали, параметри, помилки, колір-тип (p — живлення, s — сигнал)
  var C = [
    { id: "bat-pm", sh: "LiPo → модуль живлення", d: "M90 66 V110", k: "p", t: "LiPo → модуль живлення", sig: ["силове живлення 14.8 В номінал, 16.8 В повна (4S: 4 × 3.7 В)", "< 3.5 В на банку під навантаженням — пора сідати"], par: ["BATT_MONITOR", "BATT_VOLT_MULT", "BATT_AMP_PERVLT", "BATT_CAPACITY = 5000"], err: [["Не відкалібровано датчик струму", "battery_remaining бреше, RTL запізно — перевір мультиметром, налаштуй BATT_AMP_PERVLT"]] },
    { id: "pm-fc", sh: "POWER", d: "M160 133 H240", k: "p", t: "Модуль живлення → POWER", sig: ["5 В живлення контролера", "вимірювання напруги (V) і струму (I) батареї — АЦП STM32"], par: ["BATT_MONITOR", "BATT_VOLT_MULT", "BATT_AMP_PERVLT"], err: [["Напруга в Mission Planner ≠ мультиметр", "звір ±0.1 В (чекліст стенду) і виправ BATT_VOLT_MULT"]] },
    { id: "bat-pdb", sh: "Живлення ESC", d: "M160 44 H200 M340 44 H545 M545 37 V163 M545 37 H560 M545 79 H560 M545 121 H560 M545 163 H560", k: "p", t: "LiPo → плата розподілу → 4 × ESC", sig: ["силове живлення ESC (великі струми)"], par: [], err: [["Пропелери на моторах під час налаштування", "травми. Ніколи не став пропелери на столі — лише на полігоні, після всіх перевірок, з пілотом"]] },
    { id: "fc-esc", sh: "MAIN OUT → ESC", d: "M440 150 H522 M522 30 V170 M522 30 H560 M522 72 H560 M522 114 H560 M522 156 H560", k: "s", t: "MAIN OUT M1..M4 → ESC", sig: ["PWM: імпульс 1000–2000 мкс (потрібна калібровка ESC)", "або DShot150/300/600: цифровий кадр 16 бітів з CRC, без калібровки"], par: ["MOT_PWM_TYPE: 0 — PWM, 6 — DShot600", "Frame Type: Quad, X"], err: [["DShot на виході, який його не підтримує", "на Pixhawk DShot — лише на виходах FMU; дивись документацію своєї плати"], ["Неправильний порядок або напрямок моторів", "Motor Test без пропелерів, 5–10 % газу"]] },
    { id: "fc-sik", sh: "TELEM1 ↔ SiK", d: "M440 235 H520", k: "s", t: "TELEM1 (SERIAL1) ↔ SiK-модем", sig: ["UART: TX → RX, RX ← TX, GND", "прозорий міст MAVLink до модема біля ноутбука"], par: ["SERIAL1_PROTOCOL = 2", "SERIAL1_BAUD = 57 (57600)", "на ноутбуці: serial:/dev/ttyUSB0:57600"], err: [["Модем не на дозволеній частоті", "порушення правил і перешкоди — бери версію модема для свого регіону"]] },
    { id: "fc-pi", sh: "TELEM2 ↔ Pi", d: "M440 300 H520", k: "s", t: "TELEM2 (SERIAL2) ↔ Raspberry Pi 5 (UART)", pins: true, sig: ["TX однієї сторони → RX іншої, спільна GND", "логіка 3.3 В з обох боків — перетворювач рівнів не потрібен (5-вольтовий UART на піни Pi подавати НЕ можна)", "+5V роз'єму TELEM — НЕ підключати"], par: ["SERIAL2_PROTOCOL = 2 (MAVLink2)", "SERIAL2_BAUD = 921 (921600)", "BRD_SER2_RTSCTS = 0 (дроти RTS/CTS не підключені)", "Pi: raspi-config → login shell over serial — No, serial hardware — Yes", "програма: serial:/dev/serial0:921600"],
      err: [["TX→TX, RX→RX", "немає HEARTBEAT, «Автопілот не знайдено» — перехресно TX → RX, плюс GND"], ["SERIAL2_BAUD не збігається з адресою", "сміття, немає HEARTBEAT — 921 ↔ :921600"], ["BRD_SER2_RTSCTS «авто», а RTS/CTS не підключені", "дані йдуть уривками або не йдуть — BRD_SER2_RTSCTS = 0"], ["Консоль Linux на UART", "Linux пише в порт, MAVLink ламається — raspi-config: login shell — No"], ["Permission denied на /dev/ttyAMA0", "sudo usermod -a -G dialout $USER, перезайти"]] },
    { id: "fc-gps", sh: "GPS1 ↔ GPS+компас", d: "M160 215 H240", k: "s", t: "GPS1 (SERIAL3) ↔ GPS M10 + компас", sig: ["GPS — UART, протокол u-blox (ArduPilot сам налаштовує модуль)", "компас — I2C (у типовому модулі для Pixhawk іде тим самим кабелем у GPS1)"], par: ["SERIAL3_PROTOCOL = 5 (GPS)", "COMPASS_ORIENT — якщо модуль не можна розвернути стрілкою вперед"], err: [["Стрілка GPS/компаса не вперед", "дрон кружляє, «EKF yaw reset» — розверни модуль або задай COMPASS_ORIENT"], ["Компас біля силових дротів", "струм моторів спотворює магнітне поле — щогла подалі"]] },
    { id: "fc-elrs", sh: "UART ↔ ELRS", d: "M337 330 V372", k: "s", t: "UART (SERIALx) ↔ ELRS-приймач", sig: ["CRSF, UART 420000 бод", "RC IN на Pixhawk — для SBUS/PPM; CRSF у курсі підключаємо до повного UART"], par: ["SERIALx_PROTOCOL = 23 (RCIN) на тому порту, куди підключено", "FS_THR_ENABLE — failsafe пульта", "Flight Modes: перемикач STABILIZE / LOITER / RTL"], err: [["Не налаштовано failsafe пульта і перемикач режимів", "пілот не зможе забрати керування в програми — налаштуй обов'язково"]] },
    { id: "fc-usb", sh: "USB", d: "M160 303 H240", k: "s", t: "USB ↔ ноутбук", sig: ["прошивка (Install Firmware), калібрування, параметри в Mission Planner"], par: ["адреса для програм: serial:/dev/ttyACM0:115200"], err: [["Калібрування пропущено", "PreArm-помилки компаса й акселерометра — Setup → Mandatory Hardware"]] },
    { id: "bec-pi", sh: "BEC → Pi", d: "M14 43 H8 V432 H596 V422 M596 382 V342", k: "p", t: "LiPo → BEC 5 В 5 А → Raspberry Pi 5", sig: ["окреме живлення Pi: Pi 5 під навантаженням бере кілька ампер"], par: ["вправа 6: bec_ok — запас 20 %"], err: [["Pi живиться від 5 В контролера / TELEM-піна", "перезавантаження Pi, просідання FC — окремий BEC 5 В / 5 А"]] }
  ];

  EDC.register("t4-drone-wiring", "з'єднання дрона курсу: Pixhawk 6C, Raspberry Pi 5, живлення", function (body) {
    var wrap = h("div", { class: "wid-t4-drone-wiring" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("t4-drone-wiring", { sel: "fc-pi" });
    var sel = st.get().sel || "fc-pi";

    wrap.appendChild(h("p", { class: "w-hint" },
      "Клікни лінію з'єднання (або кнопку під схемою): побачиш сигнали, параметри ArduPilot і типові помилки. " +
      "Нижче — «діагностика»: зібери підключення Pi з помилками і подивись, що надрукує програма."));
    var svg = s("svg", { viewBox: "0 0 690 444", role: "group", "aria-label": "Схема з'єднань дрона курсу" });
    wrap.appendChild(h("div", { class: "dw-scroll" }, svg));
    var chips = h("div", { class: "dw-chips", role: "group", "aria-label": "З'єднання" });
    wrap.appendChild(chips);
    var info = h("div", { class: "dw-info", "aria-live": "polite" });
    wrap.appendChild(info);
    wrap.appendChild(h("p", { class: "dw-note" }, "Як в уроці: нумерацію пінів роз'єму TELEM і склад комплекту звір з документацією своєї плати й постачальника. Мотори на стенді — лише без пропелерів."));

    function text(x, y, t, size, weight, fill, anchor) {
      var e = s("text", { x: x, y: y, "font-size": size, "font-weight": weight || 400, fill: fill || "var(--text)", "font-family": "system-ui,sans-serif", "text-anchor": anchor || "middle" });
      e.textContent = t; return e;
    }
    function paint() {
      st.set({ sel: sel });
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      // з'єднання (під блоками)
      C.forEach(function (c) {
        var on = c.id === sel;
        var g = s("g", { class: "dw-c", tabindex: 0, role: "button", "aria-label": c.t, "aria-pressed": on ? "true" : "false" });
        g.appendChild(s("path", { d: c.d, fill: "none", stroke: "transparent", "stroke-width": 14 }));
        g.appendChild(s("path", { class: "dw-v", d: c.d, fill: "none", stroke: on ? "var(--accent)" : c.k === "p" ? "var(--bad)" : "var(--muted)", "stroke-width": on ? 3.4 : c.k === "p" ? 2 : 1.6, "stroke-dasharray": c.k === "p" ? "" : "" }));
        g.addEventListener("click", function () { sel = c.id; paint(); });
        g.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); sel = c.id; paint(); } });
        svg.appendChild(g);
      });
      // контролер
      svg.appendChild(s("rect", { x: FC[0], y: FC[1], width: FC[2], height: FC[3], rx: 12, fill: "var(--accent-soft)", stroke: "var(--accent)", "stroke-width": 1.6 }));
      svg.appendChild(text(340, 200, "Pixhawk 6C", 15, 700));
      svg.appendChild(text(340, 218, "STM32H743, ArduPilot", 11, 400, "var(--muted)"));
      svg.appendChild(text(340, 234, "2 МБ flash (Lua є)", 11, 400, "var(--muted)"));
      PORTS.forEach(function (p) {
        var w = p[2].length * 6 + 10, x = p[3] === "l" ? p[0] + 4 : p[3] === "r" ? p[0] - w - 4 : p[0] - w / 2, y = p[3] === "b" ? p[1] - 22 : p[1] - 9;
        svg.appendChild(s("rect", { x: x, y: y, width: w, height: 18, rx: 4, fill: "var(--surface)", stroke: "var(--accent)" }));
        svg.appendChild(text(x + w / 2, y + 13, p[2], 10, 700, "var(--accent-text)"));
      });
      Object.keys(COMP).forEach(function (k) {
        var c = COMP[k];
        svg.appendChild(s("rect", { x: c[0], y: c[1], width: c[2], height: c[3], rx: 8, fill: "var(--surface)", stroke: "var(--muted)", "stroke-width": 1.2 }));
        svg.appendChild(text(c[0] + c[2] / 2, c[1] + (c[5] ? c[3] / 2 - 1 : c[3] / 2 + 4), c[4], 12, 600));
        if (c[5]) svg.appendChild(text(c[0] + c[2] / 2, c[1] + c[3] / 2 + 13, c[5], 10, 400, "var(--muted)"));
      });
      svg.appendChild(text(12, 440, "червоне — живлення, сіре — сигнали", 10, 400, "var(--muted)", "start"));
      chips.innerHTML = "";
      C.forEach(function (c) { chips.appendChild(h("button", { type: "button", class: "btn", "aria-pressed": c.id === sel ? "true" : "false", onclick: function () { sel = c.id; paint(); } }, c.sh)); });
      var c0 = C.filter(function (c) { return c.id === sel; })[0];
      info.innerHTML = "";
      info.appendChild(h("h4", null, c0.t));
      info.appendChild(h("b", null, "Сигнали:"));
      info.appendChild(h("ul", null, c0.sig.map(function (x) { return h("li", null, x); })));
      if (c0.pins) {
        info.appendChild(h("div", { class: "dw-tw" }, h("table", null,
          h("thead", null, h("tr", null, h("th", null, "TELEM2 (Pixhawk 6C)"), h("th", null, ""), h("th", null, "Raspberry Pi 5"))),
          h("tbody", null, [["1 +5V", "✕", "НЕ ПІДКЛЮЧАТИ"], ["2 TX", "→", "RXD (GPIO15, пін 10)"], ["3 RX", "←", "TXD (GPIO14, пін 8)"], ["6 GND", "—", "GND (пін 6)"]].map(function (r) {
            return h("tr", null, r.map(function (x) { return h("td", null, x); }));
          })))));
        info.appendChild(h("div", { class: "w-hint" }, "Живлення Pi — окремий BEC 5 В / 5 А (не від FC!). На Pi: /dev/serial0 → ttyAMA0; якщо на Pi 5 ttyAMA0 не з'явився — dtparam=uart0=on у /boot/firmware/config.txt."));
      }
      if (c0.par.length) { info.appendChild(h("b", null, "Параметри / налаштування:")); info.appendChild(h("ul", null, c0.par.map(function (x) { return h("li", null, h("code", null, x)); }))); }
      info.appendChild(h("b", null, "Типові помилки:"));
      info.appendChild(h("ul", null, c0.err.map(function (e) { return h("li", null, h("span", { class: "w-bad" }, e[0]), " — " + e[1]); })));
    }
    paint();

    // ---- Діагностика Pi ↔ TELEM2 ----
    wrap.appendChild(h("h4", { style: "margin:14px 0 4px;font-size:15px" }, "Діагностика: Raspberry Pi на TELEM2"));
    var OPTS = [
      ["wire", "Дроти TX/RX", [["x", "перехресно: TX → RX, RX ← TX"], ["s", "прямо: TX → TX, RX → RX"]]],
      ["gnd", "GND", [["y", "спільна земля є"], ["n", "GND не підключено"]]],
      ["pwr", "Живлення Pi", [["bec", "окремий BEC 5 В 5 А"], ["fc", "від +5V роз'єму TELEM2"]]],
      ["proto", "SERIAL2_PROTOCOL", [["2", "2 — MAVLink2"], ["1", "1 — MAVLink1"], ["5", "5 — GPS"], ["-1", "-1 — нічого"]]],
      ["baud", "SERIAL2_BAUD", [["921", "921 (921600)"], ["115", "115 (115200)"], ["57", "57 (57600)"]]],
      ["rts", "BRD_SER2_RTSCTS", [["0", "0 — вимкнено"], ["2", "2 — авто"]]],
      ["con", "Консоль Linux на UART", [["n", "вимкнено (raspi-config: No)"], ["y", "увімкнено"]]],
      ["grp", "Користувач у групі dialout", [["y", "так"], ["n", "ні"]]]
    ];
    var cfg = { wire: "x", gnd: "y", pwr: "bec", proto: "2", baud: "921", rts: "0", con: "n", grp: "y" };
    var grid = h("div", { class: "dw-diag" });
    OPTS.forEach(function (o) {
      var se = h("select", { id: "dw-" + o[0], "data-o": o[0] }, o[2].map(function (v) { return h("option", { value: v[0] }, v[1]); }));
      se.value = cfg[o[0]];
      se.addEventListener("change", function () { cfg[o[0]] = se.value; diag(); });
      grid.appendChild(h("label", { for: "dw-" + o[0] }, o[1], se));
    });
    wrap.appendChild(grid);
    var term = h("div", { class: "w-term", "aria-live": "polite" });
    var verdict = h("div", { style: "font-size:14px;margin:6px 0" });
    wrap.appendChild(h("div", { class: "w-hint" }, "$ ./scripts/run.sh lesson04_telemetry serial:/dev/serial0:921600 4"));
    wrap.appendChild(term);
    wrap.appendChild(verdict);
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", onclick: function () { cfg = { wire: "x", gnd: "y", pwr: "bec", proto: "2", baud: "921", rts: "0", con: "n", grp: "y" }; sync(); } }, "Усе правильно"),
      h("button", { type: "button", class: "btn", onclick: function () { cfg = { wire: "s", gnd: "y", pwr: "fc", proto: "2", baud: "57", rts: "2", con: "y", grp: "n" }; sync(); } }, "Усе неправильно (знайди 6 помилок)")));
    function sync() { OPTS.forEach(function (o) { grid.querySelector("[data-o=" + o[0] + "]").value = cfg[o[0]]; }); diag(); }
    function diag() {
      var L = [], why = [];
      if (cfg.grp === "n") {
        L.push("Не вдалося відкрити /dev/ttyAMA0: Permission denied");
        L.push("Підключаюся до serial:/dev/serial0:921600 ...");
        L.push("Автопілот не знайдено. Чи запущено SITL (або чи підключено дрон)?");
        why.push("немає доступу до порту: sudo usermod -a -G dialout $USER і перезайти");
      } else {
        L.push("Підключаюся до serial:/dev/serial0:921600 ...");
        if (cfg.wire === "s") why.push("TX→TX: обидва передавачі говорять в один дріт, приймачі нічого не чують");
        if (cfg.gnd === "n") why.push("без спільної GND рівні сигналів не мають спільного нуля");
        if (cfg.proto === "5" || cfg.proto === "-1") why.push("SERIAL2_PROTOCOL = " + cfg.proto + ": на порту не MAVLink");
        if (cfg.baud !== "921") why.push("SERIAL2_BAUD = " + cfg.baud + ", а програма відкриває 921600 — байти перетворюються на сміття");
        if (cfg.con === "y") why.push("консоль Linux пише в той самий UART і ламає MAVLink");
        if (cfg.rts === "2") why.push("BRD_SER2_RTSCTS «авто» без дротів RTS/CTS — дані йдуть уривками або не йдуть");
        if (why.length) {
          L.push("Автопілот не знайдено. Чи запущено SITL (або чи підключено дрон)?");
        } else {
          L.push(">>> Режим: STABILIZE (0)", ">>> DISARMED (мотори вимкнено)", "Автопілот знайдено (sysid 1).",
            "COMMAND_ACK: команда 511 -> ACCEPTED", "COMMAND_ACK: команда 511 -> ACCEPTED", "COMMAND_ACK: команда 511 -> ACCEPTED",
            "[ 0] 50.450100, 30.523400 | висота 0.0 м (AMSL 180.0 м) | курс 0° | ... | GPS fix 6, супутників 14");
          if (cfg.proto === "1") L.push("(SERIAL2_PROTOCOL = 1: автопілот шле MAVLink 1 — бібліотека розуміє обидві версії, але курс налаштовує 2)");
        }
      }
      if (cfg.pwr === "fc") why.push("Pi від +5V TELEM2: під навантаженням Pi перезавантажується, а контролер просідає — небезпечно в польоті. Потрібен окремий BEC 5 В 5 А");
      term.textContent = L.join("\n");
      verdict.innerHTML = "";
      if (!why.length) verdict.appendChild(h("span", { class: "w-ok" }, "Усе як в уроці: дані йдуть. Ті самі програми, змінилась лише адреса підключення."));
      else verdict.appendChild(h("div", null, h("span", { class: "w-bad" }, "Знайдено проблем: " + why.length), h("ul", { style: "margin:4px 0;padding-left:20px" }, why.map(function (w) { return h("li", null, w); }))));
    }
    diag();
  });
})();
