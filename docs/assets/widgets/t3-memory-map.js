/* Віджет теми 3, урок 11: карта пам'яті STM32F446RE — секції, arm-none-eabi-size, PlatformIO, стек проти купи. */
(function () {
  "use strict";
  var h = EDC.h;
  var FLASH = 524288, RAM = 131072, RAM0 = 0x20000000;
  // Перевірочна збірка уроку 11: text 13288, data 116, bss 3000 (з них резерв ._user_heap_stack 0x200 + 0x400 = 1536)
  var BASE_TEXT = 13288, BASE_DATA = 116, BASE_BSS = 1464, RESERVE = 1536, STACK_RESERVE = 2048, TABLE = 4096;

  function hex8(v) { return "0x" + ("00000000" + (v >>> 0).toString(16).toUpperCase()).slice(-8); }
  function kb(b) { return String(+(b / 1024).toFixed(1)).replace(".", ",") + " КБ"; }
  function pad(s, n) { s = String(s); while (s.length < n) s = " " + s; return s; }
  function pio(name, used, total) {
    var pct = used * 100 / total, fill = Math.max(0, Math.min(10, Math.floor(pct / 10))), bar = "";
    for (var i = 0; i < 10; i++) bar += i < fill ? "=" : " ";
    return name + "[" + bar + "] " + pad(pct.toFixed(1), 5) + "% (used " + used + " bytes from " + total + " bytes)";
  }

  EDC.register("t3-memory-map", "карта пам'яті: Flash, RAM, секції, стек і купа", function (body) {
    var P = ".wid-t3-memory-map";
    body.classList.add("wid-t3-memory-map");
    body.appendChild(h("style", null,
      P + " input[type=range]{width:100%}" +
      P + " .mm-bar{display:flex;height:34px;border:1px solid var(--line);border-radius:8px;overflow:hidden;margin:4px 0 2px;background:var(--bg)}" +
      P + " .mm-bar span{display:flex;align-items:center;justify-content:center;font:11px var(--mono);overflow:hidden;white-space:nowrap;min-width:3px;color:var(--text)}" +
      P + " .s-text{background:var(--accent-soft)} .wid-t3-memory-map .s-ro{background:var(--good-soft)} .wid-t3-memory-map .s-dcopy{background:var(--warn-soft)}" +
      P + " .s-data{background:var(--warn-soft)} .wid-t3-memory-map .s-bss{background:var(--accent-soft)} .wid-t3-memory-map .s-heap{background:var(--good-soft)}" +
      P + " .s-stack{background:var(--bad-soft)} .wid-t3-memory-map .s-free{background:var(--bg)} .wid-t3-memory-map .s-crash{background:var(--bad);color:var(--surface)!important}" +
      P + " .mm-ax{display:flex;justify-content:space-between;font:11px var(--mono);color:var(--muted)}" +
      P + " .mm-term{min-height:0;padding:8px 12px;white-space:pre;overflow-x:auto}" +
      P + " .mm-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .mm-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)} .wid-t3-memory-map .mm-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      P + " .mm-box.ok{background:var(--good-soft)}" +
      P + " h4.mm-h{margin:14px 0 4px;font-size:15px}"));

    var st = EDC.store("t3-memory-map", { buf: 0, ro: 0, tbl: "none", stack: 1, heap: 0, safe: true });
    var S = st.get();

    body.appendChild(h("p", { class: "w-hint" },
      "Почни з перевірочної збірки уроку 11 і «додавай» масиви. Дивись, у яку секцію вони потрапляють, що покаже arm-none-eabi-size і " +
      "коли лінкер відмовиться збирати. Нижче — що буває під час роботи, коли стек і купа ростуть назустріч."));

    function slider(id, max, step, val) { return h("input", { type: "range", id: id, min: 0, max: max, step: step, value: val }); }
    var bufLab = h("label", { for: "mm-buf" }), bufIn = slider("mm-buf", 132, 1, S.buf);
    var roLab = h("label", { for: "mm-ro" }), roIn = slider("mm-ro", 520, 4, S.ro);
    var cst = h("select", { id: "mm-cst" });
    [["none", "немає"], ["const", "static const uint16_t g_table[2048] = {...};"], ["ram", "static uint16_t g_table[2048] = {...};   (без const)"]].forEach(function (o) {
      var e = h("option", { value: o[0] }, o[1]); if (o[0] === S.tbl) e.selected = true; cst.appendChild(e);
    });
    body.appendChild(h("div", null, bufLab, bufIn));
    body.appendChild(h("div", null, roLab, roIn));
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "mm-cst" }, "Таблиця 4 КБ:"), cst));

    var flashBar = h("div", { class: "mm-bar", role: "img" }), ramBar = h("div", { class: "mm-bar", role: "img" });
    body.appendChild(h("h4", { class: "mm-h" }, "Flash 512 КБ @ 0x08000000"));
    body.appendChild(flashBar); body.appendChild(h("div", { class: "mm-ax" }, h("span", null, "0x08000000"), h("span", null, "0x08080000")));
    var flashLeg = h("div", { class: "w-hint" }); body.appendChild(flashLeg);
    body.appendChild(h("h4", { class: "mm-h" }, "RAM 128 КБ @ 0x20000000 (після збірки)"));
    body.appendChild(ramBar); body.appendChild(h("div", { class: "mm-ax" }, h("span", null, "0x20000000"), h("span", null, "_estack = 0x20020000")));
    var ramLeg = h("div", { class: "w-hint" }); body.appendChild(ramLeg);
    var buildBox = h("div"), term = h("div", { class: "w-term mm-term", "aria-live": "polite" });
    body.appendChild(buildBox); body.appendChild(term);

    body.appendChild(h("h4", { class: "mm-h" }, "Під час роботи: стек ↓ і купа ↑"));
    var stLab = h("label", { for: "mm-st" }), stIn = slider("mm-st", 128, 1, S.stack);
    var hpLab = h("label", { for: "mm-hp" }), hpIn = slider("mm-hp", 128, 1, S.heap);
    var safe = h("input", { type: "checkbox", id: "mm-safe" }); safe.checked = S.safe;
    body.appendChild(h("div", null, stLab, stIn));
    body.appendChild(h("div", null, hpLab, hpIn));
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "mm-safe", style: "display:inline-flex;gap:6px;align-items:center" }, safe, "власний _sbrk з уроку (лишає стеку 2 КБ)")));
    var runBar = h("div", { class: "mm-bar", role: "img" });
    body.appendChild(runBar); body.appendChild(h("div", { class: "mm-ax" }, h("span", null, ".data .bss | купа →"), h("span", null, "← стек")));
    var runBox = h("div", { "aria-live": "polite" });
    body.appendChild(runBox);

    [bufIn, roIn, stIn, hpIn].forEach(function (e) { e.addEventListener("input", render); });
    [cst, safe].forEach(function (e) { e.addEventListener("change", render); });

    function seg(cls, bytes, total, label, title) {
      var pct = Math.max(0, bytes) * 100 / total;
      return h("span", { class: cls, style: "flex:0 0 " + pct.toFixed(3) + "%", title: title || label }, pct > 7 ? label : "");
    }

    function render() {
      var buf = +bufIn.value * 1024, ro = +roIn.value * 1024, tbl = cst.value, isConst = tbl === "const";
      var stack = +stIn.value * 1024, heap = +hpIn.value * 1024;
      st.set({ buf: +bufIn.value, ro: +roIn.value, tbl: tbl, stack: +stIn.value, heap: +hpIn.value, safe: safe.checked });
      bufLab.textContent = "Додатковий буфер static uint8_t g_buf[" + buf + "];   → .bss (RAM), " + kb(buf);
      roLab.textContent = "Додаткові константи static const uint8_t g_font[" + ro + "] = {...};   → .rodata (Flash), " + kb(ro);
      var text = BASE_TEXT + ro + (isConst ? TABLE : 0);
      var data = BASE_DATA + (tbl === "ram" ? TABLE : 0);
      var bssOwn = BASE_BSS + buf, bss = bssOwn + RESERVE;
      var flashUsed = text + data, ramUsed = data + bss;
      var flashOver = flashUsed - FLASH, ramOver = ramUsed - RAM;

      flashBar.textContent = "";
      flashBar.appendChild(seg("s-text", BASE_TEXT, FLASH, ".text", ".isr_vector + .text (код): " + BASE_TEXT + " Б"));
      flashBar.appendChild(seg("s-ro", ro + (isConst ? TABLE : 0), FLASH, ".rodata", ".rodata (const): " + (ro + (isConst ? TABLE : 0)) + " Б"));
      flashBar.appendChild(seg("s-dcopy", data, FLASH, "копія .data", "початкові значення .data: " + data + " Б"));
      flashBar.appendChild(seg("s-free", Math.max(0, FLASH - flashUsed), FLASH, "вільно"));
      flashBar.setAttribute("aria-label", "Flash зайнято " + flashUsed + " байтів з " + FLASH);
      ramBar.textContent = "";
      ramBar.appendChild(seg("s-data", data, RAM, ".data", ".data: " + data + " Б"));
      ramBar.appendChild(seg("s-bss", bssOwn, RAM, ".bss", ".bss: " + bssOwn + " Б"));
      ramBar.appendChild(seg("s-heap", RESERVE, RAM, "резерв", "._user_heap_stack (мінімум купи 0x200 + стека 0x400)"));
      ramBar.appendChild(seg("s-free", Math.max(0, RAM - ramUsed), RAM, "вільно"));
      ramBar.setAttribute("aria-label", "RAM статично " + ramUsed + " байтів з " + RAM);
      flashLeg.textContent = ".isr_vector + .text " + BASE_TEXT + " Б · .rodata " + (ro + (isConst ? TABLE : 0)) + " Б · копія .data " + data + " Б · разом " + flashUsed + " Б (" + (flashUsed * 100 / FLASH).toFixed(1) + " %)";
      ramLeg.textContent = ".data " + data + " Б · .bss " + bssOwn + " Б · резерв купи/стека " + RESERVE + " Б · разом " + ramUsed + " Б (" + (ramUsed * 100 / RAM).toFixed(1) + " %)";

      buildBox.textContent = "";
      if (tbl === "ram") buildBox.appendChild(h("div", { class: "mm-box warn" },
        "Без const таблиця на 4 КБ лягає в .data — займає місце ДВІЧІ: у RAM і у Flash (початкові значення копіює Reset_Handler). Обери варіант з const."));
      else if (isConst) buildBox.appendChild(h("div", { class: "mm-box ok" }, "const-таблиця в .rodata — лише Flash, RAM вільна. Її адреса починається з 0x08…"));
      var lines = ["$ pio run"];
      if (ramOver > 0 || flashOver > 0) {
        if (ramOver > 0) lines.push("ld: firmware.elf section `._user_heap_stack' will not fit in region `RAM'", "ld: region `RAM' overflowed by " + ramOver + " bytes");
        if (flashOver > 0) lines.push("ld: region `FLASH' overflowed by " + flashOver + " bytes");
        lines.push("collect2: error: ld returned 1 exit status");
        buildBox.appendChild(h("div", { class: "mm-box bad" }, h("b", null, "Лінкер відмовився: "),
          ramOver > 0 ? ".data + .bss + резерв купи/стека не влазять у 128 КБ RAM. Зменш буфер або зроби дані const." : "код і константи не влазять у 512 КБ Flash."));
      } else {
        lines.push(pio("RAM:   ", ramUsed, RAM), pio("Flash: ", flashUsed, FLASH), "", "$ arm-none-eabi-size .pio/build/nucleo_f446re/firmware.elf",
          "   text    data     bss     dec     hex filename",
          pad(text, 7) + pad(data, 8) + pad(bss, 8) + pad(text + data + bss, 8) + pad((text + data + bss).toString(16), 8) + " firmware.elf");
      }
      term.textContent = lines.join("\n");

      // під час роботи
      var end = RAM0 + data + bssOwn;               // символ end: купа починається одразу після .bss
      var free = RAM - data - bssOwn;
      stLab.textContent = "Глибина стека (локальні масиви, рекурсія): " + kb(stack);
      hpLab.textContent = "malloc() разом: " + kb(heap);
      runBar.textContent = "";
      runBox.textContent = "";
      if (ramOver > 0) { runBox.appendChild(h("div", { class: "w-hint" }, "Прошивка не зібралась — запускати нічого.")); return; }
      var heapGot = heap, nullRet = false;
      if (safe.checked && heap > free - STACK_RESERVE) { heapGot = Math.max(0, free - STACK_RESERVE); nullRet = true; }
      var clash = heapGot + stack > free;
      if (clash) {
        var a = data + bssOwn, s0 = RAM - stack;
        if (s0 < a) {
          runBar.appendChild(seg("s-data", s0, RAM, ".data+.bss"));
          runBar.appendChild(seg("s-crash", a - s0 + heapGot, RAM, "ЗІТКНЕННЯ"));
          runBar.appendChild(seg("s-stack", RAM - a - heapGot, RAM, "стек"));
        } else {
          runBar.appendChild(seg("s-data", a, RAM, ".data+.bss"));
          runBar.appendChild(seg("s-heap", s0 - a, RAM, "купа"));
          runBar.appendChild(seg("s-crash", a + heapGot - s0, RAM, "ЗІТКНЕННЯ"));
          runBar.appendChild(seg("s-stack", RAM - a - heapGot, RAM, "стек"));
        }
      } else {
        runBar.appendChild(seg("s-data", data + bssOwn, RAM, ".data+.bss"));
        runBar.appendChild(seg("s-heap", heapGot, RAM, "купа"));
        runBar.appendChild(seg("s-free", free - heapGot - stack, RAM, "вільно"));
        runBar.appendChild(seg("s-stack", stack, RAM, "стек"));
      }
      runBar.setAttribute("aria-label", clash ? "Стек наїхав на купу або дані" : "Стек і купа не перетинаються");
      runBox.appendChild(h("div", { class: "w-hint" }, "end = " + hex8(end) + " (кінець .bss), купа до " + hex8(end + heapGot) + ", стек опустився до " + hex8(RAM0 + RAM - stack) +
        ". Вільно між ними: " + kb(Math.max(0, free - heapGot - stack)) + "."));
      if (nullRet) runBox.appendChild(h("div", { class: "mm-box warn" }, "_sbrk з уроку відмовив: купа дійшла до _estack − 2 КБ → errno = ENOMEM, malloc() повернув NULL. " +
        "Програма мусить це перевірити — краще, ніж тихо зіпсувати стек. А ще краще — без malloc після старту."));
      if (clash) runBox.appendChild(h("div", { class: "mm-box bad" }, h("b", null, "Переповнення стека: "),
        (heapGot > 0 ? "стек наїхав на купу" : "стек наїхав на .bss/.data") + " — дивні значення змінних, HardFault (LD2 швидко блимає), перезавантаження. " +
        "Компілятор не попередить: у звіті PlatformIO стек і купа не враховуються. Великі буфери — static, без рекурсії."));
      else if (!safe.checked && heap > 0) runBox.appendChild(h("div", { class: "mm-box warn" }, "_sbrk з nosys-newlib не перевіряє межу: якщо купа дійде до стека, malloc усе одно «вдасться»."));
    }
    render();
  });
})();
