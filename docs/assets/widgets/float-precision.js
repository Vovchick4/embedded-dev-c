/* Віджет уроку 4: float і double, 0.1 + 0.2, порівняння з допуском, біти float. */
(function () {
  "use strict";
  var h = EDC.h;
  var NUM = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

  function trimZeros(s) { return s.indexOf(".") >= 0 ? s.replace(/0+$/, "").replace(/\.$/, "") : s; }
  // Аналог printf("%.Pg", x)
  function fmtG(x, p) {
    if (x !== x) return "nan";
    if (!isFinite(x)) return x < 0 ? "-inf" : "inf";
    if (x === 0) return (1 / x < 0 ? "-" : "") + "0";
    var e = parseInt(x.toExponential(p - 1).split("e")[1], 10);
    if (e < -4 || e >= p) {
      var parts = x.toExponential(p - 1).split("e");
      var ex = parseInt(parts[1], 10);
      return trimZeros(parts[0]) + "e" + (ex < 0 ? "-" : "+") + (Math.abs(ex) < 10 ? "0" : "") + Math.abs(ex);
    }
    return trimZeros(x.toFixed(Math.max(0, p - 1 - e)));
  }
  function fmtF(x, d) {
    if (!isFinite(x)) return x !== x ? "nan" : x < 0 ? "-inf" : "inf";
    if (Math.abs(x) >= 1e21) return fmtG(x, 17);
    return x.toFixed(d);
  }
  function floatBits(x) {
    var dv = new DataView(new ArrayBuffer(4));
    dv.setFloat32(0, x);
    return dv.getUint32(0);
  }
  function lit(s, f) {
    var t = s.indexOf(".") >= 0 || /e/i.test(s) ? s : s + ".0";
    return t + (f ? "f" : "");
  }

  EDC.register("float-precision", "float, double і 0.1 + 0.2", function (body) {
    body.classList.add("wid-float-precision");
    body.appendChild(h("style", null,
      ".wid-float-precision .fp-in{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px 12px;margin:8px 0}" +
      ".wid-float-precision .fp-in label{display:flex;flex-direction:column;font-size:13px;color:var(--muted);gap:3px}" +
      ".wid-float-precision .fp-wrap{overflow-x:auto}" +
      ".wid-float-precision table{display:table;font-size:14px;margin:8px 0}" +
      ".wid-float-precision td.m{font-family:var(--mono);white-space:nowrap}" +
      ".wid-float-precision .fp-bits .w-cell{min-width:18px;padding:3px 0}" +
      ".wid-float-precision .fp-bits{gap:2px}" +
      ".wid-float-precision .fp-grp{display:flex;gap:2px;flex-wrap:wrap}" +
      ".wid-float-precision .fp-legend span{display:inline-block;margin-right:12px;font-size:13px}" +
      ".wid-float-precision .fp-legend i{display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:-1px;margin-right:4px;border:1px solid}" +
      ".wid-float-precision .fp-c{white-space:pre;overflow-x:auto}" +
      ".wid-float-precision .btn[aria-pressed=true]{background:var(--accent-soft);border-color:var(--accent);color:var(--accent-text)}"));

    var st = EDC.store("float-precision", { a: "0.1", b: "0.2", c: "0.3", eps: "1e-6", show: "sum" });
    var S = st.get();

    body.appendChild(h("p", { class: "w-hint" },
      "Введи два числа — віджет порахує a + b у float і double так, як це зробить C, і порівняє результат з c двома способами. " +
      "Можна писати з крапкою або комою. Спробуй 0.1 + 0.2 і 0.5 + 0.25."));

    function field(id, label, val) {
      var i = h("input", { type: "text", inputmode: "decimal", id: "fp-" + id, autocomplete: "off" });
      i.value = val;
      i.addEventListener("input", render);
      return { el: h("label", { for: "fp-" + id }, label, i), inp: i };
    }
    var fa = field("a", "a", S.a), fb = field("b", "b", S.b), fc = field("c", "c (з чим порівнюємо)", S.c);
    var eps = h("select", { id: "fp-eps" });
    ["1e-3", "1e-6", "1e-9", "1e-12"].forEach(function (v) { eps.appendChild(h("option", { value: v }, v)); });
    eps.value = S.eps || "1e-6";
    eps.addEventListener("change", render);
    body.appendChild(h("div", { class: "fp-in" }, fa.el, fb.el, fc.el, h("label", { for: "fp-eps" }, "допуск eps", eps)));

    var msg = h("div", { "aria-live": "polite" });
    var table = h("div", { class: "fp-wrap" });
    var code = h("div", { class: "w-code fp-c" });
    body.appendChild(msg);
    body.appendChild(table);
    body.appendChild(h("div", { style: "font-weight:600;margin-top:10px" }, "Те саме в C (вивід — у коментарях)"));
    body.appendChild(code);

    // Біти float
    body.appendChild(h("div", { style: "font-weight:600;margin-top:14px" }, "Як float зберігається в 32 бітах"));
    var showBox = h("div", { class: "w-row", role: "group", "aria-label": "Яке число показати" });
    var show = S.show || "sum";
    var showBtns = [["a", "a"], ["b", "b"], ["sum", "a + b"], ["c", "c"]].map(function (x) {
      var b = h("button", { type: "button", class: "btn", "data-show": x[0], onclick: function () { show = x[0]; render(); } }, x[1]);
      showBox.appendChild(b);
      return b;
    });
    body.appendChild(showBox);
    var bits = h("div", { class: "w-cells fp-bits", role: "img" });
    var legend = h("div", { class: "fp-legend" },
      h("span", null, h("i", { style: "background:var(--bad-soft);border-color:var(--bad)" }), "знак (1 біт)"),
      h("span", null, h("i", { style: "background:var(--warn-soft);border-color:var(--warn)" }), "експонента (8 біт)"),
      h("span", null, h("i", { style: "background:var(--accent-soft);border-color:var(--accent)" }), "мантиса (23 біти)"));
    var decode = h("div", { class: "w-code fp-c", style: "margin-top:8px" });
    body.appendChild(h("div", { style: "overflow-x:auto" }, bits));
    body.appendChild(legend);
    body.appendChild(decode);
    body.appendChild(h("p", { class: "w-hint" }, "Біт мантиси лише 23, тому більшість дробів (0.1, 0.2, 0.3) зберігаються наближено — " +
      "як 1/3 = 0.333… у десятковій. Числа на кшталт 0.5, 0.25, 0.75 (сума степенів двійки) зберігаються точно."));

    function parse(inp) {
      var s = inp.value.trim().replace(",", ".");
      if (!NUM.test(s)) return null;
      return { s: s, v: parseFloat(s) };
    }

    function render() {
      var A = parse(fa.inp), B = parse(fb.inp), C = parse(fc.inp);
      [[fa.inp, A], [fb.inp, B], [fc.inp, C]].forEach(function (x) { x[0].setAttribute("aria-invalid", x[1] ? "false" : "true"); });
      showBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-show") === show ? "true" : "false"); });
      st.set({ a: fa.inp.value, b: fb.inp.value, c: fc.inp.value, eps: eps.value, show: show });
      table.textContent = ""; code.textContent = ""; msg.textContent = ""; bits.textContent = ""; decode.textContent = "";
      if (!A || !B || !C) {
        msg.appendChild(h("p", { class: "w-bad" }, "Введи числа у форматі C, наприклад 0.1, -2.5, 1e-3."));
        return;
      }
      var e = parseFloat(eps.value);
      var fA = Math.fround(A.v), fB = Math.fround(B.v), fC = Math.fround(C.v);
      var fS = Math.fround(fA + fB);            // float + float у C (x86-64, STM32F4) рахується у float
      var dS = A.v + B.v;
      var fEq = fS === fC, dEq = dS === C.v;
      var fTol = Math.abs(fS - fC) < e, dTol = Math.abs(dS - C.v) < e;

      function row(name, f, d, mono) {
        return h("tr", null, h("td", null, name), h("td", { class: mono ? "m" : null }, f), h("td", { class: mono ? "m" : null }, d));
      }
      function yn(x) { return h("span", { class: x ? "w-ok" : "w-bad" }, x ? "так (1)" : "ні (0)"); }
      var t = h("table", null,
        h("thead", null, h("tr", null, h("th", null, ""), h("th", null, "float, %.9g"), h("th", null, "double, %.17g"))),
        h("tbody", null,
          row("a", fmtG(fA, 9), fmtG(A.v, 17), true),
          row("b", fmtG(fB, 9), fmtG(B.v, 17), true),
          row("a + b", fmtG(fS, 9), fmtG(dS, 17), true),
          row("c", fmtG(fC, 9), fmtG(C.v, 17), true),
          row("a + b, %.20f", fmtF(fS, 20), fmtF(dS, 20), true),
          row("a + b == c", yn(fEq), yn(dEq)),
          row("fabs(a + b - c) < " + eps.value, yn(fTol), yn(dTol))));
      table.appendChild(t);

      var note;
      if (!dEq && dTol) note = "Через == числа «не рівні», хоча відрізняються лише на " + fmtG(Math.abs(dS - C.v), 3) + ". Тому дробові порівнюють з допуском.";
      else if (dEq && fEq) note = "Тут == спрацював: ці числа точно представляються у двійковому вигляді (як 0.5 чи 0.25) або похибки випадково збіглися. Але покладатися на це не можна.";
      else if (fEq && !dEq) note = "Цікаво: у float a + b == c, а в double — ні. Похибки float випадково «зійшлися». Висновок той самий: не порівнюй дробові через ==.";
      else if (!dTol) note = "Навіть з допуском числа різні — різниця " + fmtG(Math.abs(dS - C.v), 3) + " більша за eps.";
      else note = "Порівняння з допуском дає надійну відповідь, == — ні.";
      if (!isFinite(fS) && isFinite(dS)) note = "Сума не влізла у float (максимум ≈ 3.4e38) — вийшла нескінченність inf.";
      msg.appendChild(h("p", { style: "margin:6px 0" }, note));

      var cf = [
        "#include <stdio.h>",
        "#include <math.h>    // fabs; збирати з -lm",
        "",
        "float  fa = " + lit(A.s, true) + ", fb = " + lit(B.s, true) + ";",
        "double da = " + lit(A.s) + ",  db = " + lit(B.s) + ";",
        "printf(\"%.9g\\n\", fa + fb);     // " + fmtG(fS, 9),
        "printf(\"%.17g\\n\", da + db);    // " + fmtG(dS, 17),
        "printf(\"%d\\n\", fa + fb == " + lit(C.s, true) + ");   // " + (fEq ? 1 : 0),
        "printf(\"%d\\n\", da + db == " + lit(C.s) + ");    // " + (dEq ? 1 : 0),
        "printf(\"%d\\n\", fabs(da + db - " + lit(C.s) + ") < " + eps.value + ");   // " + (dTol ? 1 : 0)
      ];
      cf.forEach(function (l, i) { code.appendChild(h("span", { class: "ln" + (i === 8 || i === 9 ? " hit" : "") }, l || " ")); });

      // Біти
      var val = show === "a" ? fA : show === "b" ? fB : show === "c" ? fC : fS;
      var u = floatBits(val);
      var bstr = ("00000000000000000000000000000000" + u.toString(2)).slice(-32);
      bits.setAttribute("aria-label", "Біти float: " + bstr);
      var grpS = h("div", { class: "fp-grp" }), grpE = h("div", { class: "fp-grp" }), grpM = h("div", { class: "fp-grp" });
      for (var i = 0; i < 32; i++) {
        var cls = i === 0 ? "over" : i < 9 ? "zero" : "on";
        var cell = h("span", { class: "w-cell " + cls }, bstr.charAt(i), h("small", null, String(31 - i)));
        (i === 0 ? grpS : i < 9 ? grpE : grpM).appendChild(cell);
      }
      bits.appendChild(grpS); bits.appendChild(grpE); bits.appendChild(grpM);
      var sign = u >>> 31, ex = (u >>> 23) & 255, man = u & 0x7fffff;
      var hex = "0x" + ("00000000" + u.toString(16).toUpperCase()).slice(-8);
      var lines = ["значення float: " + fmtG(val, 9) + "   (у пам'яті: " + hex + ")",
        "знак:       " + sign + "  → " + (sign ? "мінус" : "плюс")];
      if (ex === 255) {
        lines.push("експонента: 11111111 = 255 → особливе значення: " + (man ? "nan (не число)" : "нескінченність inf"));
      } else if (ex === 0) {
        lines.push("експонента: 00000000 = 0 → " + (man ? "дуже мале (денормалізоване) число: 0.мантиса × 2^-126" : "нуль"));
        if (man) lines.push("мантиса:    0." + bstr.slice(9) + "₂ = " + trimZeros((man / 8388608).toFixed(23)));
      } else {
        lines.push("експонента: " + bstr.slice(1, 9) + "₂ = " + ex + " → " + ex + " − 127 = " + (ex - 127));
        lines.push("мантиса:    1." + bstr.slice(9) + "₂ = " + trimZeros((1 + man / 8388608).toFixed(23)));
        lines.push("значення = " + (sign ? "−" : "+") + trimZeros((1 + man / 8388608).toFixed(23)) + " × 2^" + (ex - 127) +
          " = " + trimZeros(fmtF(val, 30)));
      }
      lines.forEach(function (l) { decode.appendChild(h("span", { class: "ln" }, l)); });
    }
    render();
  });
})();
