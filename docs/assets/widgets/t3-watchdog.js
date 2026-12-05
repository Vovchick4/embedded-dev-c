/* Віджет теми 3, урок 13: IWDG — тайм-аут = (Reload + 1) × Prescaler / LSI, «зависання» → скидання і причина скидання. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var PRESC = [4, 8, 16, 32, 64, 128, 256];
  var LSI = [{ v: 32000, t: "32 кГц (номінал)" }, { v: 17000, t: "17 кГц (мінімум за даташитом)" }, { v: 47000, t: "47 кГц (максимум)" }];
  var PASSES = [10, 100, 500, 2000, 5000];
  function svg(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function sec(s) { return s >= 1 ? String(+s.toFixed(3)).replace(".", ",") + " с" : String(+(s * 1000).toFixed(3)).replace(".", ",") + " мс"; }
  function stamp(t) { var ms = Math.round(t * 1000); return "[" + ("      " + Math.floor(ms / 1000)).slice(-6) + "." + ("00" + ms % 1000).slice(-3) + "]"; }

  EDC.register("t3-watchdog", "сторожовий таймер IWDG", function (body) {
    var P = ".wid-t3-watchdog";
    body.classList.add("wid-t3-watchdog");
    body.appendChild(h("style", null,
      P + " select{font:14px var(--mono);padding:5px 7px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text);max-width:100%}" +
      P + " input[type=range]{width:100%}" +
      P + " .wd-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:8px 0}" +
      P + " .wd-res div{background:var(--surface-2);border-radius:8px;padding:6px 10px} .wid-t3-watchdog .wd-res small{display:block;color:var(--muted);font-size:12px;line-height:1.3}" +
      P + " .wd-res b{font:600 17px var(--mono)}" +
      P + " .wd-plot{background:var(--term-bg);border-radius:10px;padding:4px;overflow-x:auto;margin:8px 0}" +
      P + " .wd-plot svg{display:block;width:100%;min-width:520px;height:auto}" +
      P + " .wd-c{fill:none;stroke:var(--good);stroke-width:2} .wid-t3-watchdog .wd-t{fill:var(--term-text);font:11px var(--mono)}" +
      P + " .wd-hang{fill:var(--warn);opacity:.25} .wid-t3-watchdog .wd-rst{stroke:var(--bad);stroke-width:3} .wid-t3-watchdog .wd-boot{fill:var(--bad);opacity:.25}" +
      P + " .wd-ax{stroke:var(--term-text);opacity:.3}" +
      P + " .wd-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .wd-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)} .wid-t3-watchdog .wd-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      P + " .wd-box.ok{background:var(--good-soft)}" +
      P + " .wd-term{min-height:0;padding:8px 12px;white-space:pre;overflow-x:auto}"));

    var st = EDC.store("t3-watchdog", { pr: 64, rl: 2000, lsi: 32000, pass: 100, hang: true, isr: false });
    var S = st.get();

    body.appendChild(h("p", { class: "w-hint" },
      "Налаштуй прескалер і Reload — побачиш тайм-аут. На графіку — лічильник IWDG: головний цикл після кожного проходу «підгодовує» його (HAL_IWDG_Refresh). " +
      "Коли цикл зависає, лічильник доходить до 0 — і мікроконтролер перезапускається."));
    function sel(id, label, items, val) {
      var s = h("select", { id: id });
      items.forEach(function (it) { var o = h("option", { value: it.v }, it.t); if (it.v === val) o.selected = true; s.appendChild(o); });
      s.addEventListener("change", render);
      return [h("label", { for: id, style: "display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap" }, label, s), s];
    }
    var prS = sel("wd-pr", "Prescaler:", PRESC.map(function (p) { return { v: p, t: "IWDG_PRESCALER_" + p }; }), S.pr);
    var lsiS = sel("wd-lsi", "LSI:", LSI, S.lsi);
    var passS = sel("wd-pass", "Прохід циклу:", PASSES.map(function (p) { return { v: p, t: sec(p / 1000) }; }), S.pass);
    body.appendChild(h("div", { class: "w-row" }, prS[0], lsiS[0]));
    var rlLab = h("label", { for: "wd-rl", style: "font-weight:600" }), rlIn = h("input", { type: "range", id: "wd-rl", min: 0, max: 4095, value: S.rl });
    rlIn.addEventListener("input", render);
    body.appendChild(h("div", null, rlLab, rlIn));
    var hang = h("input", { type: "checkbox", id: "wd-hang" }); hang.checked = S.hang;
    var isr = h("input", { type: "checkbox", id: "wd-isr" }); isr.checked = S.isr;
    [hang, isr].forEach(function (c) { c.addEventListener("change", render); });
    body.appendChild(h("div", { class: "w-row" }, passS[0],
      h("label", { for: "wd-hang", style: "display:inline-flex;gap:6px;align-items:center" }, hang, "команда «h»: зависання"),
      h("label", { for: "wd-isr", style: "display:inline-flex;gap:6px;align-items:center" }, isr, "Refresh у перериванні таймера (помилка)")));
    body.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn", onclick: function () {
      prS[1].value = "64"; rlIn.value = 2000; lsiS[1].value = "32000"; passS[1].value = "100"; hang.checked = true; isr.checked = false; render();
    } }, "Як в уроці (64, 2000)")));

    var res = h("div", { class: "wd-res", "aria-live": "polite" });
    var plot = h("div", { class: "wd-plot", role: "img" });
    var boxes = h("div");
    var term = h("div", { class: "w-term wd-term" });
    var code = h("div", { class: "w-code" });
    body.appendChild(res); body.appendChild(plot); body.appendChild(boxes);
    body.appendChild(h("div", { style: "font-weight:600" }, "Лог (Serial Monitor)"));
    body.appendChild(term); body.appendChild(code);

    function cell(label, val, note) { return h("div", null, h("small", null, label), h("b", null, val), note ? h("small", null, note) : null); }

    function render() {
      var pr = +prS[1].value, rl = +rlIn.value, lsi = +lsiS[1].value, pass = +passS[1].value / 1000;
      st.set({ pr: pr, rl: rl, lsi: lsi, pass: +passS[1].value, hang: hang.checked, isr: isr.checked });
      rlLab.textContent = "Reload = " + rl + " (0…4095)";
      var tout = (rl + 1) * pr / lsi, tNom = (rl + 1) * pr / 32000;
      res.textContent = "";
      res.appendChild(cell("частота лічильника = LSI / Prescaler", String(+(lsi / pr).toFixed(2)).replace(".", ",") + " Гц"));
      res.appendChild(cell("тайм-аут = (Reload+1) × Prescaler / LSI", sec(tout), "(" + (rl + 1) + " × " + pr + ") / " + lsi));
      res.appendChild(cell("при LSI 17…47 кГц", sec((rl + 1) * pr / 47000) + " … " + sec((rl + 1) * pr / 17000), "закладай запас!"));

      // симуляція
      var D = Math.min(200, Math.max(1, 4 * tNom, 6 * pass)), hangAt = hang.checked ? 0.3 * D : Infinity, BOOT = 0.3;
      var pts = [], resets = [], t = 0, last = 0, guard = 0, hungDone = false, log = [];
      var refreshEvery = isr.checked ? 0.1 : pass;
      log.push(stamp(BOOT) + " INFO: Старт. Причина скидання: кнопка RESET (пін NRST) або перепрошивка");
      pts.push([0, null]); pts.push([t, rl]);
      while (t < D && guard++ < 5000) {
        var hungNow = !hungDone && hangAt < Infinity && !isr.checked;
        var next = last + refreshEvery;
        if (hungNow && next > hangAt) next = Infinity;            // після зависання головний цикл не дійде до Refresh
        var expire = last + tout;
        if (next <= expire && next <= D) {
          pts.push([next, rl * (1 - (next - last) / tout)]); pts.push([next, rl]);
          last = next; t = next;
        } else if (expire <= D) {
          pts.push([expire, 0]); resets.push(expire);
          if (hungNow && expire >= hangAt) {
            log.push(stamp(hangAt - (resets.length > 1 ? resets[resets.length - 2] : 0)) + " WARN: Імітуємо зависання: нескінченний цикл без HAL_IWDG_Refresh()");
            hungDone = true;
          }
          log.push(stamp(BOOT) + " ERROR: Старт. Причина скидання: IWDG (незалежний watchdog — зависання!)");
          pts.push([expire, null]); t = expire + BOOT; last = t; pts.push([t, rl]);
          if (resets.length > 40) break;
        } else {
          pts.push([D, rl * (1 - (D - last) / tout)]); t = D;
        }
      }
      plot.textContent = "";
      var W = 680, H = 170, x0 = 46, sx = (W - x0 - 10) / D, y0 = 20, y1 = 135;
      function X(v) { return (x0 + v * sx).toFixed(1); }
      function Y(v) { return (y1 - (v / Math.max(1, rl)) * (y1 - y0)).toFixed(1); }
      var s = svg("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
      s.appendChild(svg("line", { x1: x0, y1: y1, x2: W - 10, y2: y1, class: "wd-ax" }));
      s.appendChild(svg("text", { x: 2, y: y0 + 4, class: "wd-t" }, String(rl)));
      s.appendChild(svg("text", { x: 2, y: y1 + 4, class: "wd-t" }, "0"));
      for (var k = 0; k <= 4; k++) s.appendChild(svg("text", { x: X(D * k / 4) - (k === 4 ? 44 : 10), y: H - 6, class: "wd-t" }, sec(D * k / 4)));
      if (hangAt < Infinity && !isr.checked) {
        var hEnd = resets.filter(function (r) { return r >= hangAt; })[0];
        s.appendChild(svg("rect", { x: X(hangAt), y: y0 - 8, width: ((hEnd === undefined ? D : hEnd) - hangAt) * sx, height: y1 - y0 + 8, class: "wd-hang" }));
        s.appendChild(svg("text", { x: X(hangAt) + 4, y: y0 + 2, class: "wd-t" }, "зависання"));
      } else if (hangAt < Infinity) {
        s.appendChild(svg("rect", { x: X(hangAt), y: y0 - 8, width: (D - hangAt) * sx, height: y1 - y0 + 8, class: "wd-hang" }));
        s.appendChild(svg("text", { x: X(hangAt) + 4, y: y0 + 2, class: "wd-t" }, "main завис, а ISR годує"));
      }
      var seg = [];
      pts.forEach(function (p) {
        if (p[1] === null) { if (seg.length > 1) s.appendChild(svg("polyline", { points: seg.join(" "), class: "wd-c" })); seg = []; }
        else seg.push(X(p[0]) + "," + Y(p[1]));
      });
      if (seg.length > 1) s.appendChild(svg("polyline", { points: seg.join(" "), class: "wd-c" }));
      resets.forEach(function (r) {
        s.appendChild(svg("line", { x1: X(r), y1: y0 - 10, x2: X(r), y2: y1 + 4, class: "wd-rst" }));
        s.appendChild(svg("rect", { x: X(r), y: y1 - 6, width: Math.max(1, BOOT * sx), height: 10, class: "wd-boot" }));
        s.appendChild(svg("text", { x: X(r) + 3, y: y1 - 10, class: "wd-t" }, "RESET"));
      });
      plot.appendChild(s);
      plot.setAttribute("aria-label", "Лічильник IWDG, скидань: " + resets.length);

      boxes.textContent = "";
      var loopReset = pass >= tout && !isr.checked;
      if (loopReset) boxes.appendChild(h("div", { class: "wd-box bad" }, h("b", null, "Нескінченні перезапуски: "),
        "навіть нормальний прохід циклу (" + sec(pass) + ") довший за тайм-аут (" + sec(tout) + "). Тайм-аут має бути в кілька разів більшим за найдовший нормальний прохід."));
      else if (isr.checked) boxes.appendChild(h("div", { class: "wd-box bad" }, h("b", null, "Помилка: "),
        "HAL_IWDG_Refresh у перериванні таймера «годує» watchdog і тоді, коли головний цикл завис. Скидання не буде — дрон летить із завислою програмою. Refresh — лише в одному місці головного циклу."));
      else if (resets.length) boxes.appendChild(h("div", { class: "wd-box ok" },
        "Після зависання лічильник дійшов до 0 через " + sec(tout) + " → RESET → main() з початку. Перший рядок логу каже, що причина — IWDG (RCC_FLAG_IWDGRST). Стартуй у безпечному стані: мотори вимкнені."));
      if (pass * 3 > tout && !loopReset && !isr.checked) boxes.appendChild(h("div", { class: "wd-box warn" },
        "Запас малий: прохід " + sec(pass) + " проти тайм-ауту " + sec(tout) + ". А LSI може бути й 47 кГц — тоді тайм-аут лише " + sec((rl + 1) * pr / 47000) + "."));
      if (tout > 10) boxes.appendChild(h("div", { class: "wd-box warn" }, "Тайм-аут " + sec(tout) + " — дуже довго: зависла прошивка стільки часу не керує дроном."));

      term.textContent = log.slice(0, 6).join("\n");
      code.textContent = "";
      ["hiwdg.Instance = IWDG;", "hiwdg.Init.Prescaler = IWDG_PRESCALER_" + pr + ";   /* 32 кГц / " + pr + " = " + String(+(32000 / pr).toFixed(2)) + " Гц */",
        "hiwdg.Init.Reload = " + rl + ";   /* (" + rl + " + 1) × " + pr + " / 32000 ≈ " + sec(tNom) + " (максимум 4095) */", "HAL_IWDG_Init(&hiwdg);   /* з цієї миті IWDG рахує і не зупиниться */", "",
        "for (;;) {", "    /* ... уся робота ... */", isr.checked ? "}   /* а Refresh — у HAL_TIM_PeriodElapsedCallback: ПОМИЛКА */" : "    HAL_IWDG_Refresh(&hiwdg);   /* в одному місці, в кінці циклу */", isr.checked ? "" : "}",
        "", "bool by_watchdog = __HAL_RCC_GET_FLAG(RCC_FLAG_IWDGRST) != 0U;", "__HAL_RCC_CLEAR_RESET_FLAGS();"].forEach(function (l, i) {
        code.appendChild(h("span", { class: "ln" + (i === 1 || i === 2 ? " cur" : (i === 7 && isr.checked ? " hit" : "")) }, l || " "));
      });
    }
    render();
  });
})();
