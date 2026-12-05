/* Урок 6. Вкладені цикли: обхід карти зон row/col, порядок циклів, підрахунок проходів. */
(function () {
  "use strict";
  var h = EDC.h;

  var CSS =
    ".wid-nested-grid .ng-box{overflow-x:auto;padding:4px 0}" +
    ".wid-nested-grid .ng-grid{display:inline-grid;gap:3px;font:12px var(--mono)}" +
    ".wid-nested-grid .ng-h{color:var(--muted);text-align:center;align-self:center;font-size:11px}" +
    ".wid-nested-grid .ng-c{width:34px;height:34px;border:1px solid var(--line);border-radius:6px;background:var(--bg);display:flex;align-items:center;justify-content:center;color:var(--muted)}" +
    ".wid-nested-grid .ng-c.done{background:var(--good-soft);border-color:var(--good);color:var(--good)}" +
    ".wid-nested-grid .ng-c.line{border-color:var(--accent);border-width:2px}" +
    ".wid-nested-grid .ng-c.now{background:var(--accent);border-color:var(--accent);color:var(--surface);font-weight:700}" +
    ".wid-nested-grid .ng-stats{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}" +
    ".wid-nested-grid .ng-s{font:14px var(--mono);border:1px solid var(--line);border-radius:8px;padding:6px 12px;background:var(--bg)}" +
    ".wid-nested-grid .ng-s small{display:block;font:11px var(--font);color:var(--muted)}" +
    ".wid-nested-grid .ng-grid2{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;align-items:start}" +
    "@media (max-width:760px){.wid-nested-grid .ng-grid2{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-nested-grid .w-term{min-height:100px;max-height:200px;font-size:12px}" +
    ".wid-nested-grid .ng-note{color:var(--muted);white-space:pre}" +
    ".wid-nested-grid select{font:14px var(--mono);padding:4px 6px;border:1px solid var(--line);border-radius:6px;background:var(--bg);color:var(--text)}";

  EDC.register("nested-grid", "вкладені цикли по карті зон", function (body) {
    var wrap = h("div", { class: "wid-nested-grid" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("nested-grid", { rows: 5, cols: 8, order: "row" });
    var cfg = st.get();

    wrap.appendChild(h("p", { class: "w-hint" },
      "Дрон обстежує карту зон рядок за рядком. Натисни «Старт» або «Крок»: числа в клітинках — порядок проходу тіла. " +
      "Зверни увагу, що внутрішній цикл проходить повністю на кожному кроці зовнішнього. Перемкни порядок циклів."));

    function sel(id, from, to, val) {
      var s = h("select", { id: id });
      for (var k = from; k <= to; k++) s.appendChild(h("option", { value: String(k) }, String(k)));
      s.value = String(val);
      return s;
    }
    var rowsSel = sel("ng-rows", 1, 5, cfg.rows), colsSel = sel("ng-cols", 1, 8, cfg.cols);
    var orderSel = h("select", { id: "ng-order" },
      h("option", { value: "row" }, "зовні row, всередині col"),
      h("option", { value: "col" }, "зовні col, всередині row"));
    orderSel.value = cfg.order;
    wrap.appendChild(h("div", { class: "w-row", style: "font-size:14px" },
      h("label", { for: "ng-rows" }, "ROWS:"), rowsSel, h("label", { for: "ng-cols" }, "COLS:"), colsSel,
      h("label", { for: "ng-order" }, "порядок:"), orderSel));

    var bPlay = h("button", { type: "button", class: "btn primary" }, "Старт");
    var bStep = h("button", { type: "button", class: "btn" }, "Крок");
    var bEnd = h("button", { type: "button", class: "btn" }, "До кінця");
    var bReset = h("button", { type: "button", class: "btn" }, "Скинути");
    wrap.appendChild(h("div", { class: "w-row" }, bPlay, bStep, bEnd, bReset));

    var gridBox = h("div", { class: "ng-box" });
    var stats = h("div", { class: "ng-stats", "aria-live": "polite" });
    var code = h("div", { class: "w-code", "aria-label": "Код на C" });
    var term = h("div", { class: "w-term" });
    var expl = h("p", { style: "font-size:14px;margin:8px 0" });
    wrap.appendChild(h("div", { class: "ng-grid2" },
      h("div", null, gridBox, stats),
      h("div", null, code, h("div", { class: "w-hint", style: "margin:8px 0 4px" }, "Вивід програми:"), term)));
    wrap.appendChild(expl);

    var R, C, order, seq, pos, cells, timer = null, outText;

    function build() {
      stop();
      R = +rowsSel.value; C = +colsSel.value; order = orderSel.value;
      st.set({ rows: R, cols: C, order: order });
      seq = [];
      if (order === "row") { for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) seq.push([r, c]); }
      else { for (c = 0; c < C; c++) for (r = 0; r < R; r++) seq.push([r, c]); }
      pos = 0; outText = "";
      gridBox.innerHTML = "";
      var g = h("div", { class: "ng-grid", style: "grid-template-columns:auto repeat(" + C + ",34px)" });
      g.appendChild(h("span", { class: "ng-h", title: "рядок \\ стовпець" }, "row\\col"));
      for (c = 0; c < C; c++) g.appendChild(h("span", { class: "ng-h" }, String(c)));
      cells = [];
      for (r = 0; r < R; r++) {
        g.appendChild(h("span", { class: "ng-h", style: "padding-right:4px" }, String(r)));
        cells.push([]);
        for (c = 0; c < C; c++) {
          var cell = h("div", { class: "ng-c", "data-r": r, "data-c": c, title: "зона (" + r + "," + c + ")" }, "");
          cells[r].push(cell); g.appendChild(cell);
        }
      }
      gridBox.appendChild(g);
      render();
    }

    function outer() { return order === "row" ? "row" : "col"; }
    function inner() { return order === "row" ? "col" : "row"; }
    function nOuter() { return order === "row" ? R : C; }
    function nInner() { return order === "row" ? C : R; }

    function advance() {
      if (pos >= seq.length) return false;
      var rc = seq[pos];
      outText += "(" + rc[0] + "," + rc[1] + ") ";
      pos++;
      if (pos % nInner() === 0) outText += "\n";
      return true;
    }

    function render() {
      var cur = pos > 0 ? seq[pos - 1] : null;
      for (var r = 0; r < R; r++) for (var c = 0; c < C; c++) {
        var el = cells[r][c];
        var idx = order === "row" ? r * C + c : c * R + r;
        var visited = idx < pos;
        var onLine = cur && (order === "row" ? r === cur[0] : c === cur[1]);
        el.className = "ng-c" + (visited ? " done" : "") + (onLine ? " line" : "") + (cur && cur[0] === r && cur[1] === c ? " now" : "");
        el.textContent = visited ? String(idx + 1) : "";
      }
      var total = R * C;
      var oVal = cur ? (order === "row" ? cur[0] : cur[1]) : null;
      var iVal = cur ? (order === "row" ? cur[1] : cur[0]) : null;
      var outerDone = Math.ceil(pos / nInner());
      stats.innerHTML = "";
      function s(lbl, val, key) { stats.appendChild(h("div", { class: "ng-s", "data-k": key }, h("small", null, lbl), val)); }
      s("зовнішній " + outer(), cur ? String(oVal) : "—", "outer");
      s("внутрішній " + inner(), cur ? String(iVal) : "—", "inner");
      s("проходів тіла", pos + " з " + total, "count");
      s("операцій", R + " × " + C + " = " + total, "total");

      var OUT = outer(), IN = inner(), NO = order === "row" ? "ROWS" : "COLS", NI = order === "row" ? "COLS" : "ROWS";
      var lines = [
        "for (int " + OUT + " = 0; " + OUT + " < " + NO + "; " + OUT + "++) {",
        "    for (int " + IN + " = 0; " + IN + " < " + NI + "; " + IN + "++) {",
        "        printf(\"(%d,%d) \", row, col);",
        "    }",
        "    printf(\"\\n\");",
        "}"
      ];
      var notes = ["", "", "", "", "", ""];
      if (cur) {
        notes[0] = "  // " + OUT + " = " + oVal + "  (крок " + (oVal + 1) + " з " + nOuter() + ")";
        notes[1] = "  // " + IN + " = " + iVal;
        notes[2] = "  // (" + cur[0] + "," + cur[1] + ")";
      }
      code.innerHTML = "";
      lines.forEach(function (t, k) {
        var cls = "ln" + (cur && k <= 2 ? (k === 2 ? " cur" : " hit") : "");
        code.appendChild(h("span", { class: cls }, t, notes[k] ? h("span", { class: "ng-note" }, notes[k]) : null));
      });
      term.textContent = outText;
      term.scrollTop = term.scrollHeight;

      if (!cur) {
        expl.textContent = "Зовнішній цикл (" + OUT + ") зробить " + nOuter() + " крок(и), і на КОЖНОМУ внутрішній (" + IN +
          ") пройде всі " + nInner() + " значень: разом " + nOuter() + " × " + nInner() + " = " + total + " проходів тіла.";
      } else if (pos === total) {
        expl.textContent = "Готово: " + total + " проходів тіла (" + R + " × " + C + "). Для сітки 1000 × 1000 це вже мільйон, " +
          "а три вкладені цикли по 1000 — мільярд: на МК 180 МГц це секунди. " +
          (order === "row" ? "Перемкни порядок — клітинки ті самі, але обхід піде стовпцями." : "Порядок інший (стовпцями), але кількість проходів та сама.");
      } else {
        expl.textContent = "Зовнішній " + OUT + " = " + oVal + " стоїть на місці, поки внутрішній " + IN + " проходить 0.." + (nInner() - 1) +
          ". Виконано зовнішніх кроків: " + outerDone + " з " + nOuter() + ".";
      }
      bPlay.textContent = timer ? "Пауза" : (pos === 0 ? "Старт" : "Продовжити");
      bPlay.setAttribute("aria-pressed", timer ? "true" : "false");
      bPlay.disabled = bStep.disabled = bEnd.disabled = pos >= total;
    }

    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    bPlay.addEventListener("click", function () {
      if (timer) { stop(); render(); return; }
      var delay = Math.max(90, Math.min(300, 6000 / (R * C)));
      timer = setInterval(function () {
        if (!advance()) { stop(); }
        if (pos >= seq.length) stop();
        render();
      }, delay);
      render();
    });
    bStep.addEventListener("click", function () { stop(); advance(); render(); });
    bEnd.addEventListener("click", function () { stop(); while (advance()) { /* до кінця */ } render(); });
    bReset.addEventListener("click", build);
    [rowsSel, colsSel, orderSel].forEach(function (el) { el.addEventListener("change", build); });
    build();
  });
})();
