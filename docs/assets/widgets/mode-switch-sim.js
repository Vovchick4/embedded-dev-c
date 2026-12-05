/* Урок 5. switch за режимом польоту, if/else за батареєю, забутий break (fall-through). */
(function () {
  "use strict";
  var h = EDC.h;

  var MODES = [
    { id: "STABILIZE", msg: "STABILIZE: ручне керування" },
    { id: "GUIDED", msg: "GUIDED: політ до заданої точки" },
    { id: "LOITER", msg: "LOITER: утримання позиції" },
    { id: "RTL", msg: "RTL: повернення додому" },
    { id: "LAND", msg: "LAND: посадка" }
  ];

  var CSS =
    ".wid-mode-switch-sim .ms-note{color:var(--muted);white-space:pre}" +
    ".wid-mode-switch-sim .ln.cur .ms-note{color:var(--accent-text)}" +
    ".wid-mode-switch-sim .ln.hit .ms-note{color:var(--warn);font-weight:700}" +
    ".wid-mode-switch-sim .ln.off{color:var(--muted);opacity:.7}" +
    ".wid-mode-switch-sim .ms-modes .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-mode-switch-sim .ms-brk{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:14px}" +
    ".wid-mode-switch-sim .ms-brk label{display:flex;gap:5px;align-items:center;font-family:var(--mono);font-size:13px}" +
    ".wid-mode-switch-sim .ms-grid{display:grid;grid-template-columns:minmax(0,1fr) 240px;gap:12px;align-items:start}" +
    "@media (max-width:900px){.wid-mode-switch-sim .ms-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-mode-switch-sim .w-term{min-height:90px}" +
    ".wid-mode-switch-sim .ms-leg{font-size:13px;color:var(--muted);margin:6px 0 0}" +
    ".wid-mode-switch-sim .ms-sw{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-1px;margin-right:4px}";

  EDC.register("mode-switch-sim", "switch за режимом польоту і забутий break", function (body) {
    var wrap = h("div", { class: "wid-mode-switch-sim" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("mode-switch-sim", { mode: "RTL", battery: 45, brk: [1, 1, 1, 1, 1] });
    var s = st.get();
    var mode = s.mode, brk = (s.brk || [1, 1, 1, 1, 1]).slice();

    wrap.appendChild(h("p", { class: "w-hint" },
      "Обери режим і заряд — підсвітяться рядки, які виконаються, а справа з'явиться вивід printf. " +
      "Потім прибери break у case GUIDED і подивись на «провалювання»."));

    // Режим
    var modeBtns = MODES.map(function (m) {
      return h("button", { type: "button", class: "btn", "data-mode": m.id, onclick: function () { mode = m.id; update(); } }, m.id);
    });
    wrap.appendChild(h("div", { class: "w-row ms-modes", role: "group", "aria-label": "Режим польоту" },
      h("span", { style: "font-size:14px" }, "mode ="), modeBtns));

    // Батарея
    var bat = h("input", { type: "range", min: 0, max: 100, value: s.battery, id: "ms-bat" });
    var batV = h("b", { style: "font-family:var(--mono)" });
    wrap.appendChild(h("div", { class: "w-row" },
      h("label", { for: "ms-bat", style: "font-size:14px" }, "battery = ", batV), bat));

    // break-и
    var brkBoxes = MODES.map(function (m, i) {
      var cb = h("input", { type: "checkbox", id: "ms-brk-" + m.id });
      cb.checked = !!brk[i];
      cb.addEventListener("change", function () { brk[i] = cb.checked ? 1 : 0; update(); });
      return h("label", { for: "ms-brk-" + m.id }, cb, m.id);
    });
    var guidedBtn = h("button", { type: "button", class: "btn", onclick: function () {
      brk[1] = brk[1] ? 0 : 1; brkBoxes[1].firstChild.checked = !!brk[1]; update();
    } });
    wrap.appendChild(h("div", { class: "w-row" }, guidedBtn,
      h("button", { type: "button", class: "btn", onclick: function () {
        brk = [1, 1, 1, 1, 1]; brkBoxes.forEach(function (l) { l.firstChild.checked = true; }); update();
      } }, "Повернути всі break")));
    wrap.appendChild(h("div", { class: "ms-brk" }, h("span", null, "break є в case:"), brkBoxes));

    var code = h("div", { class: "w-code", "aria-label": "Код на C" });
    var term = h("div", { class: "w-term", "aria-live": "polite" });
    var expl = h("p", { class: "ms-expl", style: "font-size:14px;margin:8px 0 0" });
    wrap.appendChild(h("div", { class: "ms-grid", style: "margin-top:10px" },
      h("div", null, code,
        h("p", { class: "ms-leg" },
          h("span", { class: "ms-sw", style: "background:var(--accent-soft);border:1px solid var(--accent)" }), "виконується  ",
          h("span", { class: "ms-sw", style: "background:var(--warn-soft);border:1px solid var(--warn);margin-left:10px" }), "виконується через провалювання")),
      h("div", null, h("div", { class: "w-hint", style: "margin:0 0 4px" }, "Вивід програми:"), term, expl)));

    function update() {
      var b = +bat.value;
      batV.textContent = b + "%";
      modeBtns.forEach(function (x) { x.setAttribute("aria-pressed", x.dataset.mode === mode ? "true" : "false"); });
      guidedBtn.textContent = brk[1] ? "Прибрати break у case GUIDED" : "Повернути break у case GUIDED";
      st.set({ mode: mode, battery: b, brk: brk });

      var L = []; // {t, cls, note}
      function add(t, cls, note) { L.push({ t: t, cls: cls || "", note: note || "" }); }
      var out = [];
      add("enum FlightMode { MODE_STABILIZE, MODE_LOITER, MODE_RTL,");
      add("                  MODE_LAND, MODE_GUIDED };");
      add(" ");
      add("int battery = " + b + ";", "cur");
      add("enum FlightMode mode = MODE_" + mode + ";", "cur");
      add(" ");
      var c1 = b >= 50, c2 = b >= 20;
      add("if (battery >= 50) {", "cur", "  // " + b + " >= 50 → " + (c1 ? 1 : 0));
      add("    printf(\"Заряд %d%%: OK\\n\", battery);", c1 ? "cur" : "off");
      add("} else if (battery >= 20) {", c1 ? "off" : "cur", c1 ? "  // не перевіряється" : "  // " + b + " >= 20 → " + (c2 ? 1 : 0));
      add("    printf(\"Заряд %d%%: LOW - час повертатися\\n\", battery);", !c1 && c2 ? "cur" : "off");
      add("} else {", "off");
      add("    printf(\"Заряд %d%%: CRITICAL - посадка!\\n\", battery);", !c1 && !c2 ? "cur" : "off");
      add("}");
      out.push(c1 ? "Заряд " + b + "%: OK" : c2 ? "Заряд " + b + "%: LOW - час повертатися" : "Заряд " + b + "%: CRITICAL - посадка!");
      add(" ");
      add("switch (mode) {", "cur", "  // стрибок одразу на case MODE_" + mode);
      var start = -1, running = false, fell = [], stopAt = null;
      for (var i = 0; i < MODES.length; i++) { if (MODES[i].id === mode) start = i; }
      for (i = 0; i < MODES.length; i++) {
        var m = MODES[i];
        var entered = i === start;
        if (entered) running = true;
        var via = running && !entered; // потрапили сюди провалюванням
        add("case MODE_" + m.id + ":", entered ? "cur" : via ? "hit" : "off", entered ? "  // ← сюди" : via ? "  // мітку проскочили" : "");
        add("    printf(\"" + m.msg + "\\n\");", running ? (via ? "hit" : "cur") : "off", via ? "  // провалились!" : "");
        if (running) { out.push(m.msg); if (via) fell.push(m.id); }
        if (brk[i]) {
          add("    break;", running ? (via ? "hit" : "cur") : "off", running ? "  // вихід зі switch" : "");
          if (running) { stopAt = m.id; running = false; }
        } else {
          add("    /* break прибрано */", running ? (via ? "hit" : "cur") : "off", running ? "  // далі — наступний case" : "");
        }
        if (stopAt) running = false;
      }
      add("}", "cur", stopAt ? "" : "  // кінець switch");

      code.innerHTML = "";
      L.forEach(function (l) {
        code.appendChild(h("span", { class: "ln" + (l.cls ? " " + l.cls : "") }, l.t, l.note ? h("span", { class: "ms-note" }, l.note) : null));
      });
      term.textContent = out.join("\n");

      expl.innerHTML = "";
      if (fell.length) {
        expl.appendChild(h("span", { class: "w-bad" }, "Провалювання (fall-through): "));
        expl.appendChild(document.createTextNode(
          "у case MODE_" + mode + " немає break, тому після його printf виконується код case " +
          fell.map(function (x) { return "MODE_" + x; }).join(", ") +
          " — мітки case не зупиняють виконання. Зупиняє лише break" + (stopAt ? " (у MODE_" + stopAt + ")" : "") +
          " або кінець switch. gcc попередить: -Wimplicit-fallthrough (вмикається з -Wextra)."));
      } else if (!brk[start] && start === MODES.length - 1) {
        expl.appendChild(h("span", { class: "w-ok" }, "Нічого не змінилось: "));
        expl.appendChild(document.createTextNode("після останнього case провалюватися нікуди. break там ставлять для порядку — щоб не забути, коли додаси новий case."));
      } else {
        expl.appendChild(h("span", { class: "w-ok" }, "Виконався рівно один case: "));
        expl.appendChild(document.createTextNode("break у кінці case MODE_" + mode + " виводить зі switch."));
      }
    }

    bat.addEventListener("input", update);
    wrap.appendChild(h("p", { class: "w-hint" },
      "GUIDED — режим ArduPilot «лети в точку за командою з наземної станції»; у прикладі уроку його немає, тут він доданий у кінець enum. " +
      "Порядок case у switch не мусить збігатися з порядком у enum."));
    update();
  });
})();
