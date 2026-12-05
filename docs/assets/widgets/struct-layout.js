/* Урок 9. struct: розміщення полів у пам'яті, вирівнювання (padding), offsetof і sizeof. */
(function () {
  "use strict";
  var h = EDC.h;

  var CSS =
    ".wid-struct-layout .sl-fields{display:flex;flex-direction:column;gap:6px;margin:8px 0}" +
    ".wid-struct-layout .sl-f{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:6px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface-2)}" +
    ".wid-struct-layout .sl-f select,.wid-struct-layout .sl-f input{font:14px var(--mono)}" +
    ".wid-struct-layout .sl-f input.sl-name{width:9.5em}" +
    ".wid-struct-layout .sl-f input.sl-n{width:4.2em}" +
    ".wid-struct-layout .sl-sw{display:inline-block;width:12px;height:12px;border-radius:3px;border:1px solid var(--line)}" +
    ".wid-struct-layout .sl-f .btn{padding:3px 9px;min-width:34px}" +
    ".wid-struct-layout .sl-mem{overflow-x:auto;margin:10px 0}" +
    ".wid-struct-layout .sl-grid{display:grid;grid-template-columns:3em repeat(8,minmax(26px,1fr));gap:3px;font:12px var(--mono);min-width:280px}" +
    ".wid-struct-layout .sl-grid .sl-addr{color:var(--muted);align-self:center;text-align:right;padding-right:4px}" +
    ".wid-struct-layout .sl-b{border:1px solid var(--line);border-radius:5px;padding:4px 1px;text-align:center;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}" +
    ".wid-struct-layout .sl-b small{display:block;font-size:10px;color:var(--muted)}" +
    ".wid-struct-layout .sl-b.pad{background:repeating-linear-gradient(45deg,var(--surface-2),var(--surface-2) 4px,var(--line) 4px,var(--line) 6px);color:var(--muted)}" +
    ".wid-struct-layout .k0{background:var(--accent-soft);border-color:var(--accent)}" +
    ".wid-struct-layout .k1{background:var(--warn-soft);border-color:var(--warn)}" +
    ".wid-struct-layout .k2{background:var(--good-soft);border-color:var(--good)}" +
    ".wid-struct-layout .k3{background:var(--bad-soft);border-color:var(--bad)}" +
    ".wid-struct-layout .sl-b.first{font-weight:700}" +
    ".wid-struct-layout .sl-sum{font-size:15px;margin:8px 0}" +
    ".wid-struct-layout .sl-sum b{font-family:var(--mono)}" +
    ".wid-struct-layout table{display:table;width:auto;font:13px var(--mono);margin:6px 0}" +
    ".wid-struct-layout td,.wid-struct-layout th{padding:3px 10px;white-space:nowrap}" +
    ".wid-struct-layout .sl-tw{overflow-x:auto}" +
    ".wid-struct-layout .sl-msg{margin:8px 0;padding:8px 12px;border-radius:8px;background:var(--surface-2);font-size:14px}" +
    ".wid-struct-layout .w-code{margin-top:8px}";

  // size і align для x86-64 Linux (System V) і ARM Cortex-M (AAPCS) — для цих типів однакові
  var TYPES = {
    "uint8_t": { size: 1, align: 1 },
    "uint16_t": { size: 2, align: 2 },
    "uint32_t": { size: 4, align: 4 },
    "float": { size: 4, align: 4 },
    "double": { size: 8, align: 8 },
    "char[N]": { size: 1, align: 1, arr: true },
    "GeoPoint": { size: 16, align: 8 },
    "FlightMode": { size: 4, align: 4 }
  };
  var TYPE_NAMES = Object.keys(TYPES);

  var PRESETS = {
    tele: [
      { t: "uint32_t", n: "time_ms" }, { t: "GeoPoint", n: "position" },
      { t: "float", n: "altitude" }, { t: "FlightMode", n: "mode" }
    ],
    bad: [
      { t: "uint8_t", n: "armed" }, { t: "double", n: "lat" }, { t: "uint8_t", n: "gps_fix" },
      { t: "uint32_t", n: "time_ms" }, { t: "uint16_t", n: "voltage_mv" }
    ],
    str: [
      { t: "uint8_t", n: "id" }, { t: "char[N]", n: "callsign", len: 9 }, { t: "uint32_t", n: "flight_ms" },
      { t: "uint16_t", n: "rssi" }
    ]
  };

  function clone(a) { return a.map(function (f) { return { t: f.t, n: f.n, len: f.len || 8 }; }); }

  function fsize(f) { var T = TYPES[f.t]; return T.arr ? f.len : T.size; }
  function falign(f) { return TYPES[f.t].align; }

  /* Класичний алгоритм (як у gcc для звичайних struct):
     offset кожного поля округлюється вгору до його вирівнювання;
     sizeof округлюється вгору до найбільшого вирівнювання серед полів. */
  function layout(fields) {
    var off = 0, maxA = 1, res = [];
    fields.forEach(function (f) {
      var a = falign(f), s = fsize(f);
      var o = Math.ceil(off / a) * a;
      res.push({ f: f, off: o, size: s, align: a, padBefore: o - off });
      off = o + s;
      if (a > maxA) maxA = a;
    });
    var size = fields.length ? Math.ceil(off / maxA) * maxA : 0;
    return { items: res, size: size, end: off, maxA: maxA, tail: size - off,
      sum: res.reduce(function (s, r) { return s + r.size; }, 0) };
  }

  function sortedCopy(fields) {
    // стабільне сортування за спаданням вирівнювання (для char[N] важить вирівнювання char = 1)
    return fields.map(function (f, i) { return { f: f, i: i }; })
      .sort(function (x, y) { return falign(y.f) - falign(x.f) || fsize(y.f) - fsize(x.f) || x.i - y.i; })
      .map(function (x) { return x.f; });
  }

  function cType(f) { return f.t === "char[N]" ? "char" : f.t; }
  function cDecl(f) { return cType(f) + " " + f.n + (f.t === "char[N]" ? "[" + f.len + "]" : "") + ";"; }

  EDC.register("struct-layout", "як поля struct лягають у пам'ять (вирівнювання)", function (body) {
    var wrap = h("div", { class: "wid-struct-layout" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));

    var st = EDC.store("struct-layout", null);
    var saved = st.get();
    var fields = (saved && Array.isArray(saved.fields) && saved.fields.length) ? clone(saved.fields).filter(function (f) { return TYPES[f.t]; }) : clone(PRESETS.tele);
    if (!fields.length) fields = clone(PRESETS.tele);
    var msg = "";
    var sname = (saved && saved.name) || "Telemetry";

    wrap.appendChild(h("p", { class: "w-hint" },
      "Змінюй типи полів, додавай, видаляй і переставляй їх кнопками ↑ ↓ — дивись, де компілятор вставляє порожні байти " +
      "(сірі смугасті комірки) і як змінюється sizeof. Почнемо з Telemetry з уроку."));

    var presetRow = h("div", { class: "w-row" },
      h("span", { class: "w-hint" }, "Приклади:"),
      h("button", { type: "button", class: "btn", "data-act": "preset-tele", onclick: function () { fields = clone(PRESETS.tele); sname = "Telemetry"; msg = ""; render(); } }, "Telemetry (урок)"),
      h("button", { type: "button", class: "btn", "data-act": "preset-bad", onclick: function () { fields = clone(PRESETS.bad); sname = "Status"; msg = ""; render(); } }, "Погано впорядкована"),
      h("button", { type: "button", class: "btn", "data-act": "preset-str", onclick: function () { fields = clone(PRESETS.str); sname = "Pilot"; msg = ""; render(); } }, "З масивом char"));
    wrap.appendChild(presetRow);

    var list = h("div", { class: "sl-fields", "aria-label": "Поля структури" });
    wrap.appendChild(list);

    var actions = h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn", "data-act": "add", onclick: function () {
        if (fields.length >= 10) { msg = "Досить 10 полів — для експерименту більше не треба."; render(); return; }
        fields.push({ t: "uint8_t", n: "field" + (fields.length + 1), len: 8 }); msg = ""; render();
      } }, "+ Додати поле"),
      h("button", { type: "button", class: "btn primary", "data-act": "sort", onclick: function () {
        var before = layout(fields).size;
        fields = sortedCopy(fields);
        var after = layout(fields).size;
        msg = before > after ?
          "Впорядковано: великі типи першими. Було sizeof = " + before + ", стало " + after + " — економія " + (before - after) + " байт(ів) на кожну структуру." :
          "Впорядковано: великі типи першими. sizeof = " + after + " — економії немає: " +
          (layout(fields).tail ? "залишився «хвіст» вирівнювання в кінці, його перестановкою не прибрати." : "порожніх байтів і так не було.");
        render();
      } }, "Впорядкувати: великі типи першими"));
    wrap.appendChild(actions);

    var msgBox = h("div", { class: "sl-msg", "aria-live": "polite" });
    var sum = h("div", { class: "sl-sum", "aria-live": "polite" });
    var mem = h("div", { class: "sl-mem" });
    var tblWrap = h("div", { class: "sl-tw" });
    var code = h("div", { class: "w-code", "aria-label": "Код C" });
    wrap.appendChild(msgBox);
    wrap.appendChild(sum);
    wrap.appendChild(mem);
    wrap.appendChild(tblWrap);
    wrap.appendChild(code);
    wrap.appendChild(h("p", { class: "w-hint" },
      "Правило: кожне поле починається з адреси, кратної його вирівнюванню (uint16_t — 2, uint32_t/float/enum — 4, double — 8); " +
      "sizeof округлюється до найбільшого вирівнювання, щоб у масиві структур кожен елемент теж був вирівняний. " +
      "Так рахує gcc на 64-бітному Linux (x86-64) і на ARM Cortex-M (STM32) — для цих типів результат однаковий. " +
      "Інакше буває, наприклад, на 32-бітному x86 Linux (там double у структурі вирівнюється на 4) або з __attribute__((packed)). " +
      "enum зазвичай займає 4 байти, як int."));

    function move(i, d) {
      var j = i + d;
      if (j < 0 || j >= fields.length) return;
      var t = fields[i]; fields[i] = fields[j]; fields[j] = t;
      msg = ""; render();
      var b = list.querySelectorAll(".sl-f")[j];
      if (b) { var btn = b.querySelector(d < 0 ? "[data-act=up]" : "[data-act=down]"); if (btn && !btn.disabled) btn.focus(); }
    }

    function renderFields() {
      list.innerHTML = "";
      fields.forEach(function (f, i) {
        var sel = h("select", { "aria-label": "Тип поля " + (i + 1) });
        TYPE_NAMES.forEach(function (t) {
          var o = h("option", { value: t }, t === "GeoPoint" ? "GeoPoint (2×double)" : t === "FlightMode" ? "FlightMode (enum)" : t);
          if (t === f.t) o.selected = true;
          sel.appendChild(o);
        });
        sel.addEventListener("change", function () { f.t = sel.value; msg = ""; render(); });
        var name = h("input", { type: "text", class: "sl-name", "aria-label": "Ім'я поля " + (i + 1), maxlength: 16, spellcheck: "false" });
        name.value = f.n;
        name.addEventListener("input", function () {
          var v = name.value.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16);
          if (v !== name.value) name.value = v;
          f.n = v || "f" + (i + 1);
          renderOut();
        });
        var row = h("div", { class: "sl-f" },
          h("span", { class: "sl-sw k" + (i % 4), "aria-hidden": "true" }), sel, name);
        if (f.t === "char[N]") {
          var n = h("input", { type: "number", class: "sl-n", min: 1, max: 32, "aria-label": "Довжина масиву N для поля " + (i + 1) });
          n.value = f.len;
          n.addEventListener("change", function () {
            var v = Math.max(1, Math.min(32, parseInt(n.value, 10) || 1));
            n.value = v; f.len = v; msg = ""; renderOut();
          });
          row.appendChild(h("label", { class: "w-hint" }, "N=", n));
        }
        row.appendChild(h("button", { type: "button", class: "btn", "data-act": "up", "aria-label": "Підняти поле " + f.n, disabled: i === 0, onclick: function () { move(i, -1); } }, "↑"));
        row.appendChild(h("button", { type: "button", class: "btn", "data-act": "down", "aria-label": "Опустити поле " + f.n, disabled: i === fields.length - 1, onclick: function () { move(i, 1); } }, "↓"));
        row.appendChild(h("button", { type: "button", class: "btn bad", "data-act": "del", "aria-label": "Видалити поле " + f.n, disabled: fields.length <= 1, onclick: function () { fields.splice(i, 1); msg = ""; render(); } }, "✕"));
        list.appendChild(row);
      });
    }

    function renderOut() {
      var L = layout(fields);
      st.set({ fields: fields, name: sname });
      msgBox.textContent = msg;
      msgBox.hidden = !msg;

      sum.innerHTML = "";
      var pad = L.size - L.sum;
      sum.appendChild(h("span", null, "Сума розмірів полів: ", h("b", null, String(L.sum)),
        " · sizeof(" + sname + ") = ", h("b", { "data-out": "sizeof" }, String(L.size)),
        " · порожніх байтів: ", h("b", { "data-out": "pad", class: pad ? "w-bad" : "w-ok" }, String(pad)),
        " · вирівнювання структури: " + L.maxA));

      // байтова схема: рядки по 8 байтів
      mem.innerHTML = "";
      var owner = [];
      L.items.forEach(function (r, idx) {
        for (var k = 0; k < r.padBefore; k++) owner[r.off - r.padBefore + k] = { pad: true };
        for (var b = 0; b < r.size; b++) owner[r.off + b] = { idx: idx, first: b === 0, r: r };
      });
      for (var p = L.end; p < L.size; p++) owner[p] = { pad: true };
      var grid = h("div", { class: "sl-grid", role: "img", "aria-label": "Схема байтів структури: " + L.size + " байтів, з них " + pad + " порожніх" });
      for (var row = 0; row < L.size; row += 8) {
        grid.appendChild(h("div", { class: "sl-addr" }, "+" + row));
        for (var c = 0; c < 8; c++) {
          var a = row + c;
          if (a >= L.size) { grid.appendChild(h("div")); continue; }
          var o = owner[a];
          if (o.pad) grid.appendChild(h("div", { class: "sl-b pad", title: "padding, байт " + a }, "·", h("small", null, String(a))));
          else grid.appendChild(h("div", { class: "sl-b k" + (o.idx % 4) + (o.first ? " first" : ""), title: o.r.f.n + ", байт " + a },
            o.first ? o.r.f.n : "", h("small", null, String(a))));
        }
      }
      mem.appendChild(grid);

      tblWrap.innerHTML = "";
      var tb = h("tbody");
      L.items.forEach(function (r) {
        tb.appendChild(h("tr", null, h("td", null, r.f.n), h("td", null, cType(r.f) + (r.f.t === "char[N]" ? "[" + r.f.len + "]" : "")),
          h("td", { "data-off": r.f.n }, String(r.off)), h("td", null, String(r.size)), h("td", null, String(r.align)),
          h("td", { class: r.padBefore ? "w-bad" : "" }, r.padBefore ? "+" + r.padBefore + " перед полем" : "—")));
      });
      if (L.tail) tb.appendChild(h("tr", null, h("td", { colspan: 5 }, "хвіст до кратності " + L.maxA), h("td", { class: "w-bad" }, "+" + L.tail + " в кінці")));
      tblWrap.appendChild(h("table", null, h("thead", null, h("tr", null, h("th", null, "поле"), h("th", null, "тип"),
        h("th", null, "offsetof"), h("th", null, "sizeof"), h("th", null, "вирівн."), h("th", null, "padding"))), tb));

      code.innerHTML = "";
      var lines = ["typedef struct {"];
      L.items.forEach(function (r) {
        var d = "    " + cDecl(r.f);
        while (d.length < 28) d += " ";
        lines.push(d + "// offset " + r.off + ", " + r.size + " Б" + (r.padBefore ? " (перед ним " + r.padBefore + " Б padding)" : ""));
      });
      lines.push("} " + sname + ";" + (L.tail ? "              // + " + L.tail + " Б padding у кінці" : ""));
      lines.push("");
      lines.push("printf(\"%zu\\n\", sizeof(" + sname + "));    // " + L.size);
      if (L.items.length > 1) {
        var last = L.items[L.items.length - 1];
        lines.push("printf(\"%zu\\n\", offsetof(" + sname + ", " + last.f.n + "));  // " + last.off + "  (#include <stddef.h>)");
      }
      lines.forEach(function (s) { code.appendChild(h("span", { class: "ln" }, s)); });
    }

    function render() { renderFields(); renderOut(); }
    render();
  });
})();
