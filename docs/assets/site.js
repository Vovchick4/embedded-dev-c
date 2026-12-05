/* Embedded Dev C — спільна логіка сайту: навігація, прогрес, код, вправи, самоперевірка, віджети.
 * Прогрес зберігається тільки в браузері слухача (localStorage); якщо сховище недоступне —
 * сайт працює, просто нічого не запам'ятовує. */
(function () {
  "use strict";

  // ---------- Сховище ----------
  var KEY = "edc-progress-v1";
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
  }
  function save(s) {
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* приватний режим — ок */ }
  }
  var state = load();
  state.lessons = state.lessons || {};
  state.ex = state.ex || {};
  state.quiz = state.quiz || {};
  state.w = state.w || {};

  var L = window.LESSON || { topic: "", id: "", lessons: [] };
  var lkey = L.topic + ":" + L.id;

  // ---------- Допоміжне для віджетів ----------
  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k === "html") el.innerHTML = v;
        else if (k.slice(0, 2) === "on" && typeof v === "function") el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      if (Array.isArray(c)) c.forEach(function (x) { if (x) el.appendChild(typeof x === "string" ? document.createTextNode(x) : x); });
      else el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return el;
  }

  var registry = {};
  window.EDC = {
    h: h,
    /** Зареєструвати віджет: EDC.register("int-overflow", "Назва", function (body, api) { ... }) */
    register: function (id, title, fn) { registry[id] = { title: title, fn: fn }; },
    /** Стан віджета, що переживає перезавантаження сторінки. */
    store: function (id, def) {
      return {
        get: function () { return state.w[id] !== undefined ? state.w[id] : def; },
        set: function (v) { state.w[id] = v; save(state); }
      };
    },
    escape: function (s) {
      return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; });
    }
  };

  function mountWidgets() {
    document.querySelectorAll(".widget[data-widget]").forEach(function (box) {
      var w = registry[box.dataset.widget];
      if (!w) return;
      box.innerHTML = "";
      box.appendChild(h("div", { class: "w-head" }, "Інтерактив: " + w.title));
      var body = h("div", { class: "w-body" });
      box.appendChild(body);
      try {
        w.fn(body, { id: box.dataset.widget });
      } catch (e) {
        body.textContent = "Не вдалося запустити інтерактивний приклад.";
        if (window.console) console.error(e);
      }
    });
  }

  // ---------- Тема ----------
  function setupTheme() {
    var btn = document.querySelector(".theme-toggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var root = document.documentElement;
      var cur = root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
      var next = cur === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("edc-theme", next); } catch (e) { /* ок */ }
    });
  }

  // ---------- Мобільне меню ----------
  function setupNav() {
    var btn = document.querySelector(".nav-toggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      var open = document.body.classList.toggle("nav-open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.querySelector(".content").addEventListener("click", function () {
      document.body.classList.remove("nav-open");
      btn.setAttribute("aria-expanded", "false");
    });
  }

  // ---------- Прогрес ----------
  function topicDone() {
    return L.lessons.filter(function (id) { return state.lessons[L.topic + ":" + id]; }).length;
  }
  function paintProgress() {
    document.querySelectorAll("li[data-lesson]").forEach(function (li) {
      li.classList.toggle("done", !!state.lessons[L.topic + ":" + li.dataset.lesson]);
    });
    var mini = document.querySelector(".progress-mini");
    if (mini && L.lessons.length) mini.textContent = "Пройдено " + topicDone() + " з " + L.lessons.length;
    var tp = document.querySelector(".topic-progress");
    if (tp && L.lessons.length) {
      var pct = Math.round(100 * topicDone() / L.lessons.length);
      tp.innerHTML = "";
      tp.appendChild(h("div", { class: "bar", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 },
        h("i", { style: "width:" + pct + "%" })));
      tp.appendChild(h("p", { class: "muted" }, "Твій прогрес: " + topicDone() + " з " + L.lessons.length + " уроків"));
    }
    var b = document.querySelector(".lesson-done");
    if (b) {
      var on = !!state.lessons[lkey];
      b.classList.toggle("on", on);
      b.textContent = on ? "✓ Урок пройдено" : "Позначити урок як пройдений";
      b.setAttribute("aria-pressed", on ? "true" : "false");
    }
  }
  function setupDone() {
    var b = document.querySelector(".lesson-done");
    if (!b) return;
    b.addEventListener("click", function () {
      if (state.lessons[lkey]) delete state.lessons[lkey]; else state.lessons[lkey] = Date.now();
      save(state);
      paintProgress();
    });
  }

  // ---------- Код ----------
  function setupCode() {
    document.querySelectorAll(".content .hl").forEach(function (box) {
      // Блок одразу після «Що маєш побачити» — це вивід програми
      var prev = box.previousElementSibling;
      if (prev && /Що маєш побачити|Що побачиш|Вивід/i.test(prev.textContent) && prev.textContent.length < 160) {
        box.classList.add("output");
      }
      var pre = box.querySelector("pre");
      if (!pre || box.classList.contains("output")) return;
      var btn = h("button", { class: "copy-btn", type: "button" }, "Скопіювати");
      btn.addEventListener("click", function () {
        var text = pre.innerText;
        var done = function () { btn.textContent = "Скопійовано"; setTimeout(function () { btn.textContent = "Скопіювати"; }, 1400); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
        } else { fallbackCopy(text); done(); }
      });
      box.appendChild(btn);
    });
  }
  function fallbackCopy(text) {
    var ta = h("textarea", { style: "position:fixed;left:-9999px" });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) { /* ок */ }
    ta.remove();
  }

  // ---------- Вправи: чекліст ----------
  function setupExercises() {
    var sec = document.querySelector(".sec-exercises");
    if (!sec) return;
    var table = sec.querySelector("table");
    if (!table) return;
    var done = state.ex[lkey] || [];
    var headRow = table.querySelector("thead tr");
    if (headRow) headRow.insertBefore(h("th", { title: "Зроблено" }, "✓"), headRow.firstChild);
    var rows = table.querySelectorAll("tbody tr");
    var info = h("p", { class: "ex-progress" });
    function paint() {
      info.textContent = "Позначено зробленими: " + done.length + " з " + rows.length +
        (done.length === rows.length && rows.length ? " — чудово, урок можна позначати як пройдений!" : "");
    }
    rows.forEach(function (tr, i) {
      var cb = h("input", { type: "checkbox", "aria-label": "Вправа " + (i + 1) + " зроблена" });
      cb.checked = done.indexOf(i) >= 0;
      tr.classList.toggle("ex-done", cb.checked);
      cb.addEventListener("change", function () {
        if (cb.checked) { if (done.indexOf(i) < 0) done.push(i); } else { done = done.filter(function (x) { return x !== i; }); }
        state.ex[lkey] = done;
        save(state);
        tr.classList.toggle("ex-done", cb.checked);
        paint();
      });
      tr.insertBefore(h("td", { class: "ex-check" }, cb), tr.firstChild);
    });
    table.parentNode.insertBefore(info, table.nextSibling);
    paint();
  }

  // ---------- Перевір себе ----------
  function setupQuiz() {
    var sec = document.querySelector(".sec-quiz");
    if (!sec) return;
    var items = sec.querySelectorAll("ol > li");
    if (!items.length) return;
    var marks = state.quiz[lkey] || {};
    var score = h("div", { class: "quiz-score", "aria-live": "polite" });
    function paintScore() {
      var known = 0, answered = 0;
      Object.keys(marks).forEach(function (k) { answered++; if (marks[k]) known++; });
      score.textContent = answered === 0 ? "Спробуй відповісти подумки, потім відкрий відповідь і чесно оціни себе." :
        "Ти знав " + known + " з " + items.length + (answered < items.length ? " (оцінено " + answered + ")" : "") +
        (answered === items.length ? (known === items.length ? " — відмінно!" : " — перечитай теорію для решти і спробуй ще.") : "");
    }
    items.forEach(function (li, i) {
      var det = li.querySelector("details");
      if (!det) return;
      li.classList.add("quiz-item");
      var answer = h("div", { class: "quiz-answer", hidden: true });
      Array.prototype.slice.call(det.childNodes).forEach(function (n) {
        if (!(n.nodeType === 1 && n.tagName === "SUMMARY")) answer.appendChild(n);
      });
      det.replaceWith(answer);
      var showBtn = h("button", { class: "btn primary", type: "button" }, "Показати відповідь");
      var knew = h("button", { class: "btn good", type: "button", hidden: true }, "Я знав");
      var didnt = h("button", { class: "btn bad", type: "button", hidden: true }, "Не знав");
      function mark(v) {
        marks[i] = v;
        state.quiz[lkey] = marks;
        save(state);
        knew.setAttribute("aria-pressed", v ? "true" : "false");
        didnt.setAttribute("aria-pressed", v ? "false" : "true");
        paintScore();
      }
      showBtn.addEventListener("click", function () {
        answer.hidden = !answer.hidden;
        showBtn.textContent = answer.hidden ? "Показати відповідь" : "Сховати відповідь";
        knew.hidden = didnt.hidden = answer.hidden;
      });
      knew.addEventListener("click", function () { mark(true); });
      didnt.addEventListener("click", function () { mark(false); });
      if (marks[i] !== undefined) {
        knew.setAttribute("aria-pressed", marks[i] ? "true" : "false");
        didnt.setAttribute("aria-pressed", marks[i] ? "false" : "true");
      }
      li.appendChild(answer);
      li.appendChild(h("div", { class: "quiz-actions" }, showBtn, knew, didnt));
    });
    var reset = h("button", { class: "btn", type: "button", style: "margin-left:10px" }, "Почати знову");
    reset.addEventListener("click", function () {
      marks = {};
      delete state.quiz[lkey];
      save(state);
      sec.querySelectorAll(".quiz-actions .btn[aria-pressed]").forEach(function (b) { b.removeAttribute("aria-pressed"); });
      paintScore();
    });
    var wrap = h("div", null, score);
    sec.querySelector("ol").after(wrap);
    score.after(reset);
    paintScore();
  }

  // ---------- Зміст сторінки: підсвітка ----------
  function setupToc() {
    var links = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
    if (!links.length || !("IntersectionObserver" in window)) return;
    var map = {};
    links.forEach(function (a) { map[decodeURIComponent(a.hash.slice(1))] = a; });
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting && map[e.target.id]) {
          links.forEach(function (a) { a.classList.remove("active"); });
          map[e.target.id].classList.add("active");
        }
      });
    }, { rootMargin: "-60px 0px -70% 0px" });
    document.querySelectorAll(".content h2[id]").forEach(function (h2) { obs.observe(h2); });
  }

  // ---------- Клавіатура: ← → між уроками ----------
  function setupKeys() {
    document.addEventListener("keydown", function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      var link = e.key === "ArrowLeft" ? document.querySelector(".pager .prev") : e.key === "ArrowRight" ? document.querySelector(".pager .next") : null;
      if (link) location.href = link.href;
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    setupTheme();
    setupNav();
    setupDone();
    setupCode();
    setupExercises();
    setupQuiz();
    setupToc();
    setupKeys();
    paintProgress();
    mountWidgets();
  });
})();
