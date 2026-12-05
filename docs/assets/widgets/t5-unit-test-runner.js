/* Тема 5, урок 9: тести Unity для кільцевого буфера (code/lesson09/src/ring_buffer.c, tests/test_ring_buffer.c).
 * Модель на JS повторює C-код і тести рядок у рядок; повідомлення звірено зі справжнім Unity 2.6.1
 * для кожного варіанта бага, покриття гілок «усі тести, виправлена версія» — з gcov -b (4 з 4). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-unit-test-runner";
  var CAP = 8;
  var CSS =
    ".wid-t5-unit-test-runner .ut-vars{display:flex;flex-wrap:wrap;gap:6px}" +
    ".wid-t5-unit-test-runner .ut-code{font:12.5px/1.55 var(--mono);background:var(--code-bg);border-radius:8px;padding:6px 0;overflow-x:auto;margin:8px 0}" +
    ".wid-t5-unit-test-runner .ut-code .ln{display:block;white-space:pre;padding:0 10px;border-left:3px solid transparent}" +
    ".wid-t5-unit-test-runner .ut-code .ln.bug{background:var(--bad-soft);border-left-color:var(--bad)}" +
    ".wid-t5-unit-test-runner .ut-code .ln .cnt{display:inline-block;width:4.5em;color:var(--muted);text-align:right;margin-right:8px}" +
    ".wid-t5-unit-test-runner .ut-code .ln .br{color:var(--muted);font-size:11.5px}" +
    ".wid-t5-unit-test-runner .ut-code .ln .br.miss{color:var(--bad);font-weight:700}" +
    ".wid-t5-unit-test-runner .ut-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px;margin:8px 0}" +
    ".wid-t5-unit-test-runner .ut-card{border:2px solid var(--line);border-radius:10px;padding:8px 10px;font-size:13px;background:var(--bg);min-width:0}" +
    ".wid-t5-unit-test-runner .ut-card.pass{border-color:var(--good);background:var(--good-soft)}" +
    ".wid-t5-unit-test-runner .ut-card.fail{border-color:var(--bad);background:var(--bad-soft)}" +
    ".wid-t5-unit-test-runner .ut-card.skip{opacity:.55}" +
    ".wid-t5-unit-test-runner .ut-card code{display:block;font-size:11.5px;white-space:pre-wrap;background:transparent;padding:0;margin-top:4px;color:var(--muted)}" +
    ".wid-t5-unit-test-runner .ut-card .nm{font:600 12.5px var(--mono);overflow-wrap:anywhere}" +
    ".wid-t5-unit-test-runner .ut-card .res{font-weight:700;margin-top:4px}" +
    ".wid-t5-unit-test-runner .ut-bar{height:14px;border-radius:7px;background:var(--surface-2);margin:8px 0;overflow:hidden}" +
    ".wid-t5-unit-test-runner .ut-bar i{display:block;height:100%;width:0;transition:width .25s}" +
    ".wid-t5-unit-test-runner .ut-term{background:var(--term-bg);color:var(--term-text);font:12.5px/1.5 var(--mono);border-radius:10px;padding:10px 12px;white-space:pre-wrap;overflow-wrap:anywhere;min-height:80px}" +
    ".wid-t5-unit-test-runner h4{margin:12px 0 4px;font-size:15px}";

  // Варіанти реалізації: id, назва, рядок коду (номер у ring_buffer.c), текст рядка з багом
  var VARIANTS = [
    ["ok", "виправлена", 0, ""],
    ["full", "push: CAPACITY + 1", 12, "    if (rb->count == RING_BUFFER_CAPACITY + 1) {"],
    ["popempty", "pop псує *byte", 23, "    *byte = rb->data[rb->tail];   // до перевірки!\n    if (rb->count == 0) {"],
    ["nodec", "pop: забули count--", 28, "    // rb->count--;   (рядок загубився)"],
    ["isfull", "is_full: > замість ==", 44, "    return rb->count > RING_BUFFER_CAPACITY;"],
    ["wrap", "tail: % (CAPACITY - 1)", 27, "    rb->tail = (rb->tail + 1) % (RING_BUFFER_CAPACITY - 1);"]
  ];
  var SRC = [
    [10, "bool ring_buffer_push(RingBuffer *rb, uint8_t byte)"], [11, "{"],
    [12, "    if (rb->count == RING_BUFFER_CAPACITY) {", "push"], [13, "        return false;"], [14, "    }"],
    [15, "    rb->data[rb->head] = byte;"], [16, "    rb->head = (rb->head + 1) % RING_BUFFER_CAPACITY;"],
    [17, "    rb->count++;"], [18, "    return true;"], [19, "}"], [20, ""],
    [21, "bool ring_buffer_pop(RingBuffer *rb, uint8_t *byte)"], [22, "{"],
    [23, "    if (rb->count == 0) {", "pop"], [24, "        return false;"], [25, "    }"],
    [26, "    *byte = rb->data[rb->tail];"], [27, "    rb->tail = (rb->tail + 1) % RING_BUFFER_CAPACITY;"],
    [28, "    rb->count--;"], [29, "    return true;"], [30, "}"], [31, "  ..."],
    [44, "    return rb->count == RING_BUFFER_CAPACITY;   // ring_buffer_is_full"]
  ];

  function Fail(line, msg) { this.line = line; this.msg = msg; }
  function hex8(v) { return "0x" + ("0" + (v & 255).toString(16).toUpperCase()).slice(-2); }

  // Модель: стан rb статичний, як у тесті (setUp обнуляє лише head/tail/count, data лишається)
  function Model(v) {
    var rb = { data: [0, 0, 0, 0, 0, 0, 0, 0], head: 0, tail: 0, count: 0 };
    var cov = { pushT: 0, pushF: 0, popT: 0, popF: 0 };
    return {
      cov: cov,
      init: function () { rb.head = 0; rb.tail = 0; rb.count = 0; },
      push: function (b) {
        if (rb.count === (v === "full" ? CAP + 1 : CAP)) { cov.pushT++; return false; }
        cov.pushF++;
        rb.data[rb.head % 16] = b & 255;
        rb.head = (rb.head + 1) % CAP; rb.count++; return true;
      },
      pop: function (ref) {
        if (v === "popempty") ref.v = rb.data[rb.tail];
        if (rb.count === 0) { cov.popT++; return false; }
        cov.popF++;
        ref.v = rb.data[rb.tail];
        rb.tail = (rb.tail + 1) % (v === "wrap" ? CAP - 1 : CAP);
        if (v !== "nodec") rb.count--;
        return true;
      },
      count: function () { return rb.count; },
      isEmpty: function () { return rb.count === 0; },
      isFull: function () { return v === "isfull" ? rb.count > CAP : rb.count === CAP; }
    };
  }
  function T(line, c) { if (!c) throw new Fail(line, "Expected TRUE Was FALSE"); }
  function F(line, c) { if (c) throw new Fail(line, "Expected FALSE Was TRUE"); }
  function EQ(line, e, a, kind) {
    if ((kind === "hex8" || kind === "u8") ? (e & 255) !== (a & 255) : e !== a)
      throw new Fail(line, "Expected " + (kind === "hex8" ? hex8(e) : kind === "u8" ? (e & 255) : e) + " Was " + (kind === "hex8" ? hex8(a) : kind === "u8" ? (a & 255) : a));
  }
  var TESTS = [
    ["test_new_buffer_is_empty", 74, "TEST_ASSERT_TRUE(ring_buffer_is_empty(&rb));\nTEST_ASSERT_EQUAL_INT(0, count);", function (m) {
      T(19, m.isEmpty()); EQ(20, 0, m.count());
    }],
    ["test_pop_from_empty_fails_and_keeps_value", 75, "byte = 0x42;\nTEST_ASSERT_FALSE(ring_buffer_pop(&rb, &byte));\nTEST_ASSERT_EQUAL_HEX8(0x42, byte);", function (m) {
      var b = { v: 0x42 }; F(26, m.pop(b)); EQ(27, 0x42, b.v, "hex8");
    }],
    ["test_bytes_come_out_in_fifo_order", 76, "push 0xAA, 0x55, 0x18;\npop → TEST_ASSERT_EQUAL_HEX8(0xAA, byte); 0x55;\nTEST_ASSERT_EQUAL_INT(1, count);", function (m) {
      m.push(0xAA); m.push(0x55); m.push(0x18);
      var b = { v: 0 }; T(36, m.pop(b)); EQ(37, 0xAA, b.v, "hex8"); T(38, m.pop(b)); EQ(39, 0x55, b.v, "hex8"); EQ(40, 1, m.count());
    }],
    ["test_full_buffer_rejects_new_byte", 77, "push 0..7 → TEST_ASSERT_TRUE;\nTEST_ASSERT_TRUE(is_full); TEST_ASSERT_FALSE(push(0xFF));\npop → TEST_ASSERT_EQUAL_HEX8(0x00, byte);", function (m) {
      for (var i = 0; i < CAP; i++) T(46, m.push(i));
      T(48, m.isFull()); F(49, m.push(0xFF));
      var b = { v: 0xEE }; T(51, m.pop(b)); EQ(52, 0x00, b.v, "hex8");
    }],
    ["test_wraparound_keeps_order", 78, "3 рази: push 5 байтів, pop 5 →\nTEST_ASSERT_EQUAL_UINT8(round*10 + i, byte);\nTEST_ASSERT_TRUE(is_empty);", function (m) {
      var b = { v: 0 };
      for (var r = 0; r < 3; r++) {
        for (var i = 0; i < 5; i++) m.push(r * 10 + i);
        for (i = 0; i < 5; i++) { T(64, m.pop(b)); EQ(65, r * 10 + i, b.v, "u8"); }
      }
      T(68, m.isEmpty());
    }]
  ];
  function runAll(v, enabled) {
    var m = Model(v), res = [];
    TESTS.forEach(function (t, i) {
      if (!enabled[i]) { res.push(null); return; }
      m.init();
      try { t[3](m); res.push({ ok: true, line: t[1], text: "test_ring_buffer.c:" + t[1] + ":" + t[0] + ":PASS" }); }
      catch (e) { if (!(e instanceof Fail)) throw e; res.push({ ok: false, line: e.line, text: "test_ring_buffer.c:" + e.line + ":" + t[0] + ":FAIL: " + e.msg }); }
    });
    return { res: res, cov: m.cov };
  }

  EDC.register(ID, "модульні тести Unity: кільцевий буфер", function (body) {
    var st = EDC.store(ID, { v: "ok", en: [1, 1, 1, 1, 1] });
    var S = st.get();
    var v = S.v, enabled = (S.en || [1, 1, 1, 1, 1]).map(Boolean), timer = null;
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" }, "Вибери реалізацію ring_buffer.c — виправлену або з одним із багів — і запусти тести зразка test_ring_buffer.c. Подивись, який тест ловить який баг, і що покриття гілок падає, якщо вимкнути тест."));
    var vars = h("div", { class: "ut-vars", role: "group", "aria-label": "Реалізація" });
    VARIANTS.forEach(function (x) {
      vars.appendChild(h("button", { type: "button", class: "btn", "data-v": x[0], onclick: function () { v = x[0]; save(); drawCode(null); reset(); } }, x[1]));
    });
    wrap.appendChild(vars);
    var code = h("div", { class: "ut-code", "aria-label": "ring_buffer.c" });
    wrap.appendChild(code);
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", onclick: run }, "Запустити тести"),
      h("span", { class: "w-hint" }, "як ./build/test_ring_buffer (або ctest --output-on-failure)")));
    var cards = h("div", { class: "ut-cards" });
    wrap.appendChild(cards);
    var bar = h("i", {});
    wrap.appendChild(h("div", { class: "ut-bar", role: "img", "aria-label": "Смуга результату" }, bar));
    var term = h("div", { class: "ut-term", role: "status" });
    wrap.appendChild(term);
    var covInfo = h("div", { class: "w-hint", style: "margin-top:6px" });
    wrap.appendChild(h("h4", {}, "Покриття гілок (gcov -b) — у коді вище після запуску"));
    wrap.appendChild(covInfo);

    var cardEls = [];
    TESTS.forEach(function (t, i) {
      var cb = h("input", { type: "checkbox", "aria-label": "увімкнути " + t[0] });
      cb.checked = enabled[i];
      cb.addEventListener("change", function () { enabled[i] = cb.checked; save(); reset(); });
      var res = h("div", { class: "res" });
      var c = h("div", { class: "ut-card", "data-t": t[0] }, h("label", { class: "nm" }, cb, " " + t[0]), h("code", {}, t[2]), res);
      cardEls.push({ el: c, res: res });
      cards.appendChild(c);
    });

    function save() { st.set({ v: v, en: enabled.map(function (x) { return x ? 1 : 0; }) }); }
    function drawCode(cov) {
      Array.prototype.forEach.call(vars.children, function (b) { var on = b.dataset.v === v; b.className = "btn" + (on ? (v === "ok" ? " good" : " bad") : ""); b.setAttribute("aria-pressed", on ? "true" : "false"); });
      var V = VARIANTS.filter(function (x) { return x[0] === v; })[0];
      code.innerHTML = "";
      SRC.forEach(function (s) {
        var text = s[1], bug = V[2] === s[0];
        if (bug) text = V[3];
        if (bug && v === "popempty") text = V[3];
        var ln = h("span", { class: "ln" + (bug ? " bug" : "") }, h("span", { class: "cnt" }, String(s[0]) + ":"), text);
        if (cov && s[2]) {
          var tk = s[2] === "push" ? [cov.pushT, cov.pushF] : [cov.popT, cov.popF];
          ln.appendChild(h("span", { class: "br" + (tk[0] ? "" : " miss") }, "  ← true " + tk[0] + "× "));
          ln.appendChild(h("span", { class: "br" + (tk[1] ? "" : " miss") }, "false " + tk[1] + "×"));
        }
        code.appendChild(ln);
      });
    }
    function reset() {
      if (timer) { clearTimeout(timer); timer = null; }
      cardEls.forEach(function (c, i) { c.el.className = "ut-card" + (enabled[i] ? "" : " skip"); c.res.textContent = enabled[i] ? "" : "вимкнено"; });
      bar.style.width = "0"; term.textContent = "Натисни «Запустити тести»."; covInfo.textContent = "";
    }
    function run() {
      reset();
      var R = runAll(v, enabled), lines = [], i = 0, fails = 0, total = 0;
      term.textContent = "";
      function step() {
        while (i < TESTS.length && !R.res[i]) i++;
        if (i >= TESTS.length) { finish(); return; }
        var r = R.res[i], c = cardEls[i];
        total++; if (!r.ok) fails++;
        c.el.className = "ut-card " + (r.ok ? "pass" : "fail");
        c.res.textContent = r.ok ? "PASS" : "FAIL: " + r.text.split(":FAIL: ")[1] + " (рядок " + r.line + ")";
        lines.push(r.text);
        term.textContent = lines.join("\n");
        bar.style.width = Math.round(100 * total / Math.max(1, enabled.filter(Boolean).length)) + "%";
        bar.style.background = fails ? "var(--bad)" : "var(--good)";
        i++;
        timer = setTimeout(step, 160);
      }
      function finish() {
        timer = null;
        lines.push("", "-----------------------", total + " Tests " + fails + " Failures 0 Ignored ", fails ? "FAIL" : "OK");
        term.textContent = lines.join("\n") + "\n\n$ echo $?   # код виходу = кількість провалених\n" + fails;
        bar.style.width = total ? "100%" : "0";
        bar.style.background = fails ? "var(--bad)" : "var(--good)";
        var c = R.cov, hit = [c.pushT, c.pushF, c.popT, c.popF].filter(Boolean).length;
        drawCode(c);
        covInfo.textContent = "Taken at least once: " + (hit * 25).toFixed(2) + "% of 4 (" + hit + " з 4 гілок)." +
          (hit < 4 ? " Червоним — гілка, яку жоден тест не пройшов: це підказка, який тест дописати." : " Усі гілки пройдено — але 100 % не означає «помилок немає».");
      }
      step();
    }
    drawCode(null);
    reset();
  });
})();
