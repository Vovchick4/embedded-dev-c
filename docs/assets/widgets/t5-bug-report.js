/* Тема 5, урок 8: конструктор баг-репорту за шаблоном code/lesson08/.github/ISSUE_TEMPLATE/bug_report.md,
 * перевірка якості і життєвий цикл тікета (Kanban). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-bug-report";
  var CSS =
    ".wid-t5-bug-report .br-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 14px}" +
    "@media (max-width:640px){.wid-t5-bug-report .br-grid{grid-template-columns:minmax(0,1fr)}}" +
    ".wid-t5-bug-report .br-f{display:flex;flex-direction:column;gap:3px}" +
    ".wid-t5-bug-report .br-f.wide{grid-column:1/-1}" +
    ".wid-t5-bug-report .br-f label{font-size:14px;font-weight:600}" +
    ".wid-t5-bug-report .br-f small{color:var(--muted);font-size:12.5px}" +
    ".wid-t5-bug-report textarea{font:14px/1.45 var(--mono);min-height:64px;resize:vertical;width:100%;box-sizing:border-box}" +
    ".wid-t5-bug-report input[type=text]{width:100%;box-sizing:border-box}" +
    ".wid-t5-bug-report .br-checks{list-style:none;padding:0;margin:6px 0;font-size:14px}" +
    ".wid-t5-bug-report .br-checks li{padding:2px 0}" +
    ".wid-t5-bug-report .br-checks li.y::before{content:'✓ ';color:var(--good);font-weight:700}" +
    ".wid-t5-bug-report .br-checks li.n::before{content:'✗ ';color:var(--bad);font-weight:700}" +
    ".wid-t5-bug-report .br-checks li.w::before{content:'⚠ ';color:var(--warn);font-weight:700}" +
    ".wid-t5-bug-report .br-bar{height:10px;border-radius:5px;background:var(--surface-2);overflow:hidden}" +
    ".wid-t5-bug-report .br-bar i{display:block;height:100%;transition:width .3s}" +
    ".wid-t5-bug-report pre.br-md{font:12.5px/1.45 var(--mono);background:var(--code-bg);border-radius:8px;padding:10px;max-height:260px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}" +
    ".wid-t5-bug-report .br-box{border:1px solid var(--line);border-radius:10px;padding:10px 12px;margin-top:12px}" +
    ".wid-t5-bug-report h4{margin:2px 0 8px;font-size:15px}" +
    ".wid-t5-bug-report .kb{display:flex;gap:6px;overflow-x:auto;padding-bottom:6px}" +
    ".wid-t5-bug-report .kb-col{flex:0 0 118px;background:var(--surface-2);border-radius:8px;padding:6px;min-height:92px;border:2px dashed transparent}" +
    ".wid-t5-bug-report .kb-col.over{border-color:var(--accent)}" +
    ".wid-t5-bug-report .kb-col.side{background:var(--warn-soft)}" +
    ".wid-t5-bug-report .kb-col h5{margin:0 0 6px;font-size:12.5px}" +
    ".wid-t5-bug-report .kb-card{background:var(--surface);border:1px solid var(--accent);border-radius:6px;padding:6px;font-size:12px;cursor:grab;overflow-wrap:anywhere}" +
    ".wid-t5-bug-report .kb-moves{display:flex;flex-wrap:wrap;gap:6px}";

  var VAGUE = /не\s*працю|глюч|злама|проблем|(^|[^а-яіїєґ])баг(?![а-яіїєґ])|терміново|допоможіть|!!|(^|\s)не\s+так(\s|$)|щось/i;
  var SECRET = /(password|passwd|пароль|token|токен|secret|ghp_[A-Za-z0-9]|bearer\s|api[_-]?key)/i;
  var FIELDS = [
    ["title", "Заголовок", "[BUG] <компонент>: <що не так, коротко>", "text"],
    ["summary", "Короткий опис", "Одне-два речення: що зламано і де", "area"],
    ["steps", "Кроки відтворення (кожен з нового рядка)", "Інша людина має пройти їх без питань до тебе; точні значення", "area"],
    ["expected", "Очікуваний результат", "Що мало статися (вимога, документація)", "area"],
    ["actual", "Фактичний результат", "Точні числа, текст помилки", "area"],
    ["freq", "Як часто відтворюється", "", "sel", ["", "завжди", "3 з 3", "приблизно 1 з 5", "один раз"]],
    ["severity", "Severity (наслідки)", "оцінює той, хто знайшов", "sel", ["", "critical", "major", "minor", "trivial"]],
    ["priority", "Priority (терміновість)", "вирішує команда", "sel", ["", "high", "medium", "low"]],
    ["version", "Версія / коміт", "git rev-parse --short HEAD", "text"],
    ["os", "ОС", "Ubuntu 24.04 у WSL2 / macOS 15", "text"],
    ["tools", "Компілятор / інструменти", "gcc 13.3, ArduPilot SITL 4.5", "text"],
    ["hw", "Залізо", "Nucleo-F446RE або «тільки SITL»", "text"],
    ["logs", "Логи і вкладення", "Без паролів, токенів і особистих даних!", "area"],
    ["extra", "Додатково", "Здогадка про причину, обхід, пов'язані тікети (#12)", "area"]
  ];
  var BAD = { title: "Батарея глючить!!!", summary: "Показує неправильно, терміново подивіться.", steps: "", expected: "", actual: "", freq: "", severity: "", priority: "", version: "", os: "", tools: "", hw: "", logs: "", extra: "" };
  var GOOD = {
    title: "[BUG] Монітор батареї: заряд 3S показується східцями по ~1 В (77% для повної батареї)",
    summary: "Функція battery_percent у buggy.c показує 77% для повної батареї 3S (12.60 В), а для розрядженої — від'ємне число.",
    steps: "Зібрати buggy.c (коміт a1b2c3d): gcc -std=c11 -Wall -Wextra buggy.c -o buggy\nПодати напругу 12600, 12450, 12050 мВ, cells = 3 (масив samples у main)\nПодивитися рядок для 9900 мВ",
    expected: "100%, 94%, 79% (лінійно 3.30–4.20 В на банку, специфікація в коментарі battery_percent); для 9900 мВ — 0%.",
    actual: "77%, 77%, 77%. При 9900 мВ — −33%. Відсотки змінюються стрибками лише на межі цілих вольт.",
    freq: "завжди", severity: "major", priority: "high", version: "a1b2c3d", os: "Ubuntu 24.04 (WSL2)", tools: "gcc 13.3", hw: "тільки ПК (модульний тест)",
    logs: "$ ./buggy\nнапруга     заряд  стан\n12.60 V    77%   ok\n12.45 V    77%   ok\n12.5 V    77%   ok\n9.90 V    -33%   LOW", extra: "Здогадка: millivolts / 1000 — ціле ділення, дробова частина вольтів губиться."
  };
  var STATES = [["new", "New"], ["triage", "Triage"], ["need", "Need info"], ["todo", "To Do"], ["prog", "In progress"], ["review", "Review"], ["qa", "Testing / QA"], ["done", "Done"], ["closed", "Won't fix / Duplicate / Cannot reproduce"]];
  var MOVES = { "new": ["triage"], triage: ["todo", "need", "closed"], need: ["triage"], todo: ["prog"], prog: ["review"], review: ["qa", "prog"], qa: ["done", "prog"], done: [], closed: [] };
  function sname(k) { return STATES.filter(function (s) { return s[0] === k; })[0][1]; }

  function checks(d) {
    var steps = d.steps.split("\n").filter(function (s) { return s.trim(); });
    var r = [];
    function c(okv, text, warn) { r.push([okv ? "y" : warn ? "w" : "n", text]); }
    c(d.title.trim().length >= 15, "Заголовок не порожній і не з двох слів (≥ 15 символів)");
    c(/:/.test(d.title), "У заголовку є компонент: «Компонент: симптом»");
    c(d.title.trim() && !VAGUE.test(d.title), "Без розмитих слів («глючить», «не працює», «!!!», «терміново»)");
    c(d.title.trim() && !(d.title.length > 6 && d.title === d.title.toUpperCase() && /[A-ZА-ЯІЇЄ]/.test(d.title)), "Заголовок не КАПСОМ");
    c(steps.length >= 2, "Щонайменше 2 нумеровані кроки (зараз " + steps.length + ")");
    c(/\d/.test(d.steps), "У кроках є точні значення (числа, коміт, команда)");
    c(d.expected.trim().length > 0, "Є очікуваний результат");
    c(d.actual.trim().length > 0, "Є фактичний результат");
    c(!d.expected.trim() || d.expected.trim() !== d.actual.trim(), "Очікуване ≠ фактичне (інакше це не баг)");
    c(!!d.freq, "Указано, як часто відтворюється");
    c(d.version.trim() && d.os.trim(), "Середовище: версія/коміт і ОС");
    c(!!d.severity, "Вибрано severity");
    c(!SECRET.test(d.logs + d.extra + d.actual + d.steps), "У тексті немає паролів/токенів", true);
    return r;
  }
  function markdown(d) {
    var steps = d.steps.split("\n").filter(function (s) { return s.trim(); });
    var L = ["# " + (d.title || "[BUG] <компонент>: <що не так>"), "", "## Короткий опис", "", d.summary || "_(не заповнено)_", "", "## Кроки відтворення", ""];
    if (!steps.length) L.push("1. _(не заповнено)_");
    steps.forEach(function (s, i) { L.push((i + 1) + ". " + s.trim().replace(/^\d+[.)]\s*/, "")); });
    L.push("", "## Очікуваний результат", "", d.expected || "_(не заповнено)_", "", "## Фактичний результат", "", d.actual || "_(не заповнено)_",
      "", "## Як часто відтворюється", "", d.freq || "_(не заповнено)_", "", "## Середовище", "",
      "- Версія / коміт: " + (d.version || "?"), "- ОС: " + (d.os || "?"), "- Компілятор / інструменти: " + (d.tools || "?"), "- Залізо: " + (d.hw || "?"),
      "", "## Логи і вкладення", "", "```", d.logs || "вставте лог тут", "```", "", "## Severity", "", (d.severity || "?") + (d.priority ? " (priority: " + d.priority + ")" : ""));
    if (d.extra) L.push("", "## Додатково", "", d.extra);
    return L.join("\n");
  }

  EDC.register(ID, "конструктор баг-репорту і життєвий цикл тікета", function (body) {
    var st = EDC.store(ID, { d: {}, state: "new", comment: "" });
    var S = st.get();
    var d = {};
    FIELDS.forEach(function (f) { d[f[0]] = (S.d && typeof S.d[f[0]] === "string") ? S.d[f[0]] : ""; });
    var state = S.state || "new";
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" }, "Заповни баг-репорт за шаблоном уроку — нижче — перевірка якості. Почни з поганого прикладу і виправ його, або подивись хороший."));
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn bad", onclick: function () { load(BAD); } }, "Поганий приклад"),
      h("button", { type: "button", class: "btn good", onclick: function () { load(GOOD); } }, "Хороший приклад"),
      h("button", { type: "button", class: "btn", onclick: function () { var e = {}; FIELDS.forEach(function (f) { e[f[0]] = ""; }); load(e); } }, "Очистити")));
    var grid = h("div", { class: "br-grid" });
    wrap.appendChild(grid);
    var els = {};
    FIELDS.forEach(function (f) {
      var id = ID + "-" + f[0], el;
      if (f[3] === "area") el = h("textarea", { id: id, rows: f[0] === "steps" || f[0] === "logs" ? "4" : "2", spellcheck: "false" });
      else if (f[3] === "sel") el = h("select", { id: id }, f[4].map(function (o) { return h("option", { value: o }, o || "— вибери —"); }));
      else el = h("input", { type: "text", id: id, spellcheck: "false", autocomplete: "off" });
      el.value = d[f[0]];
      el.addEventListener("input", function () { d[f[0]] = el.value; update(); });
      el.addEventListener("change", function () { d[f[0]] = el.value; update(); });
      els[f[0]] = el;
      var wide = ["title", "summary", "steps", "logs", "extra"].indexOf(f[0]) >= 0;
      grid.appendChild(h("div", { class: "br-f" + (wide ? " wide" : "") }, h("label", { for: id }, f[1]), el, f[2] ? h("small", {}, f[2]) : null));
    });

    var qBox = h("div", { class: "br-box" });
    var score = h("div", { role: "status", style: "font-weight:700" }), bar = h("i", {}), list = h("ul", { class: "br-checks" });
    qBox.appendChild(h("h4", {}, "Перевірка якості"));
    qBox.appendChild(score); qBox.appendChild(h("div", { class: "br-bar" }, bar)); qBox.appendChild(list);
    wrap.appendChild(qBox);

    var mdBox = h("div", { class: "br-box" });
    var md = h("pre", { class: "br-md", tabindex: "0", "aria-label": "Markdown для GitHub Issue" });
    var copyMsg = h("span", { class: "w-hint", role: "status" });
    mdBox.appendChild(h("h4", {}, "Markdown для GitHub Issue"));
    mdBox.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn primary", onclick: copy }, "Скопіювати як Markdown"), copyMsg));
    mdBox.appendChild(md);
    wrap.appendChild(mdBox);

    // ---- Kanban ----
    var kbBox = h("div", { class: "br-box" });
    kbBox.appendChild(h("h4", {}, "Життєвий цикл тікета"));
    kbBox.appendChild(h("p", { class: "w-hint" }, "Перетягни картку в іншу колонку або натискай кнопки. Дозволені лише переходи зі схеми уроку; закривати — з коментарем."));
    var board = h("div", { class: "kb" });
    var moves = h("div", { class: "kb-moves" });
    var cmt = h("input", { type: "text", id: ID + "-cmt", placeholder: "Fixed in v1.4.3 (commit 9c1d2e4), checked with test_battery.c", value: S.comment || "" });
    var kbMsg = h("div", { role: "status", class: "w-hint", style: "min-height:1.4em" });
    kbBox.appendChild(h("div", { style: "overflow-x:auto" }, board));
    kbBox.appendChild(h("div", { class: "br-f" }, h("label", { for: ID + "-cmt" }, "Коментар при закритті"), cmt));
    kbBox.appendChild(h("div", { class: "w-row" }, h("span", { class: "w-hint" }, "Перехід:"), moves));
    kbBox.appendChild(kbMsg);
    kbBox.appendChild(h("button", { type: "button", class: "btn", onclick: function () { go("new", true); kbMsg.textContent = "Новий тікет."; } }, "Почати заново"));
    wrap.appendChild(kbBox);
    cmt.addEventListener("input", function () { save(); });

    function go(to, force) {
      if (!force && MOVES[state].indexOf(to) < 0) {
        kbMsg.className = "w-bad";
        kbMsg.textContent = "З «" + sname(state) + "» не можна одразу в «" + sname(to) + "». Можна: " + (MOVES[state].map(sname).join(", ") || "нікуди — тікет закрито");
        return;
      }
      if (!force && (to === "done" || to === "closed") && !cmt.value.trim()) {
        kbMsg.className = "w-bad";
        kbMsg.textContent = "Закривають з коментарем: що зроблено, в якій версії, як перевірено (або чому Won't fix / Duplicate).";
        cmt.focus();
        return;
      }
      var tips = { triage: "Тріаж: чи це баг, чи не дубль, severity/priority, кому віддати.", need: "Чекаємо відповіді автора (додай мітку needs-info).",
        todo: "Прийнято, чекає черги.", prog: "Є виконавець (assignee).", review: "Pull request на рев'ю. У коміті: «Fixes #12».",
        qa: "Перевірка виправлення.", done: "Готово! Коміт з «Fixes #12» сам закриє issue після злиття в main.", closed: "Закрито без змін у коді — з поясненням.", "new": "" };
      state = to; save();
      kbMsg.className = "w-ok";
      if (!force) kbMsg.textContent = "→ " + sname(to) + ". " + tips[to];
      drawBoard();
    }
    function drawBoard() {
      board.innerHTML = ""; moves.innerHTML = "";
      STATES.forEach(function (s) {
        var col = h("div", { class: "kb-col" + (s[0] === "need" || s[0] === "closed" ? " side" : ""), "data-st": s[0] }, h("h5", {}, s[1]));
        col.addEventListener("dragover", function (e) { e.preventDefault(); col.classList.add("over"); });
        col.addEventListener("dragleave", function () { col.classList.remove("over"); });
        col.addEventListener("drop", function (e) { e.preventDefault(); col.classList.remove("over"); go(s[0]); });
        if (s[0] === state) {
          var card = h("div", { class: "kb-card", draggable: "true" }, "#12 " + (d.title || "(без заголовка)"));
          card.addEventListener("dragstart", function (e) { try { e.dataTransfer.setData("text/plain", "ticket"); } catch (x) { /* ок */ } });
          col.appendChild(card);
        }
        board.appendChild(col);
      });
      MOVES[state].forEach(function (to) { moves.appendChild(h("button", { type: "button", class: "btn", "data-to": to, onclick: function () { go(to); } }, "→ " + sname(to))); });
      if (!MOVES[state].length) moves.appendChild(h("span", { class: "w-hint" }, "тікет закрито"));
    }

    function save() { st.set({ d: d, state: state, comment: cmt.value }); }
    function load(src) { FIELDS.forEach(function (f) { d[f[0]] = src[f[0]]; els[f[0]].value = src[f[0]]; }); update(); }
    function update() {
      var r = checks(d), good = r.filter(function (x) { return x[0] === "y"; }).length;
      var pct = Math.round(100 * good / r.length);
      score.textContent = "Якість: " + good + " з " + r.length + (pct === 100 ? " — розробник відтворить за 5 хвилин" : pct < 40 ? " — такий тікет повернуть з «Need info»" : "");
      score.className = pct === 100 ? "w-ok" : pct < 40 ? "w-bad" : "";
      bar.style.width = pct + "%";
      bar.style.background = pct === 100 ? "var(--good)" : pct < 40 ? "var(--bad)" : "var(--warn)";
      list.innerHTML = "";
      r.forEach(function (x) { list.appendChild(h("li", { class: x[0] }, x[1])); });
      md.textContent = markdown(d);
      save();
      var card = board.querySelector(".kb-card");
      if (card) card.textContent = "#12 " + (d.title || "(без заголовка)");
    }
    function copy() {
      var text = markdown(d);
      function fallback() {
        try {
          var ta = h("textarea", { style: "position:fixed;left:-9999px;top:0", "aria-hidden": "true" });
          ta.value = text; document.body.appendChild(ta); ta.select();
          var okc = document.execCommand && document.execCommand("copy");
          document.body.removeChild(ta);
          copyMsg.textContent = okc ? "Скопійовано. Встав у New issue на GitHub." : "Не вдалося — виділи текст нижче і скопіюй вручну.";
        } catch (e) { copyMsg.textContent = "Не вдалося — виділи текст нижче і скопіюй вручну."; }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { copyMsg.textContent = "Скопійовано. Встав у New issue на GitHub."; }, fallback);
        } else fallback();
      } catch (e) { fallback(); }
    }
    update();
    drawBoard();
  });
})();
