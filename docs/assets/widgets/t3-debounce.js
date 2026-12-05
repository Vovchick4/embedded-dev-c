/* Віджет теми 3, урок 4: дребезг кнопки і програмний фільтр debouncer_pressed() (HAL_GetTick + DEBOUNCE_MS). */
(function () {
  "use strict";
  var h = EDC.h;
  var SVGNS = "http://www.w3.org/2000/svg";
  var T_END = 250, DT = 0.1, PRESS = 40, RELEASE = 160;
  var CODE = [
    "static bool debouncer_pressed(Debouncer *d, uint32_t now_ms)",
    "{",
    "    GPIO_PinState raw = HAL_GPIO_ReadPin(d->port, d->pin);",
    "    if (raw != d->last_raw) {              /* сире значення змінилося */",
    "        d->last_raw = raw;",
    "        d->last_change_ms = now_ms;        /* перезапускаємо «секундомір» */",
    "    }",
    "    if (now_ms - d->last_change_ms >= DEBOUNCE_MS && raw != d->stable) {",
    "        d->stable = raw;                   /* стабільно довше DEBOUNCE_MS — приймаємо */",
    "        return d->stable == GPIO_PIN_RESET;   /* true рівно раз на натискання */",
    "    }",
    "    return false;",
    "}"
  ];
  function svg(tag, attrs, text) {
    var e = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

  // Сигнал кнопки (активний LOW): масив [t, рівень], 1 = HIGH (відпущено)
  function makeSignal(bounceMs, seed) {
    var r = rng(seed), seg = [[0, 1]];
    function bounce(t0, endLevel) {
      var t = t0, lvl = 1 - endLevel;
      while (t < t0 + bounceMs) {
        lvl = 1 - lvl; seg.push([+t.toFixed(1), lvl]);
        t += 0.2 + r() * (lvl === endLevel ? 1.6 : 0.9);
      }
      if (seg[seg.length - 1][1] !== endLevel) seg.push([+Math.min(t, t0 + bounceMs).toFixed(1), endLevel]);
    }
    if (bounceMs > 0) bounce(PRESS, 0); else seg.push([PRESS, 0]);
    if (bounceMs > 0) bounce(RELEASE, 1); else seg.push([RELEASE, 1]);
    return seg;
  }
  function levelAt(seg, t) { var l = 1; for (var i = 0; i < seg.length && seg[i][0] <= t + 1e-9; i++) l = seg[i][1]; return l; }

  function simulate(seg, debounceMs) {
    var prev = 1, naive = [], ev = [];
    var d = { last_raw: 1, last_change_ms: 0, stable: 1 };
    for (var k = 0; k * DT <= T_END; k++) {
      var t = k * DT, now = Math.floor(t + 1e-9), raw = levelAt(seg, t);
      if (raw === 0 && prev === 1) naive.push(t);
      prev = raw;
      var changed = false;
      if (raw !== d.last_raw) { d.last_raw = raw; d.last_change_ms = now; changed = true; }
      var accepted = false, ret = false;
      if (now - d.last_change_ms >= debounceMs && raw !== d.stable) { d.stable = raw; accepted = true; ret = d.stable === 0; }
      if (changed || accepted) ev.push({ t: t, now: now, raw: raw, last_change_ms: d.last_change_ms, stable: d.stable, changed: changed, accepted: accepted, ret: ret });
    }
    return { naive: naive, ev: ev, presses: ev.filter(function (e) { return e.ret; }).length };
  }

  EDC.register("t3-debounce", "дребезг кнопки і фільтр на HAL_GetTick()", function (body) {
    var P = ".wid-t3-debounce";
    body.classList.add("wid-t3-debounce");
    body.appendChild(h("style", null,
      P + " input[type=range]{width:100%}" +
      P + " .db-plot{background:var(--term-bg);border-radius:10px;padding:4px;overflow-x:auto;margin:8px 0}" +
      P + " .db-plot svg{display:block;width:100%;min-width:560px;height:auto}" +
      P + " .db-sig{fill:none;stroke:var(--good);stroke-width:1.8} .wid-t3-debounce .db-st{fill:none;stroke:var(--warn);stroke-width:2}" +
      P + " .db-t{fill:var(--term-text);font:11px var(--mono)} .wid-t3-debounce .db-g{stroke:var(--term-text);opacity:.15}" +
      P + " .db-n{stroke:var(--bad);stroke-width:2} .wid-t3-debounce .db-ok{fill:var(--good)} .wid-t3-debounce .db-cur{stroke:var(--accent);stroke-width:1.5;stroke-dasharray:3 3}" +
      P + " .db-win{fill:var(--warn);opacity:.18}" +
      P + " .db-cnt{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;margin:8px 0}" +
      P + " .db-cnt div{border-radius:8px;padding:8px 12px} .wid-t3-debounce .db-cnt b{font:700 22px var(--mono);display:block}" +
      P + " .db-cnt .bad{background:var(--bad-soft)} .wid-t3-debounce .db-cnt .ok{background:var(--good-soft)}" +
      P + " .db-state{font:13px var(--mono);background:var(--surface-2);border-radius:8px;padding:8px 10px;margin:6px 0;overflow-x:auto;white-space:nowrap}"));

    var st = EDC.store("t3-debounce", { bounce: 6, deb: 30, seed: 3 });
    var S = st.get(), cur = -1;

    body.appendChild(h("p", { class: "w-hint" },
      "Кнопка натиснута на 40-й мс і відпущена на 160-й. Збільшуй час дребезгу і дивись, скільки «натискань» бачить програма без захисту " +
      "і з фільтром з уроку. Кнопками «крок» пройди алгоритм по подіях."));
    var bLab = h("label", { for: "db-b" }), bIn = h("input", { type: "range", id: "db-b", min: 0, max: 15, step: 1, value: S.bounce });
    var dLab = h("label", { for: "db-d" }), dIn = h("input", { type: "range", id: "db-d", min: 0, max: 60, step: 5, value: S.deb });
    body.appendChild(h("div", null, bLab, bIn));
    body.appendChild(h("div", null, dLab, dIn));
    var prevB = h("button", { type: "button", class: "btn", onclick: function () { cur = Math.max(-1, cur - 1); render(); } }, "← крок");
    var nextB = h("button", { type: "button", class: "btn primary", onclick: function () { cur++; render(); } }, "крок →");
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", onclick: function () { S.seed = (S.seed % 97) + 1; cur = -1; render(); } }, "Інший дребезг"), prevB, nextB));
    var plot = h("div", { class: "db-plot", role: "img" });
    var cnt = h("div", { class: "db-cnt", "aria-live": "polite" });
    var stateEl = h("div", { class: "db-state", "aria-live": "polite" });
    var code = h("div", { class: "w-code" });
    var note = h("div", { class: "w-hint" });
    body.appendChild(plot); body.appendChild(cnt); body.appendChild(stateEl); body.appendChild(code); body.appendChild(note);
    bIn.addEventListener("input", function () { S.bounce = +bIn.value; cur = -1; render(); });
    dIn.addEventListener("input", function () { S.deb = +dIn.value; cur = -1; render(); });

    function render() {
      st.set({ bounce: S.bounce, deb: S.deb, seed: S.seed });
      bLab.textContent = "Дребезг контактів: " + S.bounce + " мс";
      dLab.textContent = "DEBOUNCE_MS = " + S.deb + " (в уроці 30)";
      var seg = makeSignal(S.bounce, S.seed), sim = simulate(seg, S.deb);
      if (cur >= sim.ev.length) cur = sim.ev.length - 1;
      var e = cur >= 0 ? sim.ev[cur] : null;

      plot.textContent = "";
      var W = 720, H = 170, x0 = 40, sx = (W - 50) / T_END;
      function X(t) { return (x0 + t * sx).toFixed(1); }
      var s = svg("svg", { viewBox: "0 0 " + W + " " + H, "aria-hidden": "true" });
      for (var g = 0; g <= T_END; g += 50) {
        s.appendChild(svg("line", { x1: X(g), y1: 10, x2: X(g), y2: 140, class: "db-g" }));
        s.appendChild(svg("text", { x: X(g) - (g === T_END ? 34 : 8), y: 160, class: "db-t" }, g + " мс"));
      }
      // вікно DEBOUNCE_MS після останньої зміни сирого сигналу
      sim.ev.forEach(function (v) {
        if (v.accepted && S.deb > 0) s.appendChild(svg("rect", { x: X(v.last_change_ms), y: 12, width: (S.deb * sx).toFixed(1), height: 46, class: "db-win" }));
      });
      if (e && S.deb > 0 && !e.accepted) s.appendChild(svg("rect", { x: X(e.last_change_ms), y: 12, width: (S.deb * sx).toFixed(1), height: 46, class: "db-win" }));
      var pts = [], yH = 16, yL = 56;
      seg.forEach(function (p, i) { var y = p[1] ? yH : yL; if (i) pts.push(X(p[0]) + "," + (seg[i - 1][1] ? yH : yL)); pts.push(X(p[0]) + "," + y); });
      pts.push(X(T_END) + "," + yH);
      s.appendChild(svg("polyline", { points: pts.join(" "), class: "db-sig" }));
      s.appendChild(svg("text", { x: 2, y: 40, class: "db-t" }, "пін"));
      // стабільний стан після фільтра
      var sp = [X(0) + ",88"], ls = 1;
      sim.ev.forEach(function (v) { if (v.accepted) { sp.push(X(v.t) + "," + (ls ? 88 : 118)); ls = v.stable; sp.push(X(v.t) + "," + (ls ? 88 : 118)); } });
      sp.push(X(T_END) + "," + (ls ? 88 : 118));
      s.appendChild(svg("polyline", { points: sp.join(" "), class: "db-st" }));
      s.appendChild(svg("text", { x: 2, y: 106, class: "db-t" }, "stable"));
      sim.naive.forEach(function (t) { s.appendChild(svg("line", { x1: X(t), y1: 60, x2: X(t), y2: 72, class: "db-n" })); });
      sim.ev.forEach(function (v) { if (v.ret) s.appendChild(svg("circle", { cx: X(v.t), cy: 132, r: 5, class: "db-ok" })); });
      if (e) s.appendChild(svg("line", { x1: X(e.t), y1: 6, x2: X(e.t), y2: 145, class: "db-cur" }));
      plot.appendChild(s);
      plot.setAttribute("aria-label", "Осцилограма: без захисту " + sim.naive.length + " натискань, з фільтром " + sim.presses);

      cnt.textContent = "";
      cnt.appendChild(h("div", { class: sim.naive.length > 1 ? "bad" : "ok" }, h("b", null, String(sim.naive.length)),
        "«натискань» без захисту (червоні риски: кожен перехід HIGH → LOW)"));
      cnt.appendChild(h("div", { class: sim.presses === 1 ? "ok" : "bad" }, h("b", null, String(sim.presses)),
        "натискань з debouncer_pressed() (зелені точки)"));

      stateEl.textContent = e ? ("крок " + (cur + 1) + "/" + sim.ev.length + ": t = " + e.t.toFixed(1) + " мс, now_ms = HAL_GetTick() = " + e.now +
        " | raw = " + (e.raw ? "SET" : "RESET") + " | last_change_ms = " + e.last_change_ms + " | now − last_change = " + (e.now - e.last_change_ms) +
        " | stable = " + (e.stable ? "SET" : "RESET") + (e.accepted ? " | повертає " + (e.ret ? "true — НАТИСКАННЯ" : "false (це відпускання)") : " | повертає false")) :
        "Натисни «крок →»: перейдемо до першої зміни сигналу (" + sim.ev.length + " подій).";
      code.textContent = "";
      CODE.forEach(function (l, i) {
        var cls = "ln";
        if (e && e.changed && i >= 3 && i <= 5) cls += " cur";
        if (e && e.accepted && i >= 7 && i <= 9) cls += " hit";
        if (e && !e.accepted && i === 11) cls += " cur";
        code.appendChild(h("span", { class: cls }, l));
      });
      note.textContent = S.deb === 0 ? "DEBOUNCE_MS = 0 — фільтра фактично немає: кожен «стрибок» приймається." :
        S.deb <= S.bounce ? "DEBOUNCE_MS не більший за дребезг — між стрибками може пройти достатньо часу, і фільтр пропустить зайве. Бери 20–50 мс." :
          "Жовте вікно — DEBOUNCE_MS після останньої зміни сигналу. Новий стан приймається, лише коли сигнал не змінювався все вікно. Ціна — затримка реакції ≈ " + S.deb + " мс.";
      prevB.disabled = cur < 0;
      nextB.disabled = cur >= sim.ev.length - 1;
    }
    render();
  });
})();
