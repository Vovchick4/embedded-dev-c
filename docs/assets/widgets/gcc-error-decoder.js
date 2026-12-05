/* Віджет уроку 3: розбір повідомлень gcc 13 (Ubuntu 24.04) по частинах + режим «вгадай причину». */
(function () {
  "use strict";
  var h = EDC.h;

  var TYPE_X = {
    error: "error — помилка: програма НЕ збереться, поки не виправиш.",
    warning: "warning — попередження: програма збереться, але код підозрілий і часто містить баг. Ми виправляємо всі попередження (-Wall -Wextra).",
    note: "note — примітка: додаткова підказка до попереднього повідомлення."
  };
  var X = {
    fn: "Контекст: у якій функції знайдено проблему (тут — main).",
    src: "Рядок твого коду з номером — компілятор цитує його, щоб не треба було шукати.",
    caret: "^ показує точне місце (колонку), а ~ підкреслює весь вираз, якого стосується повідомлення.",
    flag: "Назва попередження в квадратних дужках — ключ, який його вмикає (його вмикають -Wall/-Wextra). Цю назву можна загуглити.",
    collect2: "collect2 — службова обгортка gcc навколо лінкера. «ld returned 1 exit status» — лінкер завершився з кодом 1 (помилка), " +
      "виконуваний файл НЕ створено. Сама причина — у рядках вище.",
    ldobj: "Тут лінкер не знає номерів рядків: він працює з машинним кодом .o. (.text+0x9) — зміщення в байтах у секції коду."
  };

  // Рядок повідомлення: [вид, текст, пояснення-доповнення]
  var CASES = [
    {
      name: "Забута ;", file: "e1.c",
      code: ["#include <stdio.h>", "", "int main(void)", "{", "    printf(\"Дрон готовий\\n\")", "    return 0;", "}"],
      msg: [
        ["fn", "e1.c: In function 'main':"],
        ["diag", "e1.c:5:29: error: expected ';' before 'return'", "«Очікувалась ; перед return». Компілятор дійшов до return і зрозумів, що попередня інструкція не закінчилась."],
        ["src", "    5 |     printf(\"Дрон готовий\\n\")"],
        ["caret", "      |                             ^"],
        ["fix", "      |                             ;", "Компілятор навіть підказує, що вставити в це місце: ;"],
        ["src", "    6 |     return 0;"],
        ["caret", "      |     ~~~~~~", "Хвилька ~ підкреслює return — місце, де компілятор «спіткнувся». Але виправляти треба кінець рядка 5."]
      ],
      q: "Що треба виправити?",
      opts: ["Поставити ; у кінці рядка 5, після printf(...)", "Поставити ; на початку рядка 6", "Видалити return 0;", "Додати #include <stdio.h>"],
      ok: 0,
      why: "Кожна інструкція закінчується ;. Помилка часто знаходиться в кінці ПОПЕРЕДНЬОГО рядка, а не там, де компілятор спіткнувся."
    },
    {
      name: "Помилка в імені", file: "e2.c",
      code: ["#include <stdio.h>", "", "int main(void)", "{", "    int altitude = 35;", "    printf(\"%d\\n\", altitud);", "    return 0;", "}"],
      msg: [
        ["fn", "e2.c: In function 'main':"],
        ["diag", "e2.c:6:20: error: 'altitud' undeclared (first use in this function); did you mean 'altitude'?",
          "«altitud не оголошено (перше використання в цій функції); можливо, ти мав на увазі altitude?»"],
        ["src", "    6 |     printf(\"%d\\n\", altitud);"],
        ["caret", "      |                    ^~~~~~~"],
        ["fix", "      |                    altitude", "Підказка-виправлення: правильне ім'я, яке компілятор знайшов поруч."],
        ["diag", "e2.c:6:20: note: each undeclared identifier is reported only once for each function it appears in",
          "«Кожне неоголошене ім'я повідомляється лише раз для кожної функції» — щоб не засипати тебе однаковими помилками."],
        ["diag", "e2.c:5:9: warning: unused variable 'altitude' [-Wunused-variable]",
          "«Змінна altitude не використовується». Це НАСЛІДОК першої помилки: виправиш ім'я — і попередження зникне. Виправляй першу помилку першою."]
      ],
      q: "Яка справжня причина?",
      opts: ["Опечатка в імені змінної: altitud замість altitude", "Змінна altitude не має початкового значення", "Забули #include <stdio.h>", "Бракує ; після int altitude = 35"],
      ok: 0,
      why: "undeclared — ім'я, яке ніде не оголошено. Найчастіше це опечатка. Попередження про unused variable — лише наслідок."
    },
    {
      name: "Забули #include", file: "e3.c",
      code: ["int main(void)", "{", "    printf(\"Привіт\\n\");", "    return 0;", "}"],
      msg: [
        ["fn", "e3.c: In function 'main':"],
        ["diag", "e3.c:3:5: warning: implicit declaration of function 'printf' [-Wimplicit-function-declaration]",
          "«Неявне оголошення функції printf»: ти викликаєш функцію, про яку компілятор ще нічого не знає (її не оголошено)."],
        ["src", "    3 |     printf(\"Привіт\\n\");"],
        ["caret", "      |     ^~~~~~"],
        ["diag", "e3.c:1:1: note: include '<stdio.h>' or provide a declaration of 'printf'",
          "«Підключи <stdio.h> або напиши оголошення printf». Номер 1:1 — куди варто вставити #include."],
        ["fix", "  +++ |+#include <stdio.h>", "+++ і + — рядок, який компілятор пропонує ДОДАТИ на початок файлу."]
      ],
      q: "Що сталося?",
      opts: ["Забули #include <stdio.h>, тому printf не оголошена", "printf написано з помилкою", "Функції printf немає в мові C", "Бракує ; після printf"],
      ok: 0,
      why: "Оголошення printf лежить у stdio.h. gcc тут видає лише warning і програма збереться, але clang у режимі C11 видає error. Не ігноруй!"
    },
    {
      name: "Формат printf", file: "e7.c",
      code: ["#include <stdio.h>", "", "int main(void)", "{", "    int battery = 87;", "    printf(\"Заряд: %s\\n\", battery);", "    return 0;", "}"],
      msg: [
        ["diag", "e7.c:6:21: warning: format '%s' expects argument of type 'char *', but argument 2 has type 'int' [-Wformat=]",
          "«Формат %s очікує аргумент типу char * (рядок), а аргумент 2 має тип int». Аргумент 1 — сам рядок формату, аргумент 2 — battery."],
        ["src", "    6 |     printf(\"Заряд: %s\\n\", battery);"],
        ["caret", "      |                    ~^     ~~~~~~~", "Перша позначка — під %s, друга підкреслює battery: ось ці дві речі не збігаються."],
        ["types", "      |                     |     |"],
        ["types", "      |                     |     int", "Під кожною позначкою підписано тип: %s хоче char *, а battery — int."],
        ["types", "      |                     char *"],
        ["fix", "      |                    %d", "Підказка: для int правильний формат — %d."]
      ],
      q: "Як виправити?",
      opts: ["Замінити %s на %d — battery ціле число", "Замінити %s на %f", "Оголосити battery ще раз", "Додати \\n в кінець"],
      ok: 0,
      why: "Формат має відповідати типу: %d — int, %f — дробове, %s — рядок. Без виправлення програма, найімовірніше, впаде під час запуску."
    },
    {
      name: "undefined reference", file: "e6.c",
      code: ["#include <stdio.h>", "", "void print_status(void);", "", "int main(void)", "{", "    print_status();", "    return 0;", "}"],
      msg: [
        ["ld", "/usr/bin/ld: /tmp/cciHXVqf.o: in function `main':",
          "/usr/bin/ld — це ЛІНКЕР. Отже, компіляція пройшла, проблема на етапі склеювання. /tmp/cciHXVqf.o — тимчасовий об'єктний файл, який gcc зробив з e6.c; «in function main» — звідки був виклик."],
        ["ldref", "e6.c:(.text+0x9): undefined reference to `print_status'",
          "«Невизначене посилання на print_status»: виклик є, оголошення є (рядок 3), а тіла (коду) функції лінкер ніде не знайшов."],
        ["collect2", "collect2: error: ld returned 1 exit status"]
      ],
      q: "Чому програма не зібралась?",
      opts: ["Функцію оголосили й викликали, але її тіла немає (або файл .c не додано до збірки)", "Опечатка в #include <stdio.h>", "Забута ; після print_status()", "Функція print_status має повертати int"],
      ok: 0,
      why: "undefined reference — помилка лінкера. Рядок void print_status(void); лише обіцяє, що функція існує. Треба написати її тіло або додати до команди gcc файл, де воно є."
    },
    {
      name: "Немає main", file: "nm.c",
      code: ["int Main(void)", "{", "    return 0;", "}"],
      msg: [
        ["ld", "/usr/bin/ld: /usr/lib/gcc/x86_64-linux-gnu/13/../../../x86_64-linux-gnu/Scrt1.o: in function `_start':",
          "Знову лінкер. Scrt1.o — стартовий код бібліотеки C, його функція _start запускається першою і викликає main."],
        ["ldref", "(.text+0x1b): undefined reference to `main'",
          "«Невизначене посилання на main»: стартовий код шукає main, а її немає. Main з великої літери — це інше ім'я!"],
        ["collect2", "collect2: error: ld returned 1 exit status"]
      ],
      q: "Що не так?",
      opts: ["Немає функції main: написано Main, а C розрізняє регістр", "Забули #include <stdio.h>", "main має повертати 1", "Бракує ; після return 0"],
      ok: 0,
      why: "Програмі нема з чого почати. Імена в C чутливі до регістру: Main і main — різні функції. Те саме буде, якщо main взагалі забули."
    }
  ];

  var DIAG = /^(.*?):(\d+):(\d+): (error|warning|note): (.*?)( \[-W[^\]]+\])?$/;

  function segs(line, c) {
    var kind = line[0], t = line[1], x = line[2];
    if (kind === "diag") {
      var m = DIAG.exec(t);
      var r = [
        { t: m[1], k: "file", x: "Ім'я файлу з проблемою: " + m[1] + ". У проєкті файлів багато — тому ім'я завжди на початку." },
        { t: ":" },
        { t: m[2] + ":" + m[3], k: "loc", x: "Рядок " + m[2] + ", колонка " + m[3] + " (номер символу в рядку, рахується з 1). " +
          "Відкрий файл на рядку " + m[2] + ". Справжня причина іноді трохи раніше.", line: +m[2] },
        { t: ": " },
        { t: m[4], k: "type-" + m[4], x: TYPE_X[m[4]] },
        { t: ": " },
        { t: m[5], k: "text", x: x }
      ];
      if (m[6]) { r.push({ t: " " }); r.push({ t: m[6].slice(1), k: "flag", x: X.flag }); }
      return r;
    }
    if (kind === "src") {
      var i = t.indexOf("|");
      return [{ t: t.slice(0, i + 1), k: "src", x: X.src, line: parseInt(t, 10) }, { t: t.slice(i + 1), k: "src", x: X.src, line: parseInt(t, 10) }];
    }
    if (kind === "caret" || kind === "fix" || kind === "types") {
      var j = t.indexOf("|"), pre = t.slice(0, j + 1), rest = t.slice(j + 1);
      if (kind === "fix" && t.indexOf("+++") >= 0) { pre = ""; rest = t; }
      var lead = /^\s*/.exec(rest)[0];
      return [{ t: pre + lead }, { t: rest.slice(lead.length), k: kind, x: x || (kind === "caret" ? X.caret : "") }];
    }
    if (kind === "ldref") {
      var k = t.indexOf(": ");
      return [{ t: t.slice(0, k), k: "ldobj", x: X.ldobj }, { t: ": " }, { t: t.slice(k + 2), k: "text", x: x }];
    }
    if (kind === "collect2") return [{ t: t, k: "collect2", x: X.collect2 }];
    return [{ t: t, k: kind, x: x || X[kind] }];
  }

  EDC.register("gcc-error-decoder", "розбір повідомлень gcc", function (body) {
    body.classList.add("wid-gcc-error-decoder");
    body.appendChild(h("style", null,
      ".wid-gcc-error-decoder .ge-msg{white-space:pre;word-break:normal;overflow-x:auto;min-height:0;font-size:13px}" +
      ".wid-gcc-error-decoder .ge-seg{font:inherit;color:inherit;background:none;border:0;border-bottom:1px dotted color-mix(in srgb,var(--term-text) 50%,transparent);padding:0;margin:0;cursor:pointer;white-space:pre;border-radius:2px}" +
      ".wid-gcc-error-decoder .ge-seg:hover,.wid-gcc-error-decoder .ge-seg.on{background:color-mix(in srgb,var(--accent) 45%,transparent);color:var(--term-text)}" +
      ".wid-gcc-error-decoder .k-type-error,.wid-gcc-error-decoder .k-collect2{color:color-mix(in srgb,var(--bad) 55%,var(--term-text));font-weight:700}" +
      ".wid-gcc-error-decoder .k-type-warning{color:color-mix(in srgb,var(--warn) 60%,var(--term-text));font-weight:700}" +
      ".wid-gcc-error-decoder .k-type-note{color:color-mix(in srgb,var(--accent) 50%,var(--term-text));font-weight:700}" +
      ".wid-gcc-error-decoder .k-caret,.wid-gcc-error-decoder .k-fix{color:color-mix(in srgb,var(--good) 50%,var(--term-text));font-weight:700}" +
      ".wid-gcc-error-decoder .k-file,.wid-gcc-error-decoder .k-loc{font-weight:700}" +
      ".wid-gcc-error-decoder .ge-x{padding:10px 12px;border-radius:10px;background:var(--accent-soft);margin:8px 0;min-height:44px}" +
      ".wid-gcc-error-decoder .ge-tabs .btn[aria-pressed=true],.wid-gcc-error-decoder .ge-mode .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}" +
      ".wid-gcc-error-decoder .ge-opts{display:flex;flex-direction:column;gap:6px;align-items:stretch}" +
      ".wid-gcc-error-decoder .ge-opts .btn{text-align:left}" +
      ".wid-gcc-error-decoder .ge-lbl{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;margin-top:10px}"));

    var st = EDC.store("gcc-error-decoder", { i: 0, mode: "read", ans: {} });
    var S = st.get();
    var cur = Math.max(0, Math.min(CASES.length - 1, S.i | 0));
    var mode = S.mode === "quiz" ? "quiz" : "read";
    var ans = S.ans || {};
    var order = {};

    body.appendChild(h("p", { class: "w-hint" },
      "Обери помилку. У режимі «Розбір» клацай по частинах повідомлення (підкреслені) — побачиш, що кожна означає. " +
      "У режимі «Вгадай причину» спершу подумай сам. Усі повідомлення — справжні, з gcc 13 (Ubuntu 24.04), як в уроці."));

    var bRead = h("button", { type: "button", class: "btn", onclick: function () { mode = "read"; render(); } }, "Розбір");
    var bQuiz = h("button", { type: "button", class: "btn", onclick: function () { mode = "quiz"; render(); } }, "Вгадай причину");
    body.appendChild(h("div", { class: "w-row ge-mode", role: "group", "aria-label": "Режим" }, bRead, bQuiz));
    var tabs = h("div", { class: "w-row ge-tabs", role: "group", "aria-label": "Помилка" });
    var tabBtns = CASES.map(function (c, i) {
      var b = h("button", { type: "button", class: "btn", onclick: function () { cur = i; render(); } }, (i + 1) + ". " + c.name);
      tabs.appendChild(b);
      return b;
    });
    body.appendChild(tabs);

    var codeLbl = h("div", { class: "ge-lbl" });
    var code = h("div", { class: "w-code" });
    var msgLbl = h("div", { class: "ge-lbl", style: "text-transform:none;letter-spacing:0;font-family:var(--mono);font-size:13px" });
    var msg = h("div", { class: "w-term ge-msg" });
    var expl = h("div", { class: "ge-x", "aria-live": "polite" });
    var quiz = h("div");
    body.appendChild(codeLbl); body.appendChild(code);
    body.appendChild(msgLbl); body.appendChild(msg);
    body.appendChild(expl); body.appendChild(quiz);
    var score = h("p", { class: "w-hint" });
    body.appendChild(score);

    function hiLine(n) {
      Array.prototype.forEach.call(code.children, function (el, i) { el.classList.toggle("hit", i + 1 === n); });
    }
    function shuffled(c, i) {
      if (!order[i]) {
        var a = c.opts.map(function (_, k) { return k; });
        for (var k = a.length - 1; k > 0; k--) { var r = Math.floor(Math.random() * (k + 1)); var t = a[k]; a[k] = a[r]; a[r] = t; }
        order[i] = a;
      }
      return order[i];
    }
    function render() {
      st.set({ i: cur, mode: mode, ans: ans });
      var c = CASES[cur];
      bRead.setAttribute("aria-pressed", mode === "read" ? "true" : "false");
      bQuiz.setAttribute("aria-pressed", mode === "quiz" ? "true" : "false");
      tabBtns.forEach(function (b, i) { b.setAttribute("aria-pressed", i === cur ? "true" : "false"); });
      codeLbl.textContent = "Код: " + c.file;
      code.textContent = "";
      c.code.forEach(function (l, i) { code.appendChild(h("span", { class: "ln" }, ("  " + (i + 1)).slice(-2) + "  " + (l || ""))); });
      msgLbl.textContent = "$ gcc -std=c11 -Wall -Wextra " + c.file + " -o " + c.file.replace(".c", "");
      msg.textContent = "";
      msg.scrollLeft = 0;
      var first = null;
      c.msg.forEach(function (line) {
        var row = h("div");
        segs(line, c).forEach(function (s) {
          if (!s.k || !s.x) { row.appendChild(document.createTextNode(s.t)); return; }
          var b = h("button", { type: "button", class: "ge-seg k-" + s.k, title: "Що це означає?" }, s.t);
          b.addEventListener("click", function () {
            Array.prototype.forEach.call(msg.querySelectorAll(".ge-seg.on"), function (o) { o.classList.remove("on"); });
            b.classList.add("on");
            expl.textContent = "";
            expl.appendChild(h("b", null, s.t.trim() + " — "));
            expl.appendChild(document.createTextNode(s.x));
            hiLine(s.line || 0);
            var m = /:(\d+):\d+:/.exec(line[1]);
            if (!s.line && m) hiLine(+m[1]);
          });
          if (!first && s.k === "loc") first = b;
          row.appendChild(b);
        });
        msg.appendChild(row);
      });
      hiLine(0);
      quiz.textContent = "";
      if (mode === "read") {
        expl.hidden = false;
        expl.textContent = "Клацни на будь-яку підкреслену частину повідомлення вище." + (first ? " Почни з номера рядка й колонки." : " Почни з /usr/bin/ld.");
      } else {
        var a = ans[cur];
        expl.hidden = a === undefined;
        expl.textContent = a === undefined ? "" : (a === c.ok ? "Правильно! " : "Не зовсім. ") + c.why;
        quiz.appendChild(h("div", { style: "font-weight:600;margin:8px 0" }, c.q));
        var box = h("div", { class: "ge-opts" });
        shuffled(c, cur).forEach(function (k) {
          var cls = "btn";
          if (a !== undefined && k === c.ok) cls += " good";
          else if (a === k) cls += " bad";
          box.appendChild(h("button", { type: "button", class: cls, "data-opt": String(k), "aria-pressed": a === k ? "true" : "false",
            onclick: function () { ans[cur] = k; render(); } }, c.opts[k]));
        });
        quiz.appendChild(box);
        if (a !== undefined && cur < CASES.length - 1) {
          quiz.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn primary", onclick: function () { cur++; render(); } }, "Наступна помилка →")));
        }
      }
      var answered = Object.keys(ans).length, right = Object.keys(ans).filter(function (k) { return ans[k] === CASES[k].ok; }).length;
      score.textContent = answered ? "Вгадано " + right + " з " + answered + " (усього " + CASES.length + "). " : "";
      if (answered) score.appendChild(h("button", { type: "button", class: "btn", onclick: function () { ans = {}; order = {}; render(); } }, "Скинути відповіді"));
    }
    render();
  });
})();
