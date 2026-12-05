/* Віджет теми 3, урок 12: планувальник FreeRTOS — задачі з уроку (button 4, sensor 3, telemetry 2, blink 1), тік 1 мс, черга. */
(function () {
  "use strict";
  var h = EDC.h;
  var N = 60; // тіків у вікні (1 тік = 1 мс, configTICK_RATE_HZ = 1000)
  var DEF = { pb: 4, ps: 3, pt: 2, pl: 1, cost: 2, period: 20, busy: false, press: 40 };

  function simulate(o) {
    var T = [
      { id: "button", prio: o.pb, state: "b", rem: 0, cost: 3, wait: "sem" },
      { id: "sensor", prio: o.ps, state: "r", rem: o.busy ? Infinity : o.cost, cost: o.cost, lastWake: 0 },
      { id: "telemetry", prio: o.pt, state: "b", rem: 0, cost: 1, wait: "queue", since: 0 },
      { id: "blink", prio: o.pl, state: "r", rem: 1, cost: 1 }
    ];
    var q = 0, sem = false, rr = {}, grid = [], qrow = [], log = [];
    for (var t = 0; t < N; t++) {
      var ev = [];
      if (o.press === t) { sem = true; ev.push("B1: ISR → xSemaphoreGiveFromISR()"); }
      T.forEach(function (k) {
        if (k.state !== "b") return;
        if (k.wait === "delay" && k.wake <= t) { k.state = "r"; k.rem = k.cost; ev.push(k.id + ": минув vTaskDelay → Ready"); }
        else if (k.wait === "queue" && q > 0) { q--; k.state = "r"; k.rem = k.cost; ev.push(k.id + ": xQueueReceive отримала відлік → Ready"); }
        else if (k.wait === "queue" && t - k.since >= 100) { k.state = "r"; k.rem = k.cost; k.since = t; ev.push(k.id + ": тайм-аут 100 мс — «немає даних»"); }
        else if (k.wait === "sem" && sem) { sem = false; k.state = "r"; k.rem = k.cost; ev.push(k.id + ": xSemaphoreTake дочекалась → Ready"); }
      });
      var ready = T.filter(function (k) { return k.state === "r"; });
      var run = null;
      if (ready.length) {
        var top = Math.max.apply(null, ready.map(function (k) { return k.prio; }));
        var same = ready.filter(function (k) { return k.prio === top; });
        if (same.length > 1) { var i = ((rr[top] === undefined ? -1 : rr[top]) + 1) % same.length; rr[top] = i; run = same[i]; }
        else run = same[0];
      }
      var col = {};
      T.forEach(function (k) { col[k.id] = k === run ? "R" : k.state; });
      col.idle = run ? "b" : "R";
      if (run) {
        run.rem--;
        if (run.rem <= 0) {
          if (run.id === "sensor") {
            if (q < 16) { q++; ev.push("sensor: xQueueSend (у черзі " + q + ")"); } else ev.push("sensor: черга повна!");
            run.lastWake += o.period;
            if (run.lastWake <= t + 1) { run.rem = run.cost; ev.push("sensor: не встигає за період — одразу знову"); }
            else { run.state = "b"; run.wait = "delay"; run.wake = run.lastWake; ev.push("sensor: vTaskDelayUntil до " + run.lastWake + " мс → Blocked"); }
          } else if (run.id === "telemetry") {
            if (q > 0) { q--; run.rem = run.cost; ev.push("telemetry: у черзі ще є — бере наступний"); }
            else { run.state = "b"; run.wait = "queue"; run.since = t + 1; ev.push("telemetry: черга порожня → Blocked (xQueueReceive)"); }
          } else if (run.id === "blink") {
            run.state = "b"; run.wait = "delay"; run.wake = t + 1 + 250; ev.push("blink: TogglePin, vTaskDelay(250) → Blocked до " + (t + 251) + " мс");
          } else { run.state = "b"; run.wait = "sem"; ev.push("button: звіт надруковано → чекає семафор"); }
        }
      }
      grid.push(col); qrow.push(q); log.push(ev);
    }
    return { grid: grid, q: qrow, log: log };
  }

  EDC.register("t3-rtos-scheduler", "планувальник FreeRTOS: пріоритети, стани, черга", function (body) {
    var P = ".wid-t3-rtos-scheduler";
    body.classList.add("wid-t3-rtos-scheduler");
    body.appendChild(h("style", null,
      P + " .rs-ctl{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:6px 14px;margin:8px 0}" +
      P + " .rs-ctl label{display:flex;flex-direction:column;font-size:13px;color:var(--muted);gap:3px}" +
      P + " select{font:14px var(--mono);padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text)}" +
      P + " input[type=range]{width:100%}" +
      P + " .rs-wrap{overflow-x:auto;margin:8px 0}" +
      P + " table{border-collapse:separate;border-spacing:1px;font:11px var(--mono)}" +
      P + " th{font-weight:600;text-align:left;padding:0 6px 0 0;white-space:nowrap;font-size:12px}" +
      P + " td{width:10px;height:20px;padding:0;border-radius:2px;background:var(--surface-2);text-align:center;color:var(--muted)}" +
      P + " td.R{background:var(--accent)} .wid-t3-rtos-scheduler td.r{background:var(--warn-soft);box-shadow:inset 0 0 0 1px var(--warn)}" +
      P + " td.cur{outline:2px solid var(--text)} .wid-t3-rtos-scheduler td.q{background:none;font-size:10px}" +
      P + " .rs-leg span{display:inline-block;width:12px;height:12px;border-radius:2px;vertical-align:middle;margin:0 4px 0 10px}" +
      P + " .rs-ev{font-size:14px;background:var(--surface-2);border-radius:8px;padding:8px 12px;min-height:3em}" +
      P + " .rs-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .rs-box.warn{background:var(--warn-soft);border-left:3px solid var(--warn)} .wid-t3-rtos-scheduler .rs-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}"));

    var st = EDC.store("t3-rtos-scheduler", DEF);
    var o = {}; Object.keys(DEF).forEach(function (k) { var v = st.get()[k]; o[k] = v === undefined ? DEF[k] : v; });
    var cur = 0;

    body.appendChild(h("p", { class: "w-hint" },
      "Задачі з прикладу уроку 12 на перших 60 мс. Завжди працює ГОТОВА задача з найвищим пріоритетом. Змінюй пріоритети, натисни B1 у потрібний момент, " +
      "зроби sensor «ненажерою» — і подивись, хто що отримує. Повзунок «момент» пояснює кожен тік. Час роботи задач — умовний."));
    var ctl = h("div", { class: "rs-ctl" });
    function prioSel(key, label) {
      var s = h("select", { id: "rs-" + key });
      [1, 2, 3, 4, 5].forEach(function (v) { var op = h("option", { value: v }, String(v)); if (v === o[key]) op.selected = true; s.appendChild(op); });
      s.addEventListener("change", function () { o[key] = +s.value; render(); });
      ctl.appendChild(h("label", { for: "rs-" + key }, label, s));
      return s;
    }
    var sels = [prioSel("pb", "пріоритет button"), prioSel("ps", "пріоритет sensor"), prioSel("pt", "пріоритет telemetry"), prioSel("pl", "пріоритет blink")];
    body.appendChild(ctl);
    var costLab = h("label", { for: "rs-cost" }), costIn = h("input", { type: "range", id: "rs-cost", min: 1, max: 12, value: o.cost });
    var perLab = h("label", { for: "rs-per" }), perIn = h("input", { type: "range", id: "rs-per", min: 5, max: 20, value: o.period });
    var prLab = h("label", { for: "rs-pr" }), prIn = h("input", { type: "range", id: "rs-pr", min: -1, max: 59, value: o.press });
    var busy = h("input", { type: "checkbox", id: "rs-busy" }); busy.checked = o.busy;
    body.appendChild(h("div", null, costLab, costIn));
    body.appendChild(h("div", null, perLab, perIn));
    body.appendChild(h("div", null, prLab, prIn));
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "rs-busy", style: "display:inline-flex;gap:6px;align-items:center" }, busy, "sensor ніколи не спить (без vTaskDelayUntil)"),
      h("button", { type: "button", class: "btn", onclick: function () { Object.keys(DEF).forEach(function (k) { o[k] = DEF[k]; }); sync(); render(); } }, "Як в уроці")));
    costIn.addEventListener("input", function () { o.cost = +costIn.value; render(); });
    perIn.addEventListener("input", function () { o.period = +perIn.value; render(); });
    prIn.addEventListener("input", function () { o.press = +prIn.value; render(); });
    busy.addEventListener("change", function () { o.busy = busy.checked; render(); });
    function sync() { sels.forEach(function (s, i) { s.value = o[["pb", "ps", "pt", "pl"][i]]; }); costIn.value = o.cost; perIn.value = o.period; prIn.value = o.press; busy.checked = o.busy; }

    var wrap = h("div", { class: "rs-wrap" });
    body.appendChild(wrap);
    body.appendChild(h("div", { class: "w-hint rs-leg" }, h("span", { style: "background:var(--accent)" }), "Running", h("span", { style: "background:var(--warn-soft);box-shadow:inset 0 0 0 1px var(--warn)" }), "Ready (чекає процесор)",
      h("span", { style: "background:var(--surface-2)" }), "Blocked (спить / чекає дані)"));
    var tLab = h("label", { for: "rs-t", style: "font-weight:600" }), tIn = h("input", { type: "range", id: "rs-t", min: 0, max: N - 1, value: 0 });
    tIn.addEventListener("input", function () { cur = +tIn.value; render(); });
    body.appendChild(h("div", null, tLab, tIn));
    var evEl = h("div", { class: "rs-ev", "aria-live": "polite" });
    var box = h("div");
    var code = h("div", { class: "w-code" });
    body.appendChild(evEl); body.appendChild(box); body.appendChild(code);

    function render() {
      st.set(o);
      costLab.textContent = "sensor працює (ADC + xQueueSend): " + o.cost + " мс";
      perLab.textContent = "період sensor: vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(" + o.period + "))" + (o.period === 20 ? " — як в уроці" : "");
      prLab.textContent = o.press < 0 ? "Натискання B1: немає" : "Натискання B1 на " + o.press + "-й мс";
      var sim = simulate(o);
      wrap.textContent = "";
      var tb = h("table", { role: "grid", "aria-label": "Діаграма станів задач" });
      var hdr = h("tr", null, h("th", null, "мс"));
      for (var t = 0; t < N; t++) hdr.appendChild(h("td", { class: "q" }, t % 10 === 0 ? String(t) : ""));
      tb.appendChild(hdr);
      var rows = [["button", o.pb], ["sensor", o.ps], ["telemetry", o.pt], ["blink", o.pl], ["idle", 0]];
      rows.forEach(function (r) {
        var tr = h("tr", null, h("th", null, r[0] + " (" + r[1] + ")"));
        for (var t2 = 0; t2 < N; t2++) {
          var c = sim.grid[t2][r[0]];
          tr.appendChild(h("td", { class: c + (t2 === cur ? " cur" : ""), title: t2 + " мс: " + r[0] + " — " + (c === "R" ? "Running" : c === "r" ? "Ready" : "Blocked") }));
        }
        tb.appendChild(tr);
      });
      var qr = h("tr", null, h("th", null, "черга"));
      for (var t3 = 0; t3 < N; t3++) qr.appendChild(h("td", { class: "q" + (t3 === cur ? " cur" : "") }, String(sim.q[t3])));
      tb.appendChild(qr);
      wrap.appendChild(tb);

      var col = sim.grid[cur], runName = Object.keys(col).filter(function (k) { return col[k] === "R"; })[0];
      var rdy = Object.keys(col).filter(function (k) { return col[k] === "r"; });
      tLab.textContent = "Момент: " + cur + " мс";
      evEl.textContent = "";
      evEl.appendChild(h("div", null, h("b", null, "Працює: " + runName), rdy.length ? " · готові, але чекають: " + rdy.join(", ") : "", " · у черзі: " + sim.q[cur]));
      sim.log[cur].forEach(function (e) { evEl.appendChild(h("div", { class: "w-hint" }, "• " + e)); });

      box.textContent = "";
      var cnt = {}; ["button", "sensor", "telemetry", "blink", "idle"].forEach(function (k) { cnt[k] = sim.grid.filter(function (c) { return c[k] === "R"; }).length; });
      if (o.busy) box.appendChild(h("div", { class: "rs-box bad" }, h("b", null, "Голодування (starvation): "),
        "sensor з пріоритетом " + o.ps + " ніколи не спить — задачі з меншим пріоритетом не отримують процесор (telemetry: " + cnt.telemetry + " мс, blink: " + cnt.blink + " мс)." +
        " Важливіша button усе одно витісняє sensor. Кожна задача мусить блокуватися: vTaskDelay, черга, семафор."));
      var pr = [o.pb, o.ps, o.pt, o.pl];
      if (pr.some(function (v, i) { return pr.indexOf(v) !== i; })) box.appendChild(h("div", { class: "rs-box warn" },
        "Є задачі з однаковим пріоритетом: коли обидві готові, FreeRTOS ділить процесор між ними по черзі — кожен тік інша (time slicing)."));
      if (o.press >= 0 && o.pb > o.ps && !box.childNodes.length) box.appendChild(h("div", { class: "rs-box warn" },
        "Натискання B1 будить button через семафор; її пріоритет (" + o.pb + ") найвищий — вона негайно витісняє того, хто працював (preemption)."));
      if (cnt.idle === 0 && !o.busy) box.appendChild(h("div", { class: "rs-box warn" }, "Процесор зайнятий на 100 %: idle не отримала жодного тіку."));
      evEl.appendChild(h("div", { class: "w-hint" }, "За 60 мс: idle " + cnt.idle + " мс, sensor " + cnt.sensor + ", telemetry " + cnt.telemetry + ", button " + cnt.button + ", blink " + cnt.blink + "."));

      code.textContent = "";
      ["xTaskCreate(sensor_task,    \"sensor\",    256, NULL, " + o.ps + ", &g_tasks[0]);", "xTaskCreate(telemetry_task, \"telemetry\", 384, NULL, " + o.pt + ", &g_tasks[1]);",
        "xTaskCreate(button_task,    \"button\",    384, NULL, " + o.pb + ", &g_tasks[2]);", "xTaskCreate(blink_task,     \"blink\",     128, NULL, " + o.pl + ", &g_tasks[3]);",
        "vTaskStartScheduler();   /* керування сюди більше не повернеться */"].forEach(function (l, i) {
        var hit = runName && l.indexOf("\"" + runName + "\"") > 0;
        code.appendChild(h("span", { class: "ln" + (hit ? " cur" : "") + (i === 0 && o.busy ? " hit" : "") }, l));
      });
    }
    render();
  });
})();
