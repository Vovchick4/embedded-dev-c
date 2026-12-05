/* Урок 5. Логічні операції: &&, ||, ! і скорочене обчислення. */
(function () {
  "use strict";
  var h = EDC.h;

  var CSS =
    ".wid-logic-truth .lt-ctrl{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px 18px;margin:6px 0 12px}" +
    ".wid-logic-truth .lt-ctrl label{display:flex;flex-direction:column;gap:2px;font-size:14px}" +
    ".wid-logic-truth .lt-ctrl b{font-family:var(--mono)}" +
    ".wid-logic-truth .lt-expr{background:var(--code-bg);border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin:8px 0;overflow-x:auto}" +
    ".wid-logic-truth .lt-line{display:flex;flex-wrap:wrap;align-items:flex-start;gap:4px 6px;font:14px/1.4 var(--mono)}" +
    ".wid-logic-truth .lt-t{display:inline-flex;flex-direction:column;align-items:center;padding:2px 6px;border-radius:6px;border:1px solid var(--line);background:var(--surface)}" +
    ".wid-logic-truth .lt-t small{font:11px var(--font);margin-top:1px}" +
    ".wid-logic-truth .lt-t.v1{background:var(--good-soft);border-color:var(--good)}" +
    ".wid-logic-truth .lt-t.v1 small{color:var(--good);font-weight:700}" +
    ".wid-logic-truth .lt-t.v0{background:var(--bad-soft);border-color:var(--bad)}" +
    ".wid-logic-truth .lt-t.v0 small{color:var(--bad);font-weight:700}" +
    ".wid-logic-truth .lt-t.lt-skip{opacity:.55;border-style:dashed}" +
    ".wid-logic-truth .lt-t.lt-skip span{text-decoration:line-through}" +
    ".wid-logic-truth .lt-t.lt-skip small{color:var(--muted)}" +
    ".wid-logic-truth .lt-op{padding-top:3px;color:var(--accent-text);font-weight:700}" +
    ".wid-logic-truth .lt-res{padding-top:3px;font-weight:700}" +
    ".wid-logic-truth .lt-why{font-size:14px;margin:6px 0 0;color:var(--text)}" +
    ".wid-logic-truth table{display:table;width:auto;font:14px var(--mono);margin:6px 0}" +
    ".wid-logic-truth td,.wid-logic-truth th{padding:4px 10px;text-align:center}" +
    ".wid-logic-truth tr.cur td{background:var(--accent-soft);font-weight:700}" +
    ".wid-logic-truth td.sk{color:var(--muted);font:12px var(--font)}" +
    ".wid-logic-truth .lt-wrap{overflow-x:auto}" +
    "@media (max-width:480px){.wid-logic-truth table{font-size:12px}.wid-logic-truth td,.wid-logic-truth th{padding:3px 5px}}";

  function mark(v, extra) { return "lt-t " + (v === null ? "lt-skip" : v ? "v1" : "v0") + (extra ? " " + extra : ""); }

  EDC.register("logic-truth", "&&, || і ! на передпольотній перевірці", function (body) {
    var wrap = h("div", { class: "wid-logic-truth" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("logic-truth", { battery: 45, satellites: 9, armed: true, count: 0 });
    var s = st.get();

    wrap.appendChild(h("p", { class: "w-hint" },
      "Рухай повзунки і перемикай armed. Зелене — 1 (істина), червоне — 0 (хиба), сіре перекреслене — " +
      "ця частина взагалі НЕ обчислюється (скорочене обчислення)."));

    var bat = h("input", { type: "range", min: 0, max: 100, value: s.battery, id: "lt-bat" });
    var sat = h("input", { type: "range", min: 0, max: 15, value: s.satellites, id: "lt-sat" });
    var arm = h("input", { type: "checkbox", id: "lt-arm" });
    arm.checked = !!s.armed;
    var batV = h("b"), satV = h("b"), armV = h("b");
    wrap.appendChild(h("div", { class: "lt-ctrl" },
      h("label", { for: "lt-bat" }, h("span", null, "заряд батареї: ", batV), bat),
      h("label", { for: "lt-sat" }, h("span", null, "супутників GPS: ", satV), sat),
      h("label", { for: "lt-arm", style: "flex-direction:row;align-items:center;gap:8px" }, arm, h("span", null, "мотори заармлені: ", armV))));

    var exprBox = h("div");
    wrap.appendChild(exprBox);

    // Вирази: тип оператора (&& чи ||) і список доданків {code, value(state)}
    var EXPRS = [
      { op: "&&", note: "можна злітати (як у прикладі уроку: armed && gps_ok && battery >= 30)",
        terms: [
          { c: "armed", v: function (q) { return q.armed ? 1 : 0; } },
          { c: "satellites >= 6", v: function (q) { return q.satellites >= 6 ? 1 : 0; } },
          { c: "battery >= 30", v: function (q) { return q.battery >= 30 ? 1 : 0; } }] },
      { op: "||", note: "попередження (у прикладі: !gps_ok || battery < 30)",
        terms: [
          { c: "satellites < 6", v: function (q) { return q.satellites < 6 ? 1 : 0; } },
          { c: "battery < 30", v: function (q) { return q.battery < 30 ? 1 : 0; } }] },
      { op: "||", note: "мотори можна не вмикати: не заармлено або критичний заряд",
        terms: [
          { c: "!armed", inner: "armed", v: function (q) { return q.armed ? 0 : 1; } },
          { c: "battery < 15", v: function (q) { return q.battery < 15 ? 1 : 0; } }] }
    ];

    var tableBox = h("div", { class: "lt-wrap" });
    var divBox = h("div");

    function evalExpr(e, q) {
      var vals = [], res = e.op === "&&" ? 1 : 0, stop = -1;
      e.terms.forEach(function (t, i) {
        if (stop >= 0) { vals.push(null); return; }
        var v = t.v(q);
        vals.push(v);
        if (e.op === "&&" && !v) { res = 0; stop = i; }
        if (e.op === "||" && v) { res = 1; stop = i; }
      });
      if (stop < 0) res = e.op === "&&" ? 1 : 0;
      return { vals: vals, res: res, stop: stop };
    }

    function renderExpr(e, q) {
      var r = evalExpr(e, q);
      var line = h("div", { class: "lt-line" }, h("span", { class: "lt-op", style: "color:var(--text);font-weight:400" }, "("));
      e.terms.forEach(function (t, i) {
        if (i) line.appendChild(h("span", { class: "lt-op" }, e.op));
        var v = r.vals[i];
        var label = v === null ? "не обчислюється" : String(v);
        if (t.inner && v !== null) label = "armed=" + (q.armed ? 1 : 0) + " → " + v;
        line.appendChild(h("span", { class: mark(v) }, h("span", null, t.c), h("small", null, label)));
      });
      line.appendChild(h("span", { class: "lt-op", style: "color:var(--text);font-weight:400" }, ")"));
      line.appendChild(h("span", { class: "lt-res " + (r.res ? "w-ok" : "w-bad") }, "→ " + r.res + (r.res ? " (істина)" : " (хиба)")));
      var why;
      if (r.stop >= 0 && r.stop < e.terms.length - 1) {
        var skipped = e.terms.slice(r.stop + 1).map(function (t) { return t.c; }).join(", ");
        why = e.op === "&&"
          ? "&& зустрів 0 у «" + e.terms[r.stop].c + "» — результат уже точно 0, тому " + skipped + " не перевіряється."
          : "|| зустрів 1 у «" + e.terms[r.stop].c + "» — результат уже точно 1, тому " + skipped + " не перевіряється.";
      } else {
        why = e.op === "&&" ? "Обчислено всі частини: " + (r.res ? "усі істинні." : "лише остання дала 0.")
          : "Обчислено всі частини: " + (r.res ? "лише остання дала 1." : "жодна не істинна.");
      }
      return h("div", { class: "lt-expr" },
        h("div", { class: "w-hint", style: "margin:0 0 6px" }, "// " + e.note),
        line, h("p", { class: "lt-why" }, why));
    }

    function renderTable(q) {
      // a = armed, b = satellites >= 6 — з першого виразу
      var a = q.armed ? 1 : 0, b = q.satellites >= 6 ? 1 : 0;
      var rows = [[0, 0], [0, 1], [1, 0], [1, 1]];
      var tb = h("tbody");
      rows.forEach(function (rw) {
        var cur = rw[0] === a && rw[1] === b;
        tb.appendChild(h("tr", { class: cur ? "cur" : null },
          h("td", null, String(rw[0])), h("td", null, String(rw[1])),
          h("td", null, String(rw[0] && rw[1])),
          h("td", { class: rw[0] ? "" : "sk" }, rw[0] ? "так" : "ні, a = 0"),
          h("td", null, String(rw[0] || rw[1])),
          h("td", { class: rw[0] ? "sk" : "" }, rw[0] ? "ні, a = 1" : "так")));
      });
      tableBox.innerHTML = "";
      tableBox.appendChild(h("p", { class: "w-hint", style: "margin:12px 0 0" },
        "Таблиця істинності. Тут a = armed, b = satellites >= 6; підсвічено рядок для поточних значень. Колонка «b?» — чи обчислюється b взагалі."));
      tableBox.appendChild(h("table", null,
        h("thead", null, h("tr", null, h("th", null, "a"), h("th", null, "b"), h("th", null, "a && b"),
          h("th", null, "b?"), h("th", null, "a || b"), h("th", null, "b?"))), tb));
    }

    // Захист від ділення на нуль
    var cnt = h("input", { type: "range", min: 0, max: 5, value: s.count, id: "lt-cnt" });
    var cntV = h("b");
    var divOut = h("div");
    divBox.appendChild(h("p", { class: "w-hint", style: "margin:14px 0 4px" },
      "Навіщо це: скорочене обчислення захищає від ділення на нуль. sum = 50, зміни count:"));
    divBox.appendChild(h("label", { for: "lt-cnt", style: "display:flex;gap:10px;align-items:center;font-size:14px" },
      h("span", null, "count: ", cntV), cnt));
    divBox.appendChild(divOut);

    function renderDiv(q) {
      var c = q.count, pos = c > 0 ? 1 : 0, quot = c ? (50 / c | 0) : 0, big = quot > 10 ? 1 : 0;
      var good = h("div", { class: "lt-line" },
        h("span", { class: mark(pos) }, h("span", null, "count > 0"), h("small", null, String(pos))),
        h("span", { class: "lt-op" }, "&&"),
        h("span", { class: mark(pos ? big : null) },
          h("span", null, "sum / count > 10"), h("small", null, pos ? quot + " > 10 → " + big : "не обчислюється")),
        h("span", { class: "lt-res w-ok" }, "безпечно"));
      var second = c === 0 ? h("span", { class: "lt-t lt-skip" }, h("span", null, "count > 0"), h("small", null, "не дійде"))
        : h("span", { class: mark(big ? 1 : null) }, h("span", null, "count > 0"), h("small", null, big ? "1" : "не обчислюється"));
      var bad = h("div", { class: "lt-line" },
        h("span", { class: c === 0 ? "lt-t v0" : mark(big) },
          h("span", null, "sum / count > 10"), h("small", null, c === 0 ? "50 / 0 !!!" : quot + " > 10 → " + big)),
        h("span", { class: "lt-op" }, "&&"), second,
        c === 0 ? h("span", { class: "lt-res w-bad lt-ub" }, "ділення на 0 — UB (на x86 програма зазвичай падає: SIGFPE)")
          : h("span", { class: "lt-res w-ok" }, "поки count ≠ 0 — працює"));
      divOut.innerHTML = "";
      divOut.appendChild(h("div", { class: "lt-expr" }, h("div", { class: "w-hint", style: "margin:0 0 6px" }, "// правильний порядок"), good));
      divOut.appendChild(h("div", { class: "lt-expr" }, h("div", { class: "w-hint", style: "margin:0 0 6px" }, "// неправильний порядок"), bad));
    }

    function update() {
      var q = { battery: +bat.value, satellites: +sat.value, armed: arm.checked, count: +cnt.value };
      batV.textContent = q.battery + "%";
      satV.textContent = String(q.satellites);
      armV.textContent = q.armed ? "true (1)" : "false (0)";
      cntV.textContent = String(q.count);
      exprBox.innerHTML = "";
      EXPRS.forEach(function (e) { exprBox.appendChild(renderExpr(e, q)); });
      renderTable(q);
      renderDiv(q);
      st.set(q);
    }

    [bat, sat, cnt].forEach(function (el) { el.addEventListener("input", update); });
    arm.addEventListener("change", update);
    wrap.appendChild(tableBox);
    wrap.appendChild(h("p", { class: "w-hint" },
      "Пріоритет: ! сильніший за &&, а && сильніший за ||. Змішуєш && і || — став дужки: (a && b) || c."));
    wrap.appendChild(divBox);
    update();
  });
})();
