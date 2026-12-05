/* Віджет теми 3, урок 5: «осцилограф» ШІМ — PSC, ARR, CCR → частота, період, заповнення, ширина. */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var F_TIM = 84000000; // APB1 42 МГц × 2 (подільник APB1 ≠ 1)

  // Канали з таблиці уроку 5 «Який таймер і пін»
  var CHANNELS = [
    { id: "t2c1", tim: "TIM2", ch: 1, pin: "PA5", ard: "D13, LD2", af: "GPIO_AF1_TIM2" },
    { id: "t2c2", tim: "TIM2", ch: 2, pin: "PB3", ard: "D3", af: "GPIO_AF1_TIM2" },
    { id: "t2c3", tim: "TIM2", ch: 3, pin: "PB10", ard: "D6", af: "GPIO_AF1_TIM2" },
    { id: "t3c1", tim: "TIM3", ch: 1, pin: "PB4", ard: "D5", af: "GPIO_AF2_TIM3" },
    { id: "t3c2", tim: "TIM3", ch: 2, pin: "PC7", ard: "D9", af: "GPIO_AF2_TIM3" }
  ];
  var PRESETS = {
    led: { label: "LED: яскравість LD2", chan: "t2c1", psc: 83, arr: 999, ccr: 250 },
    servo: { label: "Сервопривід SG90", chan: "t3c2", psc: 83, arr: 19999, ccr: 1500 },
    esc: { label: "ESC (мотор)", chan: "t2c3", psc: 83, arr: 19999, ccr: 1000 },
    custom: { label: "Свої числа" }
  };

  function chanById(id) { for (var i = 0; i < CHANNELS.length; i++) if (CHANNELS[i].id === id) return CHANNELS[i]; return CHANNELS[0]; }
  function sig(x, n) { var s = Number(x.toPrecision(n || 4)); return String(s).replace(".", ","); }
  function fmtT(sec) {
    if (sec >= 1) return sig(sec) + " с";
    if (sec >= 1e-3) return sig(sec * 1e3) + " мс";
    if (sec >= 1e-6) return sig(sec * 1e6) + " мкс";
    return sig(sec * 1e9) + " нс";
  }
  function fmtF(hz) {
    if (hz >= 1e6) return sig(hz / 1e6, 6) + " МГц";
    if (hz >= 1e3) return sig(hz / 1e3, 6) + " кГц";
    return sig(hz, 6) + " Гц";
  }
  function svg(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }
  function angleToUs(a) { a = Math.max(0, Math.min(180, a)); return 1000 + Math.floor(1000 * a / 180); } // angle_to_us() з main.c

  EDC.register("t3-pwm-scope", "«осцилограф» ШІМ: PSC, ARR, CCR", function (body) {
    var P = ".wid-t3-pwm-scope";
    body.classList.add("wid-t3-pwm-scope");
    body.appendChild(h("style", null,
      P + " .ps-presets .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      P + " .ps-in{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px 14px;margin:8px 0}" +
      P + " .ps-in label{display:flex;flex-direction:column;font-size:13px;color:var(--muted);gap:3px}" +
      P + " .ps-in input,.wid-t3-pwm-scope select{font:15px var(--mono);padding:5px 7px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text);max-width:100%}" +
      P + " input[aria-invalid=true]{border-color:var(--bad);background:var(--bad-soft)}" +
      P + " .ps-scope{background:var(--term-bg);border-radius:10px;padding:6px;overflow-x:auto}" +
      P + " .ps-scope svg{display:block;width:100%;min-width:460px;height:auto}" +
      P + " .ps-grid{stroke:var(--term-text);opacity:.18;stroke-width:1}" +
      P + " .ps-sig{fill:none;stroke:var(--good);stroke-width:2.5}" +
      P + " .ps-txt{fill:var(--term-text);font:12px var(--mono)}" +
      P + " .ps-arr{stroke:var(--warn);stroke-width:1.5}" +
      P + " .ps-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:10px 0}" +
      P + " .ps-res div{background:var(--surface-2);border-radius:8px;padding:6px 10px}" +
      P + " .ps-res b{display:block;font:600 17px var(--mono)}" +
      P + " .ps-res small{display:block;color:var(--muted);font-size:12px;line-height:1.3}" +
      P + " .ps-box{padding:10px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .ps-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      P + " .ps-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      P + " .ps-box.ok{background:var(--good-soft)}" +
      P + " .ps-servo{stroke:var(--accent);stroke-width:4;stroke-linecap:round}" +
      P + " .ps-dial{fill:none;stroke:var(--line);stroke-width:2}" +
      P + " input[type=range]{width:100%}"));

    var st = EDC.store("t3-pwm-scope", { mode: "led", chan: "t2c1", psc: 83, arr: 999, ccr: 250 });
    var S = st.get();
    var mode = PRESETS[S.mode] ? S.mode : "led";
    var chan = chanById(S.chan).id, psc = S.psc, arr = S.arr, ccr = S.ccr;

    body.appendChild(h("p", { class: "w-hint" },
      "Обери пресет з уроку і рухай повзунок — або впиши свої PSC, ARR, CCR. Таймер тактується від 84 МГц " +
      "(APB1 42 МГц × 2). Дивись, як змінюються частота, ширина імпульсу і рядки HAL."));

    var presetRow = h("div", { class: "w-row ps-presets", role: "group", "aria-label": "Пресети" });
    var presetBtns = Object.keys(PRESETS).map(function (k) {
      var b = h("button", { type: "button", class: "btn", "data-mode": k, onclick: function () { applyPreset(k); } }, PRESETS[k].label);
      presetRow.appendChild(b);
      return b;
    });
    body.appendChild(presetRow);

    var sliderLabel = h("label", { for: "ps-slider", style: "font-weight:600" });
    var slider = h("input", { type: "range", id: "ps-slider" });
    var sliderBox = h("div", { style: "margin:6px 0" }, sliderLabel, slider);
    body.appendChild(sliderBox);

    var chanSel = h("select", { id: "ps-chan" });
    CHANNELS.forEach(function (c) { chanSel.appendChild(h("option", { value: c.id }, c.tim + "_CH" + c.ch + " — " + c.pin + " (" + c.ard + ")")); });
    var inPsc = h("input", { type: "text", inputmode: "numeric", id: "ps-psc", autocomplete: "off" });
    var inArr = h("input", { type: "text", inputmode: "numeric", id: "ps-arr", autocomplete: "off" });
    var inCcr = h("input", { type: "text", inputmode: "numeric", id: "ps-ccr", autocomplete: "off" });
    body.appendChild(h("div", { class: "ps-in" },
      h("label", { for: "ps-chan", style: "grid-column:span 2" }, "Таймер і пін", chanSel),
      h("label", { for: "ps-psc" }, "PSC (Init.Prescaler)", inPsc),
      h("label", { for: "ps-arr" }, "ARR (Init.Period)", inArr),
      h("label", { for: "ps-ccr" }, "CCR (Pulse)", inCcr)));

    var scope = h("div", { class: "ps-scope", role: "img" });
    var res = h("div", { class: "ps-res", "aria-live": "polite" });
    var boxes = h("div");
    var servoBox = h("div");
    var code = h("div", { class: "w-code" });
    body.appendChild(scope);
    body.appendChild(res);
    body.appendChild(servoBox);
    body.appendChild(boxes);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Код HAL (як у уроці 5)"));
    body.appendChild(code);

    function applyPreset(k) {
      mode = k;
      var p = PRESETS[k];
      if (p.chan) { chan = p.chan; psc = p.psc; arr = p.arr; ccr = p.ccr; }
      render(true);
    }
    chanSel.addEventListener("change", function () { chan = chanSel.value; mode = "custom"; render(true); });
    [[inPsc, "psc"], [inArr, "arr"], [inCcr, "ccr"]].forEach(function (pair) {
      pair[0].addEventListener("input", function () {
        var s = pair[0].value.trim();
        var v = /^\d{1,10}$/.test(s) ? parseInt(s, 10) : NaN;
        if (pair[1] === "psc") psc = v; else if (pair[1] === "arr") arr = v; else ccr = v;
        if (pair[1] !== "ccr") mode = "custom";
        render(false);
      });
    });
    slider.addEventListener("input", function () {
      var v = parseInt(slider.value, 10);
      if (mode === "servo") ccr = angleToUs(v);
      else ccr = v;
      render(true);
    });

    function limits() {
      var c = chanById(chan);
      return { psc: 65535, arr: c.tim === "TIM3" ? 65535 : 4294967295, bits: c.tim === "TIM3" ? 16 : 32 };
    }

    function drawScope(T, wSec, ok) {
      scope.textContent = "";
      var W = 640, H = 150, x0 = 30, x1 = 620, yH = 30, yL = 110;
      var s = svg("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
      for (var i = 0; i <= 6; i++) s.appendChild(svg("line", { x1: x0 + i * (x1 - x0) / 6, y1: 18, x2: x0 + i * (x1 - x0) / 6, y2: 122, class: "ps-grid" }));
      s.appendChild(svg("line", { x1: x0, y1: yH, x2: x1, y2: yH, class: "ps-grid" }));
      s.appendChild(svg("line", { x1: x0, y1: yL, x2: x1, y2: yL, class: "ps-grid" }));
      var t1 = svg("text", { x: 2, y: yH + 4, class: "ps-txt" }); t1.textContent = "3.3"; s.appendChild(t1);
      var t0 = svg("text", { x: 14, y: yL + 4, class: "ps-txt" }); t0.textContent = "0"; s.appendChild(t0);
      if (!ok) {
        var te = svg("text", { x: 200, y: 75, class: "ps-txt" }); te.textContent = "некоректні числа"; s.appendChild(te);
        scope.appendChild(s); return;
      }
      var periods = 3, sx = (x1 - x0) / (periods * T), pts = [];
      var duty = Math.min(1, wSec / T);
      for (var p = 0; p < periods; p++) {
        var a = x0 + p * T * sx, b = a + duty * T * sx, e = x0 + (p + 1) * T * sx;
        if (duty <= 0) { pts.push(a + "," + yL, e + "," + yL); }
        else if (duty >= 1) { pts.push(a + "," + yH, e + "," + yH); }
        else { pts.push(a + "," + yL, a + "," + yH, b + "," + yH, b + "," + yL, e + "," + yL); }
      }
      s.appendChild(svg("polyline", { points: pts.join(" "), class: "ps-sig" }));
      for (var k = 0; k <= periods; k++) {
        var tx = svg("text", { x: Math.min(x0 + k * T * sx - 8, 585), y: 140, class: "ps-txt" });
        tx.textContent = k === 0 ? "0" : fmtT(k * T);
        s.appendChild(tx);
      }
      if (duty > 0 && duty < 1) {
        var bx = x0 + duty * T * sx;
        s.appendChild(svg("line", { x1: x0, y1: 22, x2: bx, y2: 22, class: "ps-arr" }));
        var tw = svg("text", { x: x0 + 4, y: 15, class: "ps-txt" }); tw.textContent = "ширина " + fmtT(wSec); s.appendChild(tw);
      }
      scope.appendChild(s);
    }

    function cell(label, val, note) { return h("div", null, h("small", null, label), h("b", null, val), note ? h("small", null, note) : null); }

    function render(syncInputs) {
      var c = chanById(chan), L = limits();
      presetBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-mode") === mode ? "true" : "false"); });
      chanSel.value = chan;
      if (syncInputs) { inPsc.value = String(psc); inArr.value = String(arr); inCcr.value = String(ccr); }
      var okP = isFinite(psc) && psc >= 0 && psc <= L.psc;
      var okA = isFinite(arr) && arr >= 0 && arr <= L.arr;
      var okC = isFinite(ccr) && ccr >= 0 && ccr <= L.arr;
      inPsc.setAttribute("aria-invalid", okP ? "false" : "true");
      inArr.setAttribute("aria-invalid", okA ? "false" : "true");
      inCcr.setAttribute("aria-invalid", okC ? "false" : "true");
      var ok = okP && okA && okC;

      // повзунок
      sliderBox.style.display = mode === "custom" ? "none" : "";
      if (mode === "led") {
        slider.min = 0; slider.max = arr + 1; slider.step = 1; slider.value = ccr;
        sliderLabel.textContent = "Яскравість: CCR = " + ccr + " з " + (arr + 1);
      } else if (mode === "servo") {
        slider.min = 0; slider.max = 180; slider.step = 1;
        var ang = Math.round((ccr - 1000) * 180 / 1000);
        slider.value = Math.max(0, Math.min(180, ang));
        sliderLabel.textContent = "Кут сервопривода: " + Math.max(0, Math.min(180, ang)) + "° → angle_to_us() = " + ccr + " мкс";
      } else if (mode === "esc") {
        slider.min = 1000; slider.max = 2000; slider.step = 25; slider.value = ccr;
        sliderLabel.textContent = "Газ ESC: " + ccr + " мкс (крок STEP_US = 25)";
      }

      res.textContent = "";
      boxes.textContent = "";
      servoBox.textContent = "";
      if (!ok) {
        drawScope(1, 0, false);
        boxes.appendChild(h("div", { class: "ps-box bad" }, "Перевір числа: PSC — 0…65535; ARR і CCR — 0…" +
          (L.bits === 16 ? "65535 (TIM3 16-бітний)" : "4294967295 (TIM2 32-бітний)") + "."));
        renderCode(c, false);
        st.set({ mode: mode, chan: chan, psc: psc, arr: arr, ccr: ccr });
        return;
      }
      var fCnt = F_TIM / (psc + 1), fPwm = fCnt / (arr + 1), T = 1 / fPwm;
      var wSec = Math.min(ccr, arr + 1) / fCnt;
      var duty = Math.min(ccr, arr + 1) / (arr + 1);
      drawScope(T, wSec, true);
      scope.setAttribute("aria-label", "ШІМ " + fmtF(fPwm) + ", заповнення " + sig(duty * 100, 3) + " %");
      res.appendChild(cell("f лічильника = 84 МГц / (PSC+1)", fmtF(fCnt), "1 тік = " + fmtT(1 / fCnt)));
      res.appendChild(cell("f ШІМ = f лічильника / (ARR+1)", fmtF(fPwm), "період " + fmtT(T)));
      res.appendChild(cell("ширина = CCR / f лічильника", fmtT(wSec)));
      res.appendChild(cell("заповнення = CCR / (ARR+1)", sig(duty * 100, 4) + " %", "середнє ≈ " + sig(3.3 * duty, 3) + " В"));

      if (ccr > arr) boxes.appendChild(h("div", { class: "ps-box warn" },
        "CCR (" + ccr + ") більший за ARR (" + arr + "): лічильник завжди менший за CCR, тож у режимі PWM1 пін весь час HIGH — 100 %."));
      if (ccr === 0) boxes.appendChild(h("div", { class: "ps-box warn" }, "CCR = 0: пін весь час LOW (0 %)."));
      if (psc === 83) boxes.appendChild(h("div", { class: "ps-box ok" },
        "PSC = 83 → 84 МГц / 84 = 1 МГц: 1 тік = 1 мкс, тому CCR можна писати прямо в мікросекундах."));
      if (fPwm > 100000) boxes.appendChild(h("div", { class: "ps-box warn" },
        "Дуже висока частота: при ARR = " + arr + " лише " + (arr + 1) + " кроків заповнення — грубе регулювання."));

      if (mode === "servo" || mode === "esc") {
        var us = wSec * 1e6;
        if (Math.abs(fPwm - 50) > 0.5) boxes.appendChild(h("div", { class: "ps-box warn" },
          "Сервопривід і ESC у курсі чекають 50 Гц (період 20 мс). Зараз " + fmtF(fPwm) + "."));
        if (mode === "servo") {
          var a = (us - 1000) * 180 / 1000;
          var dial = svg("svg", { viewBox: "0 0 120 70", width: 120, height: 70, "aria-hidden": "true" });
          dial.appendChild(svg("path", { d: "M10 62 A50 50 0 0 1 110 62", class: "ps-dial" }));
          var ac = Math.max(0, Math.min(180, a)) * Math.PI / 180;
          dial.appendChild(svg("line", { x1: 60, y1: 62, x2: 60 - 46 * Math.cos(ac), y2: 62 - 46 * Math.sin(ac), class: "ps-servo" }));
          servoBox.appendChild(h("div", { class: "w-row" }, dial, h("div", null,
            h("b", null, "Імпульс " + sig(us, 5) + " мкс → кут ≈ " + sig(Math.max(0, Math.min(180, a)), 4) + "°"),
            h("div", { class: "w-hint" }, "1000 мкс → 0°, 1500 мкс → 90°, 2000 мкс → 180°. Важлива ширина, а не заповнення."))));
          if (us < 1000 || us > 2000) boxes.appendChild(h("div", { class: "ps-box warn" },
            "Імпульс поза 1000–2000 мкс: SG90 може впертися в механічний упор і гудітиме. Розширюй діапазон обережно."));
        } else {
          boxes.appendChild(h("div", { class: "ps-box bad" },
            h("b", null, "⚠ Безпека: "), "пропелер ЗНЯТИЙ, мотор прикручений, LiPo у вогнетривкому мішку і підключається останньою. " +
            "Лише на груповому стенді під наглядом викладача. Без арму прошивка шле 1000 мкс; B1 — аварійна зупинка."));
          var pct = Math.max(0, Math.min(100, (us - 1000) / 10));
          boxes.appendChild(h("div", { class: us > 1300 ? "ps-box bad" : "ps-box ok" },
            "Газ ≈ " + sig(pct, 3) + " % (1000 мкс — стоїть, 2000 мкс — повний). " +
            (us > 1300 ? "Більше за THROTTLE_LIMIT_US = 1300: прошивка уроку обмежить газ до 1300 мкс — не прибирай це обмеження!" :
              "У межах навчального обмеження THROTTLE_LIMIT_US = 1300.")));
        }
      }
      renderCode(c, true);
      st.set({ mode: mode, chan: chan, psc: psc, arr: arr, ccr: ccr });
    }

    function renderCode(c, ok) {
      code.textContent = "";
      var hn = "htim" + c.tim.slice(3), chn = "TIM_CHANNEL_" + c.ch;
      var pv = ok ? (psc + 1) + " - 1" : "?", av = ok ? (arr + 1) + " - 1" : "?";
      var fC = ok ? F_TIM / (psc + 1) : 0, fP = ok ? fC / (arr + 1) : 0;
      var lines = [
        ["/* " + c.pin + " (" + c.ard + ") -> " + c.tim + "_CH" + c.ch + ", gpio.Alternate = " + c.af + " */", ""],
        [hn + ".Instance = " + c.tim + ";", ""],
        [hn + ".Init.Prescaler = " + pv + ";", ok ? "   /* 84 МГц / " + (psc + 1) + " = " + fmtF(fC) + " */" : ""],
        [hn + ".Init.Period = " + av + ";", ok ? "   /* " + fmtF(fC) + " / " + (arr + 1) + " = " + fmtF(fP) + " */" : ""],
        [hn + ".Init.CounterMode = TIM_COUNTERMODE_UP;", ""],
        ["HAL_TIM_PWM_Init(&" + hn + ");", ""],
        ["oc.OCMode = TIM_OCMODE_PWM1;", "   /* HIGH, поки лічильник < CCR */"],
        ["oc.Pulse = " + (ok ? ccr : "?") + ";", ""],
        ["HAL_TIM_PWM_ConfigChannel(&" + hn + ", &oc, " + chn + ");", ""],
        ["HAL_TIM_PWM_Start(&" + hn + ", " + chn + ");", ""],
        ["", ""],
        ["__HAL_TIM_SET_COMPARE(&" + hn + ", " + chn + ", " + (ok ? ccr : "?") + ");", "   /* змінити CCR на ходу */"]
      ];
      lines.forEach(function (l, i) {
        var cls = "ln" + (i === 2 || i === 3 ? " cur" : (i === 11 ? " hit" : ""));
        code.appendChild(h("span", { class: cls }, (l[0] + l[1]) || " "));
      });
    }

    render(true);
  });
})();
