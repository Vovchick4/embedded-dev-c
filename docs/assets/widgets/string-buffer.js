/* Урок 8. Рядок у C як масив байтів: '\0', strlen проти sizeof, strcpy/strncpy/snprintf, UTF-8. */
(function () {
  "use strict";
  var h = EDC.h;

  var MODES = [
    { id: "strcpy", label: "strcpy", code: ["strcpy(buf, text);"] },
    { id: "strncpy", label: "strncpy (n = sizeof)", code: ["strncpy(buf, text, sizeof(buf));"] },
    { id: "strncpy0", label: "strncpy + '\\0'", code: ["strncpy(buf, text, sizeof(buf) - 1);", "buf[sizeof(buf) - 1] = '\\0';"] },
    { id: "snprintf", label: "snprintf", code: ["int len = snprintf(buf, sizeof(buf), \"%s\", text);"] }
  ];
  var PRESETS = ["SKY", "SKY-RECON-01", "LOITER", "Я", "Рій-7"];

  var CSS =
    ".wid-string-buffer .sb-modes .btn[aria-pressed=true],.wid-string-buffer .sb-n .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-string-buffer .sb-mem{overflow-x:auto;padding:4px 0}" +
    ".wid-string-buffer .w-cells{gap:3px}" +
    ".wid-string-buffer .w-cell{min-width:40px;line-height:1.3}" +
    ".wid-string-buffer .w-cell b{display:block;font-size:15px;min-height:20px}" +
    ".wid-string-buffer .w-cell.junk{color:var(--muted);border-style:dashed}" +
    ".wid-string-buffer .w-cell.over b{color:var(--bad)}" +
    ".wid-string-buffer .sb-sep{align-self:stretch;border-left:2px dashed var(--bad);margin:0 4px}" +
    ".wid-string-buffer .sb-lbl{font-size:12px;color:var(--muted);margin:2px 0}" +
    ".wid-string-buffer .sb-facts{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}" +
    ".wid-string-buffer .sb-f{font:14px var(--mono);border:1px solid var(--line);border-radius:8px;padding:6px 12px;background:var(--bg)}" +
    ".wid-string-buffer .sb-f small{display:block;font:11px var(--font);color:var(--muted)}" +
    ".wid-string-buffer .sb-f.bad{border-color:var(--bad);background:var(--bad-soft)}" +
    ".wid-string-buffer .sb-msg{font-size:14px;padding:8px 12px;border-radius:8px;margin:8px 0}" +
    ".wid-string-buffer .sb-msg.ok{background:var(--good-soft);border-left:3px solid var(--good)}" +
    ".wid-string-buffer .sb-msg.warn{background:var(--warn-soft);border-left:3px solid var(--warn)}" +
    ".wid-string-buffer .sb-msg.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
    ".wid-string-buffer .w-term{min-height:44px}" +
    ".wid-string-buffer input[type=text]{width:220px;max-width:100%}";

  function cLiteral(s) { return "\"" + s.replace(/\\/g, "\\\\").replace(/"/g, "\\\"") + "\""; }
  function hex(b) { return "0x" + (b < 16 ? "0" : "") + b.toString(16).toUpperCase(); }

  EDC.register("string-buffer", "char buf[N]: байти, '\\0' і переповнення", function (body) {
    var wrap = h("div", { class: "wid-string-buffer" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var st = EDC.store("string-buffer", { n: 8, text: "SKY", mode: "strcpy" });
    var s = st.get();
    var N = s.n === 16 ? 16 : 8, mode = s.mode, enc = new TextEncoder(), dec = new TextDecoder("utf-8");

    wrap.appendChild(h("p", { class: "w-hint" },
      "Введи текст і обери функцію копіювання. Кожна комірка — один байт масиву buf: символ, індекс і код. " +
      "Спробуй довгий «SKY-RECON-01» зі strcpy, а потім — кирилицю «Я»."));

    var inp = h("input", { type: "text", id: "sb-text", maxlength: 40, value: s.text, autocomplete: "off", spellcheck: "false" });
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: "sb-text", style: "font-size:14px" }, "text ="), inp));
    wrap.appendChild(h("div", { class: "w-row" }, h("span", { class: "w-hint" }, "приклади:"),
      PRESETS.map(function (p) { return h("button", { type: "button", class: "btn", style: "padding:4px 10px", onclick: function () { inp.value = p; update(); } }, p); })));

    var nBtns = [8, 16].map(function (v) {
      return h("button", { type: "button", class: "btn", "data-n": v, style: "font-family:var(--mono)", onclick: function () { N = v; update(); } }, "char buf[" + v + "]");
    });
    wrap.appendChild(h("div", { class: "w-row sb-n", role: "group", "aria-label": "Розмір буфера" }, nBtns));
    var mBtns = MODES.map(function (m) {
      return h("button", { type: "button", class: "btn", "data-mode": m.id, style: "font-family:var(--mono);font-size:13px", onclick: function () { mode = m.id; update(); } }, m.label);
    });
    wrap.appendChild(h("div", { class: "w-row sb-modes", role: "group", "aria-label": "Функція копіювання" }, mBtns));

    var code = h("div", { class: "w-code", "aria-label": "Код на C" });
    var memBox = h("div", { class: "sb-mem" });
    var facts = h("div", { class: "sb-facts", "aria-live": "polite" });
    var msg = h("div", { class: "sb-msg" });
    var term = h("div", { class: "w-term" });
    wrap.appendChild(code);
    wrap.appendChild(h("div", { class: "sb-lbl", style: "margin-top:10px" }, "Пам'ять:"));
    wrap.appendChild(memBox);
    wrap.appendChild(facts);
    wrap.appendChild(msg);
    wrap.appendChild(h("div", { class: "w-hint", style: "margin:4px 0" }, "Вивід printf(\"[%s]\\n\", buf):"));
    wrap.appendChild(term);

    function update() {
      var text = inp.value;
      st.set({ n: N, text: text, mode: mode });
      nBtns.forEach(function (b) { b.setAttribute("aria-pressed", +b.dataset.n === N ? "true" : "false"); });
      mBtns.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.mode === mode ? "true" : "false"); });
      var src = enc.encode(text), L = src.length, letters = Array.from(text).length;
      var M; MODES.forEach(function (m) { if (m.id === mode) M = m; });

      // Модель пам'яті: cells[i] = {b: число | null (сміття), over: bool}
      var cells = [], i, overflow = 0, terminated = true, copied = 0, lenRet = null;
      for (i = 0; i < N; i++) cells.push(null);
      if (mode === "strcpy") {
        for (i = 0; i <= L; i++) cells[i] = i < L ? src[i] : 0;
        overflow = Math.max(0, L + 1 - N); copied = L;
      } else if (mode === "strncpy") {
        copied = Math.min(L, N);
        for (i = 0; i < N; i++) cells[i] = i < copied ? src[i] : 0; // решту strncpy доповнює нулями
        terminated = L < N;
      } else if (mode === "strncpy0") {
        copied = Math.min(L, N - 1);
        for (i = 0; i < N - 1; i++) cells[i] = i < copied ? src[i] : 0;
        cells[N - 1] = 0;
      } else {
        copied = Math.min(L, N - 1);
        for (i = 0; i < copied; i++) cells[i] = src[i];
        cells[copied] = 0; lenRet = L;
      }
      var truncated = mode !== "strcpy" && copied < L;
      var splitChar = truncated && (src[copied] & 0xC0) === 0x80; // обрізали посеред літери UTF-8

      // Код
      code.innerHTML = "";
      var lines = [
        ["char buf[" + N + "];", "  // локальний масив: спочатку там сміття"],
        ["const char *text = " + cLiteral(text) + ";", "  // " + L + " байт + '\\0'"]
      ].concat(M.code.map(function (c) { return [c, ""]; })).concat([
        ["printf(\"[%s]\\n\", buf);", ""],
        ["printf(\"strlen=%zu sizeof=%zu\\n\", strlen(buf), sizeof(buf));", ""]
      ]);
      lines.forEach(function (l, k) {
        code.appendChild(h("span", { class: "ln" + (k >= 2 && k < 2 + M.code.length ? " cur" : "") }, l[0],
          l[1] ? h("span", { style: "color:var(--muted)" }, l[1]) : null));
      });

      // Комірки
      function cell(b, idx, extra) {
        var cls = "w-cell", top, sub;
        if (b === null) { cls += " junk"; top = "?"; sub = "сміття"; }
        else if (b === 0) { cls += " zero"; top = "\\0"; sub = "0"; }
        else if (b >= 32 && b < 127) { cls += " on"; top = String.fromCharCode(b); sub = String(b); }
        else if ((b & 0xC0) === 0x80) { cls += " on"; top = "↳"; sub = hex(b); }
        else {
          cls += " on"; sub = hex(b);
          var need = b >= 0xF0 ? 4 : b >= 0xE0 ? 3 : 2;
          top = dec.decode(src.slice(idx, idx + need)) || "?";
        }
        if (extra) cls += " " + extra;
        return h("div", { class: cls, title: "байт [" + idx + "]" }, h("small", null, "[" + idx + "]"), h("b", null, top), h("small", null, sub));
      }
      memBox.innerHTML = "";
      var row = h("div", { class: "w-cells" });
      for (i = 0; i < N; i++) row.appendChild(cell(cells[i], i));
      row.appendChild(h("div", { class: "sb-sep", title: "кінець buf" }));
      if (overflow) {
        for (i = N; i < N + overflow; i++) row.appendChild(cell(i < L ? src[i] : 0, i, "over"));
      } else {
        for (i = N; i < N + 2; i++) {
          var c = cell(null, i);
          c.lastChild.textContent = "чуже";
          row.appendChild(c);
        }
      }
      memBox.appendChild(h("div", { class: "sb-lbl" }, "buf[0] … buf[" + (N - 1) + "]  |  за межами buf →"));
      memBox.appendChild(row);

      // Факти
      facts.innerHTML = "";
      function f(lbl, val, bad, key) { facts.appendChild(h("div", { class: "sb-f" + (bad ? " bad" : ""), "data-k": key }, h("small", null, lbl), val)); }
      var ub = overflow > 0 || !terminated;
      var strlenVal = ub ? "UB" : String(mode === "strcpy" ? L : copied);
      f("sizeof(buf)", String(N), false, "sizeof");
      f("strlen(buf)", strlenVal, ub, "strlen");
      f("символів у тексті", String(letters), false, "letters");
      f("байтів UTF-8", String(L), false, "bytes");
      if (lenRet !== null) f("len (повернула snprintf)", String(lenRet), lenRet >= N, "len");

      // Пояснення
      msg.innerHTML = "";
      var parts = [], cls = "ok";
      if (mode === "strcpy" && overflow) {
        cls = "bad";
        parts.push(h("b", null, "Переповнення буфера! "),
          "strcpy не знає розміру buf і записала " + (L + 1) + " байт у масив на " + N + ": " + overflow +
          " байт(и) лягли в чужу пам'ять (червоні комірки) — сусідні змінні або адресу повернення. Це невизначена поведінка (UB): " +
          "програма може «працювати», псувати дані або впасти. Зібравши з -fsanitize=address, отримаєш звіт ASan «stack-buffer-overflow».");
      } else if (mode === "strcpy") {
        parts.push("Влізло: " + L + " байт + '\\0' = " + (L + 1) + " ≤ " + N + ". strcpy безпечна лише тоді, коли ти точно знаєш, що рядок влазить. Байти після '\\0' — сміття, яке нікому не заважає.");
      } else if (mode === "strncpy" && !terminated) {
        cls = "bad";
        parts.push(h("b", null, "Пастка strncpy: '\\0' немає! "),
          "Текст не коротший за n = " + N + ", тож strncpy скопіювала рівно " + N + " байт і не поставила кінець рядка. " +
          "strlen і printf(\"%s\") підуть читати далі за межі buf, доки випадково не трапиться 0 — це UB. Рішення: копіювати sizeof(buf) - 1 і самому записати '\\0'.");
      } else if (mode === "strncpy") {
        cls = "warn";
        parts.push("Цього разу '\\0' є, бо текст коротший за n — і strncpy заповнила нулями решту буфера. Але для тексту з " + N + "+ байт '\\0' не буде. Спробуй «SKY-RECON-01».");
      } else {
        parts.push(truncated ? "Безпечно обрізано: скопійовано " + copied + " з " + L + " байт, '\\0' на місці, за межі buf нічого не записано. "
          : "Влізло повністю, '\\0' на місці. ");
        if (mode === "snprintf") parts.push("snprintf повертає, скільки символів (байтів) хотіла записати: len = " + L + (L >= N ? " ≥ sizeof(buf) — отже рядок обрізано." : " < sizeof(buf) — нічого не втрачено."));
        else parts.push("Шаблон з уроку: strncpy(dst, src, sizeof(dst) - 1) і dst[sizeof(dst) - 1] = '\\0'.");
        if (truncated) cls = "warn";
      }
      if (splitChar) parts.push(" Увага: обрізання розрізало літеру UTF-8 навпіл — у терміналі на її місці буде «�».");
      if (L > letters) parts.push(" Не-ASCII літери в UTF-8 займають 2–4 байти (кирилиця — 2, напр. 'Я' = 0xD0 0xAF), тому strlen рахує байти, а не літери: " + letters + " літер → " + L + " байт.");
      msg.className = "sb-msg " + cls;
      parts.forEach(function (p) { msg.appendChild(typeof p === "string" ? document.createTextNode(p) : p); });

      // Вивід
      var shown;
      if (mode === "strcpy" && overflow) shown = "[" + text + "]   ← можливо… а можливо падіння: поведінка не визначена\nstrlen=? sizeof=" + N;
      else if (!terminated) shown = "[" + dec.decode(src.slice(0, N)) + "…сміття до першого 0…]\nstrlen=? (UB) sizeof=" + N;
      else shown = "[" + dec.decode(src.slice(0, copied)) + "]\nstrlen=" + strlenVal + " sizeof=" + N;
      term.textContent = shown;
    }

    inp.addEventListener("input", update);
    update();
  });
})();
