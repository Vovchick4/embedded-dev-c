/* Урок 7. Передача за значенням проти передачі адреси: swap_value і swap_ptr покроково. */
(function () {
  "use strict";
  var h = EDC.h;

  var AX = "0x7ffc5c10", AY = "0x7ffc5c14";       // x, y у кадрі main
  var AA = "0x7ffc5be0", AB = "0x7ffc5be8", AT = "0x7ffc5bf4"; // a, b, tmp у кадрі swap

  var CSS =
    ".wid-pointer-swap .ps-tabs .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
    ".wid-pointer-swap .ps-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:start;margin-top:10px}" +
    "@media (max-width:760px){.wid-pointer-swap .ps-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-pointer-swap .ps-frame{border:1px solid var(--line);border-radius:10px;padding:8px 10px;margin-bottom:10px;background:var(--surface)}" +
    ".wid-pointer-swap .ps-frame.gone{opacity:.45;border-style:dashed}" +
    ".wid-pointer-swap .ps-frame.none{display:none}" +
    ".wid-pointer-swap .ps-ft{font-size:13px;font-weight:600;color:var(--muted);margin-bottom:6px}" +
    ".wid-pointer-swap .ps-row{display:grid;grid-template-columns:96px 52px minmax(0,1fr);gap:6px;align-items:center;font:13px var(--mono);padding:4px 6px;border-radius:6px;border:1px solid transparent;margin:2px 0}" +
    ".wid-pointer-swap .ps-addr{color:var(--muted);font-size:12px}" +
    ".wid-pointer-swap .ps-name{font-weight:700}" +
    ".wid-pointer-swap .ps-val{background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:3px 8px;overflow-wrap:anywhere}" +
    ".wid-pointer-swap .ps-row.w .ps-val{background:var(--accent-soft);border-color:var(--accent);font-weight:700}" +
    ".wid-pointer-swap .ps-row.r .ps-val{background:var(--warn-soft);border-color:var(--warn)}" +
    ".wid-pointer-swap .ps-row.tgt{border-color:var(--accent);border-style:dashed}" +
    ".wid-pointer-swap .ps-arrow{color:var(--accent-text);font-weight:700}" +
    ".wid-pointer-swap .ps-tag{font:11px var(--font);color:var(--accent-text);margin-left:6px}" +
    ".wid-pointer-swap .w-term{min-height:44px}" +
    ".wid-pointer-swap .ps-msg{font-size:14px;margin:8px 0;padding:8px 12px;border-radius:8px;background:var(--surface-2)}";

  function program(kind) {
    var ptr = kind === "ptr";
    return {
      code: ptr ? [
        "void swap_ptr(int *a, int *b)",
        "{",
        "    int tmp = *a;",
        "    *a = *b;",
        "    *b = tmp;",
        "}",
        " ",
        "int main(void)",
        "{",
        "    int x = 3, y = 7;",
        "    swap_ptr(&x, &y);",
        "    printf(\"x=%d y=%d\\n\", x, y);",
        "}"
      ] : [
        "void swap_value(int a, int b)",
        "{",
        "    int tmp = a;",
        "    a = b;",
        "    b = tmp;",
        "}",
        " ",
        "int main(void)",
        "{",
        "    int x = 3, y = 7;",
        "    swap_value(x, y);",
        "    printf(\"x=%d y=%d\\n\", x, y);",
        "}"
      ],
      // кожен крок: рядок, зміна стану, опис
      steps: [
        { line: 9, f: function (m) { m.x = 3; m.y = 7; m.w = ["x", "y"]; },
          t: "У кадрі стеку main з'явились x = 3 і y = 7 (int — 4 байти, тому адреси відрізняються на 4)." },
        { line: 10, f: function (m) {
            m.frame = 1;
            if (ptr) { m.a = AX; m.b = AY; } else { m.a = 3; m.b = 7; }
            m.w = ["a", "b"];
            if (ptr) m.tgt = ["x", "y"];
          },
          t: ptr ? "Виклик swap_ptr(&x, &y): створено кадр функції, у параметри a і b скопійовано АДРЕСИ x і y. a «вказує» на x, b — на y. Вказівник на 64-бітній системі займає 8 байтів."
                 : "Виклик swap_value(x, y): створено кадр функції, у параметри a і b скопійовано ЗНАЧЕННЯ 3 і 7. Це окремі змінні — копії." },
        { line: 2, f: function (m) { m.tmp = 3; m.w = ["tmp"]; m.r = ptr ? ["x"] : ["a"]; if (ptr) m.tgt = ["x"]; },
          t: ptr ? "int tmp = *a; — *a означає «значення за адресою в a», тобто x. tmp = 3." : "int tmp = a; — tmp = 3 (копія копії)." },
        { line: 3, f: function (m) {
            if (ptr) { m.x = 7; m.w = ["x"]; m.r = ["y"]; m.tgt = ["x", "y"]; } else { m.a = 7; m.w = ["a"]; m.r = ["b"]; }
          },
          t: ptr ? "*a = *b; — читаємо y (7) і записуємо ЗА АДРЕСОЮ в a, тобто прямо в x у кадрі main. x = 7!"
                 : "a = b; — змінилась лише копія a у кадрі swap_value. x у main як був 3, так і є." },
        { line: 4, f: function (m) {
            if (ptr) { m.y = 3; m.w = ["y"]; m.r = ["tmp"]; m.tgt = ["y"]; } else { m.b = 3; m.w = ["b"]; m.r = ["tmp"]; }
          },
          t: ptr ? "*b = tmp; — записуємо 3 за адресою в b, тобто в y. Тепер x = 7, y = 3."
                 : "b = tmp; — копії обмінялись: a = 7, b = 3. Але це не x і y!" },
        { line: 5, f: function (m) { m.frame = 2; m.w = []; },
          t: ptr ? "Повернення: кадр swap_ptr знищено разом з a, b, tmp. Але зміни вже записані в x і y."
                 : "Повернення: кадр swap_value знищено разом з копіями a, b, tmp — усі «обміни» зникли." },
        { line: 11, f: function (m) { m.out = "x=" + m.x + " y=" + m.y; m.w = []; m.r = ["x", "y"]; },
          t: ptr ? "Результат: x і y обмінялись. Шаблон уроку: параметр int *a, у функції *a = ..., виклик з &x."
                 : "Результат: x і y НЕ змінились. Функція отримала копії значень і могла змінити лише їх." }
      ]
    };
  }

  EDC.register("pointer-swap", "swap за значенням проти swap через вказівник", function (body) {
    var wrap = h("div", { class: "wid-pointer-swap" });
    body.appendChild(wrap);
    wrap.appendChild(h("style", { text: CSS }));
    var kind = "value", pos = 0;

    wrap.appendChild(h("p", { class: "w-hint" },
      "Обери варіант функції й натискай «Крок». Дивись, де лежать змінні: x і y — у кадрі main, параметри a, b і tmp — у кадрі функції. " +
      "Адреси умовні, але реалістичні для стеку на 64-бітному Linux (кадр викликаної функції — нижче, з меншими адресами). swap_ptr — це swap_int з уроку."));

    var tabs = [["value", "swap_value(int a, int b)"], ["ptr", "swap_ptr(int *a, int *b)"]].map(function (t) {
      return h("button", { type: "button", class: "btn", "data-kind": t[0], style: "font-family:var(--mono);font-size:13px",
        onclick: function () { kind = t[0]; pos = 0; render(); } }, t[1]);
    });
    wrap.appendChild(h("div", { class: "w-row ps-tabs", role: "group", "aria-label": "Варіант функції" }, tabs));

    var bStep = h("button", { type: "button", class: "btn primary", onclick: function () { if (pos < 7) pos++; render(); } }, "Крок");
    var bBack = h("button", { type: "button", class: "btn", onclick: function () { if (pos > 0) pos--; render(); } }, "Назад");
    var bEnd = h("button", { type: "button", class: "btn", onclick: function () { pos = 7; render(); } }, "До кінця");
    var bReset = h("button", { type: "button", class: "btn", onclick: function () { pos = 0; render(); } }, "Скинути");
    var counter = h("span", { class: "w-hint" });
    wrap.appendChild(h("div", { class: "w-row" }, bStep, bBack, bEnd, bReset, counter));

    var code = h("div", { class: "w-code", "aria-label": "Код на C" });
    var mem = h("div", { "aria-live": "polite" });
    var term = h("div", { class: "w-term" });
    var msg = h("div", { class: "ps-msg" });
    wrap.appendChild(h("div", { class: "ps-grid" },
      h("div", null, code, h("div", { class: "w-hint", style: "margin:8px 0 4px" }, "Вивід програми:"), term),
      h("div", null, mem)));
    wrap.appendChild(msg);

    function render() {
      var P = program(kind);
      tabs.forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.kind === kind ? "true" : "false"); });
      var m = { x: null, y: null, a: null, b: null, tmp: null, frame: 0, w: [], r: [], tgt: [], out: "" };
      for (var k = 0; k < pos; k++) { m.w = []; m.r = []; m.tgt = []; P.steps[k].f(m); }
      var cur = pos > 0 ? P.steps[pos - 1] : null;
      counter.textContent = "крок " + pos + " з 7";

      code.innerHTML = "";
      P.code.forEach(function (t, i) {
        code.appendChild(h("span", { class: "ln" + (cur && cur.line === i ? " cur" : "") }, t));
      });
      term.textContent = m.out;

      function row(addr, name, val, isPtr) {
        var cls = "ps-row" + (m.w.indexOf(name) >= 0 ? " w" : "") + (m.r.indexOf(name) >= 0 ? " r" : "") + (m.tgt.indexOf(name) >= 0 ? " tgt" : "");
        var v = val === null ? "?" : String(val);
        var valEl = h("span", { class: "ps-val" }, v);
        if (isPtr && val !== null) valEl.appendChild(h("span", { class: "ps-arrow" }, " → " + (val === AX ? "x" : "y")));
        var nameEl = h("span", { class: "ps-name" }, name);
        var r = h("div", { class: cls, "data-name": name }, h("span", { class: "ps-addr" }, addr), nameEl, valEl);
        if (!isPtr && m.tgt.indexOf(name) >= 0 && kind === "ptr" && m.frame === 1) {
          valEl.appendChild(h("span", { class: "ps-tag" }, name === "x" ? "← *a" : "← *b"));
        }
        return r;
      }
      mem.innerHTML = "";
      var fMain = h("div", { class: "ps-frame", "data-frame": "main" }, h("div", { class: "ps-ft" }, "кадр стеку main"),
        row(AY, "y", m.y), row(AX, "x", m.x));
      var fname = kind === "ptr" ? "swap_ptr" : "swap_value";
      var fSwap = h("div", { class: "ps-frame" + (m.frame === 0 ? " none" : m.frame === 2 ? " gone" : ""), "data-frame": "swap" },
        h("div", { class: "ps-ft" }, "кадр стеку " + fname + (m.frame === 2 ? " — знищено після return" : "")),
        row(AT, "tmp", m.tmp),
        row(AB, "b", m.b, kind === "ptr"),
        row(AA, "a", m.a, kind === "ptr"));
      mem.appendChild(h("div", { class: "w-hint", style: "margin:0 0 4px" }, "Пам'ять (стек росте вниз, до менших адрес):"));
      mem.appendChild(fMain);
      mem.appendChild(fSwap);
      if (kind === "ptr" && m.frame === 1) {
        mem.appendChild(h("p", { class: "w-hint", style: "margin:0" }, "Тип: a і b — int * (адреса), x і y — int. Пунктирна рамка — змінна, до якої звертається *a або *b."));
      }

      msg.innerHTML = "";
      if (!cur) {
        msg.textContent = "Натисни «Крок». Порівняй обидва варіанти: який з них справді обміняє x і y?";
      } else {
        msg.appendChild(document.createTextNode(cur.t));
        if (pos === 7) {
          msg.appendChild(document.createTextNode(" "));
          msg.appendChild(h("span", { class: kind === "ptr" ? "w-ok" : "w-bad" },
            kind === "ptr" ? "x і y обмінялись." : "x і y не змінились."));
        }
      }
      bStep.disabled = bEnd.disabled = pos >= 7;
      bBack.disabled = pos === 0;
    }
    render();
  });
})();
