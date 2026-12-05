/* Віджет уроку 1: масштаб ноутбука і STM32F446RE + «чи влізе в RAM». */
(function () {
  "use strict";
  var h = EDC.h;

  var KB = 1024, MB = 1024 * KB, GB = 1024 * MB;
  // Значення як у прикладі уроку 1 (example.c): ПК 3000 МГц, 16 ГБ RAM, 512 ГБ диск; STM32F446RE 180 МГц, 128 КБ RAM, 512 КБ флешу
  var ROWS = [
    { name: "Частота", pc: 3000, mcu: 180, unit: "МГц", fmt: function (v) { return v + " МГц"; } },
    { name: "RAM", pc: 16 * GB, mcu: 128 * KB, fmt: bytes },
    { name: "Постійна пам'ять", pc: 512 * GB, mcu: 512 * KB, fmt: bytes, pcNote: "SSD", mcuNote: "флеш" }
  ];

  var DATA = [
    { id: "tel", label: "рядок телеметрії, 40 Б", size: 40, c: "char line[40];  // sizeof(line) == 40" },
    { id: "rec", label: "запис телеметрії, 32 Б (з уроку)", size: 32, c: "uint8_t record[32];  // 32 байти" },
    { id: "flt", label: "масив 1000 float", size: 4000, c: "float samples[1000];  // sizeof == 1000 * 4 = 4000" },
    { id: "u16", label: "масив 1000 uint16_t (АЦП)", size: 2000, c: "uint16_t adc[1000];  // sizeof == 2000" },
    { id: "photo", label: "фото з телефона, 3 МБ", size: 3 * MB, c: "uint8_t photo[3 * 1024 * 1024];  // 3 145 728 байтів" }
  ];

  function bytes(v) {
    if (v >= GB) return trim(v / GB) + " ГБ";
    if (v >= MB) return trim(v / MB) + " МБ";
    if (v >= KB) return trim(v / KB) + " КБ";
    return v + " Б";
  }
  function trim(x) { return (Math.round(x * 100) / 100).toString().replace(".", ","); }
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function pct(p) {
    if (p >= 100) return num(Math.round(p)) + " %";
    if (p >= 1) return p.toFixed(1).replace(".", ",") + " %";
    if (p >= 0.01) return p.toFixed(2).replace(".", ",") + " %";
    return p.toFixed(5).replace(".", ",") + " %";
  }

  EDC.register("pc-vs-mcu", "ноутбук проти STM32F446RE: масштаб пам'яті", function (body) {
    body.classList.add("wid-pc-vs-mcu");
    body.appendChild(h("style", null,
      ".wid-pc-vs-mcu .pm-row{margin:10px 0}" +
      ".wid-pc-vs-mcu .pm-name{font-weight:600;font-size:14px}" +
      ".wid-pc-vs-mcu .pm-bar{display:flex;align-items:center;gap:8px;font-size:13px;margin:3px 0}" +
      ".wid-pc-vs-mcu .pm-bar b{display:inline-block;height:14px;border-radius:4px;min-width:3px}" +
      ".wid-pc-vs-mcu .pm-bar .pc{background:var(--muted)}" +
      ".wid-pc-vs-mcu .pm-bar .mcu{background:var(--accent)}" +
      ".wid-pc-vs-mcu .pm-who{width:56px;flex:none;color:var(--muted)}" +
      ".wid-pc-vs-mcu .pm-sq{display:flex;align-items:flex-end;gap:14px;flex-wrap:wrap;margin:8px 0}" +
      ".wid-pc-vs-mcu .pm-big{position:relative;width:min(100%,362px);aspect-ratio:1;border:2px solid var(--muted);background:var(--surface-2);border-radius:4px}" +
      ".wid-pc-vs-mcu .pm-dot{position:absolute;left:3px;bottom:3px;width:1px;height:1px;background:var(--accent);outline:3px solid var(--accent-soft)}" +
      ".wid-pc-vs-mcu .pm-meter{height:18px;background:var(--surface-2);border:1px solid var(--line);border-radius:6px;overflow:hidden;margin:6px 0}" +
      ".wid-pc-vs-mcu .pm-meter i{display:block;height:100%;background:var(--accent)}" +
      ".wid-pc-vs-mcu .pm-meter.over i{background:var(--bad)}" +
      ".wid-pc-vs-mcu .pm-data{display:flex;flex-wrap:wrap;gap:6px}" +
      ".wid-pc-vs-mcu .pm-data .btn[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent-text)}" +
      ".wid-pc-vs-mcu .pm-res{padding:10px 12px;border-radius:10px;background:var(--surface-2);margin-top:8px}"));

    body.appendChild(h("p", { class: "w-hint" },
      "Смуги — у логарифмічній шкалі (довжина ~ кількість цифр у числі), інакше смуга STM32 була б невидимою. Нижче обери дані й перевір, чи влізуть вони в 128 КБ RAM мікроконтролера."));

    // ---- Смуги (log10) ----
    ROWS.forEach(function (r) {
      var box = h("div", { class: "pm-row" });
      var ratio = r.pc / r.mcu;
      var rs = ratio < 100 ? "~" + trim(Math.round(ratio * 10) / 10) : num(Math.round(ratio));
      box.appendChild(h("div", { class: "pm-name" }, r.name + " — у ноутбука більше в " + rs + " раз(ів)"));
      var maxLog = Math.log(r.pc) / Math.LN10;
      [["Ноутбук", r.pc, "pc", r.pcNote], ["STM32", r.mcu, "mcu", r.mcuNote]].forEach(function (x) {
        var w = Math.max(1, Math.log(x[1]) / Math.LN10 / maxLog * 100);
        box.appendChild(h("div", { class: "pm-bar" },
          h("span", { class: "pm-who" }, x[0]),
          h("span", { style: "flex:1;min-width:0" }, h("b", { class: x[2], style: "width:" + w.toFixed(1) + "%" })),
          h("span", { style: "flex:none;font-family:var(--mono)" }, r.fmt(x[1]) + (x[3] ? " " + x[3] : ""))));
      });
      body.appendChild(box);
    });

    // ---- Квадрати в справжньому масштабі (за площею) ----
    body.appendChild(h("div", { class: "pm-name", style: "margin-top:14px" }, "А тепер без логарифмів: площа квадрата = обсяг RAM"));
    var big = h("div", { class: "pm-big", role: "img",
      "aria-label": "Великий квадрат — 16 ГБ RAM ноутбука, у кутку крапка в 1 піксель — 128 КБ RAM STM32" },
      h("span", { class: "pm-dot" }),
      h("span", { style: "position:absolute;left:12px;bottom:8px;font-size:13px;color:var(--accent-text);font-weight:600" }, "↙ тут STM32 (1 піксель)"),
      h("span", { style: "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:15px;color:var(--muted)" }, "16 ГБ"));
    body.appendChild(h("div", { class: "pm-sq" }, big,
      h("p", { class: "w-hint", style: "flex:1;min-width:200px;margin:0" },
        "Сірий квадрат — 16 ГБ RAM ноутбука. Зелена крапка в лівому нижньому куті (1 піксель, обведена для видимості) — " +
        "128 КБ RAM STM32. У 16 ГБ поміщається 131 072 таких «STM32». Сторона квадрата більша лише в √131072 ≈ 362 рази, а площа — у 131 072.")));

    // ---- Інтерактив: чи влізе ----
    body.appendChild(h("div", { class: "pm-name", style: "margin-top:14px" }, "Чи влізе в RAM STM32 (128 КБ = 131 072 байти)?"));
    var st = EDC.store("pc-vs-mcu", { d: "flt", n: 1 });
    var s = st.get();
    var cur = DATA.filter(function (d) { return d.id === s.d; })[0] || DATA[2];
    var count = Math.max(1, Math.min(100000, s.n | 0 || 1));

    var dataBox = h("div", { class: "pm-data", role: "group", "aria-label": "Що зберігаємо" });
    var dBtns = DATA.map(function (d) {
      var b = h("button", { type: "button", class: "btn", "data-id": d.id, onclick: function () { cur = d; render(); } }, d.label);
      dataBox.appendChild(b);
      return b;
    });
    body.appendChild(dataBox);

    var inp = h("input", { type: "number", min: "1", max: "100000", step: "1", id: "pm-count", style: "width:110px" });
    inp.value = String(count);
    inp.addEventListener("input", function () {
      var v = parseInt(inp.value, 10);
      if (v >= 1 && v <= 100000) { count = v; render(); }
    });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "pm-count" }, "Скільки штук:"), inp,
      h("span", { class: "w-hint" }, "(1 — 100 000)")));

    var res = h("div", { class: "pm-res", "aria-live": "polite" });
    body.appendChild(res);

    function render() {
      st.set({ d: cur.id, n: count });
      dBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-id") === cur.id ? "true" : "false"); });
      var total = cur.size * count;
      var ram = 128 * KB;
      var p = total / ram * 100;
      var fits = total <= ram;
      var pPc = total / (16 * GB) * 100;
      res.textContent = "";
      res.appendChild(h("div", { style: "font-family:var(--mono);font-size:14px;overflow-x:auto;white-space:nowrap" }, cur.c + (count > 1 ? "   × " + num(count) : "")));
      res.appendChild(h("div", null, "Разом: " + num(total) + " байтів (" + bytes(total) + ")"));
      var meter = h("div", { class: "pm-meter" + (fits ? "" : " over"), role: "progressbar",
        "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.min(100, Math.round(p))) },
        h("i", { style: "width:" + Math.min(100, Math.max(p, 0.5)).toFixed(2) + "%" }));
      res.appendChild(meter);
      res.appendChild(h("div", { class: fits ? "w-ok" : "w-bad" },
        fits ? "Влізе: займе " + pct(p) + " RAM STM32" + (p > 50 ? " — але це вже більше половини, а ще потрібні стек і інші змінні!" : ".")
          : "Не влізе: потрібно " + pct(p) + " RAM STM32 — у " + trim(total / ram) + " раз(и) більше, ніж є."));
      res.appendChild(h("div", { class: "w-hint" }, "У ноутбуці з 16 ГБ це " + pct(pPc) + " RAM. " +
        "На практиці програмі на STM32 доступно менше 128 КБ: частину займають стек, буфери і бібліотеки."));
    }
    render();
  });
})();
