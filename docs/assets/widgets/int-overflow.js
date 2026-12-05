/* Віджет уроку 4: цілі типи stdint.h, переповнення, біти, MAVLink seq. */
(function () {
  "use strict";
  var h = EDC.h;

  var TYPES = {
    uint8_t: { bits: 8, signed: false, fmt: "\"%u\\n\", (unsigned)x", max: "UINT8_MAX" },
    int8_t: { bits: 8, signed: true, fmt: "\"%d\\n\", x", max: "INT8_MAX" },
    uint16_t: { bits: 16, signed: false, fmt: "\"%u\\n\", (unsigned)x", max: "UINT16_MAX" },
    int16_t: { bits: 16, signed: true, fmt: "\"%d\\n\", x", max: "INT16_MAX" },
    uint32_t: { bits: 32, signed: false, fmt: "\"%\" PRIu32 \"\\n\", x", max: "UINT32_MAX" },
    int32_t: { bits: 32, signed: true, fmt: "\"%\" PRId32 \"\\n\", x", max: "INT32_MAX" }
  };
  var OPS = [
    { id: "dec", label: "−1", c: "x = x - 1;", f: function (v) { return v - 1; } },
    { id: "inc", label: "+1", c: "x = x + 1;", f: function (v) { return v + 1; } },
    { id: "add10", label: "+10", c: "x = x + 10;", f: function (v) { return v + 10; } },
    { id: "mul2", label: "×2", c: "x = x * 2;", f: function (v) { return v * 2; } }
  ];

  function range(T) {
    var m = Math.pow(2, T.bits);
    return T.signed ? [-m / 2, m / 2 - 1] : [0, m - 1];
  }
  function wrap(T, raw) {
    var m = Math.pow(2, T.bits);
    var r = ((raw % m) + m) % m;
    if (T.signed && r >= m / 2) r -= m;
    return r;
  }
  function pattern(T, v) { return v < 0 ? v + Math.pow(2, T.bits) : v; }
  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " "); }
  function hex(T, v) { return "0x" + ("00000000" + pattern(T, v).toString(16).toUpperCase()).slice(-T.bits / 4); }
  function bin(T, v) { return ("00000000000000000000000000000000" + pattern(T, v).toString(2)).slice(-T.bits); }

  EDC.register("int-overflow", "цілі типи і переповнення", function (body) {
    body.classList.add("wid-int-overflow");
    body.appendChild(h("style", null,
      ".wid-int-overflow .io-val{font:700 28px var(--mono);margin:6px 0}" +
      ".wid-int-overflow .io-bits{gap:6px}" +
      ".wid-int-overflow .io-byte{display:flex;gap:2px}" +
      ".wid-int-overflow .io-bits .w-cell{min-width:20px;padding:3px 0}" +
      ".wid-int-overflow .io-bits.big .w-cell{min-width:30px;padding:5px 0;font-size:15px}" +
      ".wid-int-overflow .io-types .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-int-overflow .io-ops .btn{min-width:52px;font-weight:600}" +
      ".wid-int-overflow .io-box{padding:10px 12px;border-radius:10px;margin:8px 0}" +
      ".wid-int-overflow .io-box.ok{background:var(--good-soft)}" +
      ".wid-int-overflow .io-box.wrap{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
      ".wid-int-overflow .io-box.ub{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      ".wid-int-overflow .io-term{min-height:0;padding:8px 12px}" +
      ".wid-int-overflow .io-log{font-family:var(--mono);font-size:13px;color:var(--muted);overflow-x:auto;white-space:nowrap}"));

    var st = EDC.store("int-overflow", { type: "uint8_t", v: 250, log: [] });
    var S = st.get();
    var type = TYPES[S.type] ? S.type : "uint8_t";
    var v = typeof S.v === "number" ? S.v : 250;
    var log = Array.isArray(S.log) ? S.log : [];
    var last = null; // { before, raw, op }

    body.appendChild(h("p", { class: "w-hint" },
      "Обери тип і натискай кнопки. Дивись на біти: коли значення виходить за межі типу, старші біти відкидаються. " +
      "Кнопка «MAVLink» покаже лічильник пакетів 254 → 255 → 0."));

    var typesBox = h("div", { class: "w-row io-types", role: "group", "aria-label": "Тип змінної" });
    var typeBtns = Object.keys(TYPES).map(function (k) {
      var b = h("button", { type: "button", class: "btn", "data-type": k, onclick: function () {
        type = k; var r = range(TYPES[k]); v = Math.min(r[1], Math.max(r[0], v)); last = null; log = [v]; render();
      } }, k);
      typesBox.appendChild(b);
      return b;
    });
    body.appendChild(typesBox);

    var valEl = h("div", { class: "io-val", "aria-live": "polite" });
    var info = h("div", { class: "w-hint" });
    var bits = h("div", { class: "w-cells io-bits", role: "img" });
    body.appendChild(valEl);
    body.appendChild(info);
    body.appendChild(h("div", { style: "overflow-x:auto;padding:2px 0" }, bits));

    var ops = h("div", { class: "w-row io-ops" });
    OPS.forEach(function (o) {
      ops.appendChild(h("button", { type: "button", class: "btn primary", "data-op": o.id, "aria-label": o.c, onclick: function () {
        var raw = o.f(v);
        last = { before: v, raw: raw, op: o };
        v = wrap(TYPES[type], raw);
        log.push(v); if (log.length > 8) log.shift();
        render();
      } }, o.label));
    });
    ops.appendChild(h("button", { type: "button", class: "btn", "data-op": "mav", onclick: function () {
      type = "uint8_t"; v = 254; last = null; log = [254]; render();
    } }, "MAVLink: seq = 254"));
    body.appendChild(ops);

    var setInp = h("input", { type: "text", inputmode: "numeric", id: "io-set", style: "width:140px", autocomplete: "off" });
    var setBtn = h("button", { type: "button", class: "btn", onclick: doSet }, "Записати");
    setInp.addEventListener("keydown", function (e) { if (e.key === "Enter") doSet(); });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "io-set" }, "x = (тип)"), setInp, setBtn));

    var box = h("div", { class: "io-box" });
    var code = h("div", { class: "w-code" });
    var term = h("div", { class: "w-term io-term" });
    var logEl = h("div", { class: "io-log" });
    body.appendChild(box);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Код C"));
    body.appendChild(code);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Вивід printf"));
    body.appendChild(term);
    body.appendChild(logEl);

    function doSet() {
      var s = setInp.value.trim().replace(/\s/g, "");
      if (!/^[+-]?\d{1,12}$/.test(s)) { setInp.setAttribute("aria-invalid", "true"); return; }
      setInp.setAttribute("aria-invalid", "false");
      var raw = parseInt(s, 10);
      last = { before: null, raw: raw, op: { c: "x = (" + type + ")" + raw + ";", set: true } };
      v = wrap(TYPES[type], raw);
      log.push(v); if (log.length > 8) log.shift();
      render();
    }

    function render() {
      var T = TYPES[type], r = range(T);
      st.set({ type: type, v: v, log: log });
      typeBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-type") === type ? "true" : "false"); });
      valEl.textContent = "x = " + num(v);
      info.textContent = type + ": " + T.bits + " біт, " + (T.bits / 8) + " байт(и), діапазон " + num(r[0]) + " .. " + num(r[1]) +
        " (" + (T.signed ? "INT" + T.bits + "_MIN .. " : "0 .. ") + T.max + ") · hex " + hex(T, v);

      var b = bin(T, v);
      bits.textContent = "";
      bits.setAttribute("aria-label", "Біти: " + b);
      bits.classList.toggle("big", T.bits <= 16);
      for (var byte = 0; byte < T.bits / 8; byte++) {
        var g = h("div", { class: "io-byte" });
        for (var i = byte * 8; i < byte * 8 + 8; i++) {
          var bitNo = T.bits - 1 - i;
          var cls = "w-cell" + (b.charAt(i) === "1" ? (T.signed && bitNo === T.bits - 1 ? " over" : " on") : "");
          g.appendChild(h("span", { class: cls, title: "біт " + bitNo }, b.charAt(i), h("small", null, String(bitNo))));
        }
        bits.appendChild(g);
      }

      var over = last && (last.raw < r[0] || last.raw > r[1]);
      box.textContent = "";
      if (!last) {
        box.className = "io-box ok";
        box.appendChild(document.createTextNode(T.signed ? "Старший біт (червоний, коли 1) у знакового типу означає мінус — це доповнювальний код."
          : "Натисни кнопку операції. Для беззнакових типів вихід за межі — «по колу» за модулем 2^" + T.bits + "."));
        if (type === "uint8_t" && v >= 250) box.appendChild(h("div", { style: "margin-top:6px" },
          "MAVLink: кожен пакет має поле seq типу uint8_t. Після 255 іде 0 — це нормально, приймач рахує втрачені пакети як (uint8_t)(seq − попередній − 1)."));
      } else if (!over) {
        box.className = "io-box ok";
        box.appendChild(h("span", { class: "w-ok" }, "Без переповнення: " + num(last.raw) + " влазить у " + type + "."));
      } else if (!T.signed) {
        box.className = "io-box wrap";
        box.appendChild(h("b", null, "Переповнення «по колу» — визначена поведінка. "));
        box.appendChild(document.createTextNode("Математично вийшло " + num(last.raw) + ", а в " + type + " влазить лише " + num(r[0]) + ".." + num(r[1]) +
          ". Береться остача за модулем 2^" + T.bits + " = " + num(r[1] + 1) + ": " + num(last.raw) + " → " + num(v) + ". " +
          (T.bits < 32 && !last.op.set ? "(Сама операція рахується в int — у C малі типи спершу розширюються до int, — а при записі назад у " + type + " зайві біти відкидаються.)" : "")));
        if (type === "uint8_t" && v === 0 && last.raw === 256) box.appendChild(h("div", { style: "margin-top:6px" },
          "Саме так працює лічильник MAVLink: seq 255 → 0. Приймач бачить, що після 255 прийшов 0, і (uint8_t)(0 − 255 − 1) = 0 → жоден пакет не втрачено."));
      } else if (T.bits < 32) {
        box.className = "io-box wrap";
        box.appendChild(h("b", null, "Вихід за межі " + type + " — результат залежить від компілятора. "));
        box.appendChild(document.createTextNode((last.op.set ? "Перетворення " + num(last.raw) + " у " + type : "Строго кажучи, вираз рахується в int (" + num(last.raw) +
          " — переповнення int немає), а потім записується в " + type) + ". Запис значення, яке не влазить у знаковий тип, — implementation-defined " +
          "(визначає реалізація): gcc і clang відкидають старші біти → " + num(v) + ". Це не гарантія мови, покладатися не можна. " +
          "А з int32_t (тобто int) таке ж переповнення — вже невизначена поведінка (UB)."));
      } else {
        box.className = "io-box ub";
        box.appendChild(h("b", { class: "w-bad" }, "⚠ Невизначена поведінка (UB) у C! "));
        box.appendChild(document.createTextNode(last.op.set ? "Перетворення " + num(last.raw) + " у int32_t — implementation-defined, gcc дає " + num(v) + ". Але переповнення в арифметиці int32_t — це UB." :
          "Переповнення знакового int32_t (це int на ПК і STM32) заборонене стандартом. Математично вийшло " + num(last.raw) +
          ". На практиці без оптимізації зазвичай буде wraparound → " + num(v) + ", але компілятор має право вважати, що переповнення " +
          "не буває, і, наприклад, викинути твою перевірку. Покладатися не можна. Ловить санітайзер -fsanitize=undefined (урок 11)."));
      }

      code.textContent = "";
      var lines = ["#include <stdio.h>", "#include <stdint.h>"];
      if (T.bits === 32) lines.push("#include <inttypes.h>   // PRIu32 / PRId32");
      lines.push("");
      if (last && !last.op.set) {
        lines.push(type + " x = " + last.before + ";");
        lines.push(last.op.c + (over ? (T.signed && T.bits === 32 ? "   // UB! зазвичай " + v : "   // " + num(last.raw) + " не влазить → " + v) : "   // " + v));
      } else if (last) {
        lines.push(type + " x = (" + type + ")" + last.raw + ";" + (over ? "   // не влазить → " + v : ""));
      } else {
        lines.push(type + " x = " + v + ";");
      }
      lines.push("printf(" + T.fmt + ");");
      lines.forEach(function (l, i) {
        code.appendChild(h("span", { class: "ln" + (last && i === lines.length - 2 ? (over ? " hit" : " cur") : "") }, l || " "));
      });
      term.textContent = (T.signed && T.bits === 32 && over && !last.op.set) ? v + "      (не гарантовано: UB)" : String(v);
      logEl.textContent = log.length > 1 ? "Історія: " + log.join(" → ") : "";
    }
    if (!log.length) log = [v];
    render();
  });
})();
