/* Віджет теми 3, урок 2: роз'єми Arduino на Nucleo-F446RE → піни STM32 і функції, що використовуються в курсі.
 * Дані — з таблиць уроків 2, 4, 5, 6, 7, 9, 10, 14 (нічого понад те, що є в уроках). */
(function () {
  "use strict";
  var h = EDC.h;
  // f: [функція, AF/режим HAL, урок, тег]
  var PINS = [
    { a: "D0", p: "PA3", f: [["USART2 RX — консоль ST-LINK (віртуальний COM-порт)", "GPIO_AF7_USART2", 3, "uart"]], warn: "За замовчуванням D0 не з'єднаний з PA3: пін зайнятий консоллю ST-LINK. Не використовуй у своїх схемах." },
    { a: "D1", p: "PA2", f: [["USART2 TX — консоль ST-LINK, сюди йде printf", "GPIO_AF7_USART2", 3, "uart"]], warn: "За замовчуванням D1 не з'єднаний з PA2: пін зайнятий консоллю ST-LINK. Не використовуй у своїх схемах." },
    { a: "D2", p: "PA10", f: [["USART1 RX — GPS TX (урок 10), CP2102 TXD (урок 14)", "GPIO_AF7_USART1", 9, "uart"]] },
    { a: "D3", p: "PB3", f: [["TIM2_CH2 — ШІМ, вільний для експериментів", "GPIO_AF1_TIM2", 5, "pwm"], ["SPI1 SCK (запасний варіант, якщо потрібен LD2)", "GPIO_AF5_SPI1", 9, "spi"]] },
    { a: "D4", p: "PB5", f: [["зовнішня кнопка до GND, внутрішня підтяжка GPIO_PULLUP", "GPIO_MODE_INPUT", 4, "gpio"]] },
    { a: "D5", p: "PB4", f: [["TIM3_CH1 — ШІМ, вільний для експериментів", "GPIO_AF2_TIM3", 5, "pwm"]] },
    { a: "D6", p: "PB10", f: [["TIM2_CH3 — сигнал ESC (examples/esc_test.c)", "GPIO_AF1_TIM2", 5, "pwm"]] },
    { a: "D7", p: "PA8", f: [["зовнішній світлодіод через 330 Ом", "GPIO_MODE_OUTPUT_PP", 4, "gpio"]] },
    { a: "D8", p: "PA9", f: [["USART1 TX — GPS RX (урок 10), CP2102 RXD — телеметрія 115200 (урок 14)", "GPIO_AF7_USART1", 9, "uart"]] },
    { a: "D9", p: "PC7", f: [["TIM3_CH2 — сервопривід SG90", "GPIO_AF2_TIM3", 5, "pwm"]], warn: "PC7 вміє бути й USART6 RX, але в курсі D9 зайнятий сервоприводом." },
    { a: "D10", p: "PB6", f: [["CS для SPI — звичайний вихід GPIO (наш вибір), у спокої HIGH", "GPIO_MODE_OUTPUT_PP", 9, "spi"]] },
    { a: "D11", p: "PA7", f: [["SPI1 MOSI", "GPIO_AF5_SPI1", 9, "spi"]] },
    { a: "D12", p: "PA6", f: [["SPI1 MISO", "GPIO_AF5_SPI1", 9, "spi"]] },
    { a: "D13", p: "PA5", f: [["LD2 — зелений світлодіод на платі, HIGH = світиться", "GPIO_MODE_OUTPUT_PP", 2, "gpio"], ["TIM2_CH1 — яскравість LD2 через ШІМ", "GPIO_AF1_TIM2", 5, "pwm"], ["SPI1 SCK", "GPIO_AF5_SPI1", 9, "spi"]],
      warn: "PA5 — це і LD2, і SCK SPI1: коли пін віддано SPI, керувати LD2 як GPIO не можна." },
    { a: "D14", p: "PB9", f: [["I2C1 SDA — MPU-6050, BMP280, QMC5883L", "GPIO_AF4_I2C1, режим GPIO_MODE_AF_OD", 9, "i2c"]] },
    { a: "D15", p: "PB8", f: [["I2C1 SCL", "GPIO_AF4_I2C1, режим GPIO_MODE_AF_OD", 9, "i2c"]] },
    { a: "A0", p: "PA0", f: [["ADC1 IN0 — потенціометр", "GPIO_MODE_ANALOG, ADC_CHANNEL_0", 6, "adc"], ["UART4 TX — до RX GPS у міні-проєкті", "GPIO_AF8_UART4", 14, "uart"]] },
    { a: "A1", p: "PA1", f: [["ADC1 IN1 — батарея 3S через дільник 33к/10к", "GPIO_MODE_ANALOG, ADC_CHANNEL_1", 6, "adc"], ["UART4 RX — від TX GPS у міні-проєкті", "GPIO_AF8_UART4", 14, "uart"]] },
    { a: "A2", p: "PA4", f: [["ADC1 IN4", "GPIO_MODE_ANALOG", 6, "adc"]] },
    { a: "A3", p: "PB0", f: [["ADC1 IN8", "GPIO_MODE_ANALOG", 6, "adc"]] },
    { a: "A4", p: "PC1", f: [["ADC1 IN11", "GPIO_MODE_ANALOG", 6, "adc"]] },
    { a: "A5", p: "PC0", f: [["ADC1 IN10", "GPIO_MODE_ANALOG", 6, "adc"]] },
    { a: "B1", p: "PC13", board: true, f: [["синя кнопка USER: натиснута = LOW, зовнішня підтяжка є (GPIO_NOPULL)", "GPIO_MODE_INPUT", 2, "gpio"], ["переривання EXTI13 → EXTI15_10_IRQHandler", "GPIO_MODE_IT_FALLING", 7, "gpio"]] },
    { a: "SWDIO", p: "PA13", board: true, f: [["лінія прошивки SWD (ST-LINK)", "—", 2, "swd"]], warn: "Не чіпай: зміниш режим — налагоджувач втратить зв'язок." },
    { a: "SWCLK", p: "PA14", board: true, f: [["лінія прошивки SWD (ST-LINK)", "—", 2, "swd"]], warn: "Не чіпай: зміниш режим — налагоджувач втратить зв'язок." }
  ];
  var TAGS = [["all", "усі"], ["pwm", "ШІМ"], ["uart", "UART"], ["i2c", "I2C"], ["spi", "SPI"], ["adc", "АЦП"], ["gpio", "GPIO"]];
  var LESSON_FILES = { 2: "02_mikrokontroler.html", 3: "03_platformio.html", 4: "04_gpio.html", 5: "05_taimery_shim.html", 6: "06_acp.html", 7: "07_pereryvannya.html", 9: "09_protokoly_uart_i2c_spi.html", 14: "14_mini_proekt_telemetriya.html" };

  EDC.register("t3-nucleo-pins", "роз'єми Nucleo-F446RE → піни STM32", function (body) {
    var P = ".wid-t3-nucleo-pins";
    body.classList.add("wid-t3-nucleo-pins");
    body.appendChild(h("style", null,
      P + " .np-board{display:grid;grid-template-columns:1fr 1fr;gap:12px;background:var(--surface-2);border-radius:12px;padding:10px;max-width:560px}" +
      P + " .np-col h5{margin:0 0 4px;font-size:12px;color:var(--muted);font-weight:600}" +
      P + " .np-pin{display:flex;width:100%;justify-content:space-between;gap:6px;font:13px var(--mono);padding:4px 8px;margin:2px 0;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text);cursor:pointer}" +
      P + " .np-pin small{color:var(--muted)}" +
      P + " .np-pin.dim{opacity:.35} .wid-t3-nucleo-pins .np-pin.tag{border-color:var(--accent);background:var(--accent-soft)}" +
      P + " .np-pin[aria-pressed=true]{outline:2px solid var(--accent);font-weight:700}" +
      P + " .np-pin.busy small{color:var(--bad)}" +
      P + " .np-tags .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      P + " .np-info{margin-top:10px;background:var(--surface-2);border-radius:10px;padding:10px 14px}" +
      P + " .np-info h4{margin:0 0 6px;font:700 18px var(--mono)}" +
      P + " .np-info ul{margin:4px 0;padding-left:20px} .wid-t3-nucleo-pins .np-info li{margin:3px 0}" +
      P + " .np-warn{background:var(--warn-soft);border-left:3px solid var(--warn);padding:6px 10px;border-radius:8px;margin:6px 0;font-size:14px}" +
      P + " .np-pw{font-size:13px;color:var(--muted);margin-top:6px}"));

    var st = EDC.store("t3-nucleo-pins", { sel: "D13", tag: "all" });
    var S = st.get(), sel = S.sel, tag = S.tag;
    body.appendChild(h("p", { class: "w-hint" },
      "Клікни пін роз'єму Arduino (або кнопку на платі) — побачиш, який це пін STM32, як його назвати в HAL і для чого він у курсі. " +
      "Фільтр підсвічує піни певної функції."));
    var tagRow = h("div", { class: "w-row np-tags", role: "group", "aria-label": "Фільтр функцій" });
    var tagBtns = TAGS.map(function (t) {
      var b = h("button", { type: "button", class: "btn", "data-t": t[0], onclick: function () { tag = t[0]; render(); } }, t[1]);
      tagRow.appendChild(b); return b;
    });
    body.appendChild(tagRow);
    var board = h("div", { class: "np-board" });
    var colD = h("div", { class: "np-col" }, h("h5", null, "CN5 + CN9: D15…D0"));
    var colA = h("div", { class: "np-col" }, h("h5", null, "CN8: A0…A5"));
    var btns = {};
    PINS.forEach(function (p) {
      var b = h("button", { type: "button", class: "np-pin", "data-pin": p.a, onclick: function () { sel = p.a; render(); } }, h("span", null, p.a), h("small", null, p.p));
      btns[p.a] = b;
    });
    for (var i = 15; i >= 0; i--) colD.appendChild(btns["D" + i]);
    for (var j = 0; j <= 5; j++) colA.appendChild(btns["A" + j]);
    colA.appendChild(h("h5", { style: "margin-top:12px" }, "На платі"));
    ["B1", "SWDIO", "SWCLK"].forEach(function (k) { colA.appendChild(btns[k]); });
    board.appendChild(colD); board.appendChild(colA);
    body.appendChild(board);
    body.appendChild(h("div", { class: "np-pw" }, "CN6 (живлення): 3V3 — вихід 3.3 В для датчиків, 5V — вихід 5 В від USB, GND, VIN — вхід 7–12 В, RESET. На піни — не більше 3.3 В."));
    var info = h("div", { class: "np-info", "aria-live": "polite" });
    body.appendChild(info);

    function render() {
      st.set({ sel: sel, tag: tag });
      tagBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-t") === tag ? "true" : "false"); });
      PINS.forEach(function (p) {
        var has = tag === "all" || p.f.some(function (f) { return f[3] === tag; });
        var b = btns[p.a];
        b.className = "np-pin" + (tag !== "all" ? (has ? " tag" : " dim") : "") + (p.warn && !p.board && (p.a === "D0" || p.a === "D1") ? " busy" : "");
        b.setAttribute("aria-pressed", p.a === sel ? "true" : "false");
        b.setAttribute("aria-label", p.a + " = " + p.p);
      });
      var p = PINS.filter(function (x) { return x.a === sel; })[0] || PINS[13];
      var port = p.p.charAt(1), num = parseInt(p.p.slice(2), 10);
      info.textContent = "";
      info.appendChild(h("h4", null, p.a + " = " + p.p));
      info.appendChild(h("div", null, "Порт " + port + ", пін " + num + ". У HAL: ", h("code", null, "GPIO" + port + ", GPIO_PIN_" + num),
        " (маска 1 << " + num + " = 0x" + ("0000" + (1 << num).toString(16).toUpperCase()).slice(-4) + "); тактування — ", h("code", null, "__HAL_RCC_GPIO" + port + "_CLK_ENABLE()"), "."));
      var ul = h("ul");
      p.f.forEach(function (f) {
        ul.appendChild(h("li", null, f[0], " — ", h("code", null, f[1]), " · ", h("a", { href: LESSON_FILES[f[2]] }, "урок " + f[2])));
      });
      info.appendChild(h("div", { style: "margin-top:6px;font-weight:600" }, "У курсі:"));
      info.appendChild(ul);
      if (p.warn) info.appendChild(h("div", { class: "np-warn" }, p.warn));
    }
    render();
  });
})();
