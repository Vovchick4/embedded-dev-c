/* Віджет теми 3, урок 8: регістри GPIOA (MODER, ODR, BSRR, IDR) і RCC->AHB1ENR. Адреси й біти — stm32f446xx.h. */
(function () {
  "use strict";
  var h = EDC.h;
  var MODES = [
    { v: 0, bits: "00", name: "вхід", short: "in", hal: "GPIO_MODE_INPUT" },
    { v: 1, bits: "01", name: "вихід", short: "out", hal: "GPIO_MODE_OUTPUT_PP" },
    { v: 2, bits: "10", name: "альтернативна (AF)", short: "AF", hal: "GPIO_MODE_AF_PP" },
    { v: 3, bits: "11", name: "аналоговий", short: "an", hal: "GPIO_MODE_ANALOG" }
  ];
  var PIN_NOTE = {
    2: "PA2 = USART2 TX (консоль ST-LINK, board_init ставить AF7).",
    3: "PA3 = USART2 RX (консоль ST-LINK).",
    5: "PA5 = LD2 (зелений світлодіод), Arduino D13.",
    13: "PA13 = SWDIO — лінія прошивки/налагодження. Не чіпай: зміниш режим — втратиш зв'язок з налагоджувачем.",
    14: "PA14 = SWCLK — лінія прошивки/налагодження. Не чіпай.",
    15: "PA15 після скидання — JTDI (альтернативна функція налагодження)."
  };
  var RESET_MODER = 0xA8000000; // скидне значення GPIOA->MODER у STM32F446 (PA13–PA15 — AF налагодження)

  function hex32(v) { return "0x" + ("00000000" + (v >>> 0).toString(16).toUpperCase()).slice(-8); }
  function hex16(v) { return "0x" + ("0000" + (v & 0xFFFF).toString(16).toUpperCase()).slice(-4); }
  function fieldOf(m, pin) { return (m >>> (pin * 2)) & 3; }

  EDC.register("t3-gpio-registers", "регістри GPIOA: MODER, ODR, BSRR, IDR", function (body) {
    var P = ".wid-t3-gpio-registers";
    body.classList.add("wid-t3-gpio-registers");
    body.appendChild(h("style", null,
      P + " .gr-pins{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;max-width:520px}" +
      P + " .gr-pin{font:12px var(--mono);padding:4px 0;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text);cursor:pointer;text-align:center}" +
      P + " .gr-pin small{display:block;font-size:10px;color:var(--muted)}" +
      P + " .gr-pin[aria-pressed=true]{outline:2px solid var(--accent);background:var(--accent-soft)}" +
      P + " .gr-pin.m1{border-color:var(--good)} .wid-t3-gpio-registers .gr-pin.m2{border-color:var(--warn)} .wid-t3-gpio-registers .gr-pin.m3{border-color:var(--muted);border-style:dashed}" +
      P + " .gr-pin.hi{background:var(--good-soft)}" +
      P + " .gr-modes .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      P + " .gr-reg{margin:8px 0;padding:8px 10px;background:var(--surface-2);border-radius:8px}" +
      P + " .gr-reg .nm{font:600 14px var(--mono)} .wid-t3-gpio-registers .gr-reg .ad{color:var(--muted);font:12px var(--mono)}" +
      P + " .gr-reg .val{font:700 16px var(--mono);float:right}" +
      P + " .gr-scroll{overflow-x:auto;padding:4px 0}" +
      P + " .gr-bits{flex-wrap:nowrap;gap:2px}" +
      P + " .gr-bits .w-cell{min-width:17px;padding:2px 0;font-size:12px}" +
      P + " .gr-bits .w-cell small{font-size:9px}" +
      P + " .gr-bits .fld{outline:2px solid var(--accent);outline-offset:-1px}" +
      P + " .gr-pair{display:flex;gap:1px;margin-right:3px}" +
      P + " .gr-led{display:inline-block;width:16px;height:16px;border-radius:50%;border:2px solid var(--line);vertical-align:middle;margin-right:6px}" +
      P + " .gr-led.on{background:var(--good);border-color:var(--good);box-shadow:0 0 10px var(--good)}" +
      P + " .gr-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .gr-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      P + " .gr-box.ok{background:var(--good-soft)}" +
      P + " .gr-term{min-height:0;padding:8px 12px}"));

    var st = EDC.store("t3-gpio-registers", null);
    var S = st.get() || {};
    var aen = !!S.aen, moder = typeof S.moder === "number" ? S.moder >>> 0 : RESET_MODER;
    var odr = S.odr | 0, ext = typeof S.ext === "number" ? S.ext : 0xFFFF, pin = typeof S.pin === "number" ? S.pin : 5;
    var bsrr = null, codeLines = [], msg = null, out = "";

    body.appendChild(h("p", { class: "w-hint" },
      "Обери пін GPIOA і режим — побачиш, які біти MODER змінюються і який рядок C це робить. Спершу ввімкни тактування порту " +
      "(RCC->AHB1ENR), інакше запис у регістри ігнорується. Потім запали LD2 (PA5) через BSRR."));

    var rccBtn = h("button", { type: "button", class: "btn", onclick: function () {
      aen = !aen;
      codeLines = aen ? ["RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;   /* біт 0 = 1: порт A тактується */",
        "(void)RCC->AHB1ENR;                    /* прочитати назад — такт має «дійти» */"] :
        ["RCC->AHB1ENR &= ~RCC_AHB1ENR_GPIOAEN;  /* біт 0 = 0: порт A без тактування */"];
      msg = null; bsrr = null; out = ""; render();
    } });
    body.appendChild(h("div", { class: "w-row" }, rccBtn,
      h("button", { type: "button", class: "btn", onclick: function () {
        aen = false; moder = RESET_MODER; odr = 0; bsrr = null; out = ""; msg = null;
        codeLines = ["/* скидання: GPIOA->MODER = 0xA8000000, ODR = 0, тактування вимкнене */"]; render();
      } }, "Скидання (RESET)"),
      h("button", { type: "button", class: "btn", onclick: function () {
        aen = true; moder = (RESET_MODER | (2 << 4) | (2 << 6)) >>> 0; odr = 0; bsrr = null; out = ""; msg = null;
        codeLines = ["board_init();   /* тактування A і C, PA2/PA3 -> AF7 (USART2) */"]; render();
      } }, "Як після board_init()")));

    body.appendChild(h("div", { style: "font-weight:600;margin-top:6px" }, "Піни порту A (клік — вибрати)"));
    var pinsBox = h("div", { class: "gr-pins", role: "group", "aria-label": "Піни GPIOA" });
    var pinBtns = [];
    for (var i = 0; i < 16; i++) {
      (function (n) {
        var b = h("button", { type: "button", class: "gr-pin", "data-pin": n, onclick: function () { pin = n; msg = null; render(); } });
        pinBtns.push(b); pinsBox.appendChild(b);
      })(i);
    }
    body.appendChild(pinsBox);
    var pinInfo = h("div", { class: "w-hint", style: "margin-top:6px" });
    body.appendChild(pinInfo);

    var modesBox = h("div", { class: "w-row gr-modes", role: "group", "aria-label": "Режим піна" });
    var modeBtns = MODES.map(function (m) {
      var b = h("button", { type: "button", class: "btn", "data-mode": m.v, onclick: function () { setMode(m.v); } }, m.bits + " " + m.name);
      modesBox.appendChild(b); return b;
    });
    body.appendChild(modesBox);
    var forget = h("input", { type: "checkbox", id: "gr-forget" });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "gr-forget", style: "display:inline-flex;gap:6px;align-items:flex-start" }, forget, "«Забути» скинути поле (лише |=) — типова помилка")));

    var actBox = h("div", { class: "w-row" });
    function act(label, fn) { actBox.appendChild(h("button", { type: "button", class: "btn primary", onclick: fn }, label)); }
    act("BSRR: set (HIGH)", function () { writeBsrr(1 << pin, "GPIOA->BSRR = (1UL << " + pin + ");          /* P" + "A" + pin + " = HIGH, атомарно */"); });
    act("BSRR: reset (LOW)", function () { writeBsrr(((1 << (pin + 16)) >>> 0), "GPIOA->BSRR = (1UL << (" + pin + " + 16));   /* PA" + pin + " = LOW */"); });
    act("ODR ^= (toggle)", function () {
      codeLines = ["GPIOA->ODR ^= (1UL << " + pin + ");   /* прочитати-змінити-записати: НЕ атомарно */"];
      if (aen) odr ^= (1 << pin); msg = aen ? null : "noclk"; bsrr = null; out = ""; render();
    });
    actBox.appendChild(h("button", { type: "button", class: "btn", onclick: function () {
      var v = aen ? (idr() >>> pin) & 1 : 0;
      codeLines = ["uint32_t level = (GPIOA->IDR >> " + pin + ") & 1UL;"];
      out = "level = " + v + (aen ? "" : "   (порт не тактується — регістр не оновлюється)"); bsrr = null; msg = null; render();
    } }, "Прочитати IDR"));
    var extBtn = h("button", { type: "button", class: "btn", onclick: function () { ext ^= (1 << pin); msg = null; render(); } });
    actBox.appendChild(extBtn);
    body.appendChild(actBox);

    var led = h("div", { style: "margin:6px 0" });
    var boxEl = h("div");
    var regsEl = h("div");
    var code = h("div", { class: "w-code" });
    var term = h("div", { class: "w-term gr-term" });
    body.appendChild(led);
    body.appendChild(boxEl);
    body.appendChild(h("div", { style: "font-weight:600" }, "Рядок C"));
    body.appendChild(code);
    body.appendChild(term);
    body.appendChild(regsEl);

    function idr() {
      var v = 0;
      for (var n = 0; n < 16; n++) {
        var f = fieldOf(moder, n), bit;
        if (f === 1) bit = (odr >>> n) & 1;          // вихід: на піні те, що в ODR
        else if (f === 3) bit = 0;                   // аналоговий: цифровий вхід вимкнено, IDR = 0
        else bit = (ext >>> n) & 1;                  // вхід / AF: рівень ззовні
        v |= bit << n;
      }
      return v;
    }

    function setMode(v) {
      var sh = pin * 2;
      var lines = [];
      if (!forget.checked) lines.push("GPIOA->MODER &= ~(3UL << (" + pin + " * 2));   /* поле PA" + pin + " = 00 */");
      if (v !== 0) lines.push("GPIOA->MODER |=  (" + v + "UL << (" + pin + " * 2));   /* поле PA" + pin + " = " + MODES[v].bits + " — " + MODES[v].name + " */");
      if (forget.checked && v === 0) lines.push("/* щоб отримати 00, треба саме скинути поле: |= нулем нічого не змінить */");
      codeLines = lines; bsrr = null; out = "";
      if (!aen) { msg = "noclk"; render(); return; }
      var before = fieldOf(moder, pin);
      if (!forget.checked) moder = (moder & ~((3 << sh) >>> 0)) >>> 0;
      moder = (moder | ((v << sh) >>> 0)) >>> 0;
      var after = fieldOf(moder, pin);
      msg = (after !== v) ? { bad: "Було " + MODES[before].bits + ", зробили |= " + MODES[v].bits + " → вийшло " + MODES[after].bits +
        " (" + MODES[after].name + ") замість «" + MODES[v].name + "». Спершу скидай поле: &= ~(3UL << " + sh + ")." } :
        (pin === 13 || pin === 14) ? { bad: "Ти змінив режим лінії SWD (PA" + pin + "). На реальній платі налагоджувач втратив би зв'язок — прошити можна буде лише з затиснутою RESET." } : null;
      render();
    }

    function writeBsrr(val, line) {
      codeLines = [line, "/* нулі в BSRR нічого не змінюють, тому «=», а не «|=» */"]; out = "";
      bsrr = val >>> 0;
      if (!aen) { msg = "noclk"; render(); return; }
      var set = bsrr & 0xFFFF, rst = (bsrr >>> 16) & 0xFFFF;
      odr = (odr & ~rst | set) & 0xFFFF;
      msg = fieldOf(moder, pin) !== 1 ? { warn: "ODR змінився, але PA" + pin + " не в режимі виходу (MODER = " + MODES[fieldOf(moder, pin)].bits + ") — на піні нічого не зміниться." } : null;
      render();
    }

    function bitsRow(val, n, fieldPin, pair) {
      var row = h("div", { class: "w-cells gr-bits" });
      for (var b = n - 1; b >= 0; b--) {
        var on = (val >>> b) & 1;
        var c = h("span", { class: "w-cell" + (on ? " on" : "") + (pair ? (Math.floor(b / 2) === fieldPin ? " fld" : "") : (b % 16 === fieldPin ? " fld" : "")), title: "біт " + b }, String(on), h("small", null, String(b)));
        if (pair) {
          if (b % 2 === 1) { var g = h("span", { class: "gr-pair", title: "пін " + (b >> 1) }); row.appendChild(g); }
          row.lastChild.appendChild(c);
        } else row.appendChild(c);
      }
      return h("div", { class: "gr-scroll" }, row);
    }
    function reg(name, addr, valText, rowEl, note) {
      return h("div", { class: "gr-reg" }, h("span", { class: "val" }, valText), h("div", { class: "nm" }, name),
        h("div", { class: "ad" }, addr), rowEl, note ? h("div", { class: "w-hint" }, note) : null);
    }

    function render() {
      st.set({ aen: aen, moder: moder, odr: odr, ext: ext, pin: pin });
      rccBtn.textContent = aen ? "RCC: GPIOAEN = 1 (вимкнути)" : "RCC: увімкнути GPIOAEN";
      rccBtn.className = aen ? "btn good" : "btn";
      pinBtns.forEach(function (b, n) {
        var f = fieldOf(moder, n);
        b.className = "gr-pin m" + f + ((idr() >>> n) & 1 && aen ? " hi" : "");
        b.setAttribute("aria-pressed", n === pin ? "true" : "false");
        b.setAttribute("aria-label", "PA" + n + ", режим " + MODES[f].name);
        b.textContent = "";
        b.appendChild(document.createTextNode("PA" + n));
        b.appendChild(h("small", null, MODES[f].bits + " " + MODES[f].short));
      });
      var f = fieldOf(moder, pin);
      pinInfo.textContent = "PA" + pin + ": поле MODER" + pin + " = біти " + (pin * 2 + 1) + ":" + (pin * 2) + " (зсув " + pin + " * 2 = " + (pin * 2) +
        "), зараз " + MODES[f].bits + " — " + MODES[f].name + " (у HAL: " + MODES[f].hal + "). " + (PIN_NOTE[pin] || "");
      modeBtns.forEach(function (b) { b.setAttribute("aria-pressed", +b.getAttribute("data-mode") === f ? "true" : "false"); });
      extBtn.textContent = "Рівень ззовні на PA" + pin + ": " + ((ext >>> pin) & 1 ? "3.3 В" : "0 В");
      extBtn.disabled = f === 1;

      var ledOn = aen && fieldOf(moder, 5) === 1 && ((odr >>> 5) & 1);
      led.textContent = "";
      led.appendChild(h("span", { class: "gr-led" + (ledOn ? " on" : ""), role: "img", "aria-label": ledOn ? "LD2 світиться" : "LD2 не світиться" }));
      led.appendChild(document.createTextNode(ledOn ? "LD2 (PA5) світиться" : "LD2 (PA5) не світиться" +
        (!aen ? " — порт A без тактування" : fieldOf(moder, 5) !== 1 ? " — PA5 не вихід" : " — ODR5 = 0")));

      boxEl.textContent = "";
      if (msg === "noclk") boxEl.appendChild(h("div", { class: "gr-box warn" },
        "Тактування порту A вимкнене (RCC->AHB1ENR біт 0 = 0): запис у регістри GPIOA ігнорується. Натисни «увімкнути GPIOAEN»."));
      else if (msg && msg.bad) boxEl.appendChild(h("div", { class: "gr-box warn" }, h("b", null, "Увага: "), msg.bad));
      else if (msg && msg.warn) boxEl.appendChild(h("div", { class: "gr-box warn" }, msg.warn));

      code.textContent = "";
      (codeLines.length ? codeLines : ["/* натисни кнопку — тут з'явиться відповідний рядок */"]).forEach(function (l) {
        code.appendChild(h("span", { class: "ln" + (codeLines.length ? " cur" : "") }, l));
      });
      term.style.display = out ? "" : "none";
      term.textContent = out;

      regsEl.textContent = "";
      var en = aen ? 1 : 0;
      regsEl.appendChild(reg("RCC->AHB1ENR (молодший байт)", "0x40023800 + 0x30 = 0x40023830", "біт0=" + en,
        bitsRow(en, 8, 0, false), "Біт 0 — GPIOAEN, біт 2 — GPIOCEN (RCC_AHB1ENR_GPIOAEN = 1UL << 0)."));
      regsEl.appendChild(reg("GPIOA->MODER", "0x40020000 + 0x00", hex32(moder), bitsRow(moder, 32, pin, true),
        "2 біти на пін: 00 вхід, 01 вихід, 10 AF, 11 аналоговий. Рамка — поле PA" + pin + "."));
      regsEl.appendChild(reg("GPIOA->ODR", "0x40020000 + 0x14 = 0x40020014", hex16(odr), bitsRow(odr, 16, pin, false), "Що програма виводить на піни-виходи."));
      regsEl.appendChild(reg("GPIOA->BSRR (лише запис)", "0x40020000 + 0x18 = 0x40020018", bsrr === null ? "—" : hex32(bsrr),
        bitsRow(bsrr || 0, 32, pin, false), "Біти 15..0 — SET піна, біти 31..16 — RESET піна. Читається як 0."));
      regsEl.appendChild(reg("GPIOA->IDR", "0x40020000 + 0x10 = 0x40020010", aen ? hex16(idr()) : "—", bitsRow(aen ? idr() : 0, 16, pin, false),
        "Рівні на пінах: вихід — те, що в ODR; вхід — рівень ззовні; аналоговий — 0."));
    }
    render();
  });
})();
