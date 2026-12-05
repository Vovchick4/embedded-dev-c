/* Віджет теми 2, урок 5: хеш-таблиця параметрів — FNV-1a, % 16, лінійне зондування. */
(function () {
  "use strict";
  var h = EDC.h;

  /* core:begin — FNV-1a у 32 бітах рівно як hash_fnv1a() з уроку; find_slot з лінійним зондуванням */
  var NAME_LEN = 16, PARAM_CAP = 16;
  function utf8(s) {
    if (typeof TextEncoder !== "undefined") return Array.prototype.slice.call(new TextEncoder().encode(s));
    return unescape(encodeURIComponent(s)).split("").map(function (c) { return c.charCodeAt(0); });
  }
  function fnv1a(s) {
    var b = utf8(s), hh = 2166136261 >>> 0;
    for (var i = 0; i < b.length; i++) {
      hh = (hh ^ b[i]) >>> 0;              /* h ^= (uint8_t)s[i]; */
      hh = Math.imul(hh, 16777619) >>> 0;  /* h *= 16777619u;  (mod 2^32) */
    }
    return hh;
  }
  function tableNew() { var s = []; for (var i = 0; i < PARAM_CAP; i++) s.push({ name: "", value: 0, used: false }); return { slots: s, count: 0 }; }
  /* повертає {slot, path:[індекси, які переглянули]} ; slot = -1 якщо таблиця повна */
  function findSlot(t, name) {
    var i = fnv1a(name) % PARAM_CAP, path = [];
    for (var k = 0; k < PARAM_CAP; k++) {
      path.push(i);
      if (!t.slots[i].used || t.slots[i].name === name) return { slot: i, path: path };
      i = (i + 1) % PARAM_CAP;
    }
    return { slot: -1, path: path };
  }
  function paramSet(t, name, value) {
    if (utf8(name).length >= NAME_LEN) return { ok: false, reason: "long", path: [] };
    var f = findSlot(t, name);
    if (f.slot < 0) return { ok: false, reason: "full", path: f.path };
    var s = t.slots[f.slot], isNew = !s.used;
    if (isNew) { s.name = name; s.used = true; t.count++; }
    s.value = Math.fround(value);           /* float value */
    return { ok: true, slot: f.slot, path: f.path, isNew: isNew };
  }
  function paramGet(t, name) {
    var f = findSlot(t, name);
    if (f.slot < 0 || !t.slots[f.slot].used) return { ok: false, path: f.path, slot: f.slot };
    return { ok: true, slot: f.slot, path: f.path, value: t.slots[f.slot].value };
  }
  /* core:end */

  var DEMO = [["RTL_ALT", 1500], ["WPNAV_SPEED", 500], ["BATT_LOW_VOLT", 10.5], ["FENCE_ALT_MAX", 100], ["FENCE_ENABLE", 1], ["ARMING_CHECK", 1]];
  var MORE = ["RTL_ALTT", "LAND_SPEED", "WP_RADIUS", "PILOT_SPEED_UP", "FS_THR_ENABLE", "ANGLE_MAX", "COMPASS_USE", "SERIAL1_BAUD"];
  function hex(x) { return "0x" + ("00000000" + x.toString(16).toUpperCase()).slice(-8); }
  function f1(v) { return (Math.round(v * 10) / 10).toFixed(1); }

  EDC.register("t2-hash-table", "хеш-таблиця параметрів з лінійним зондуванням", function (body) {
    body.classList.add("wid-t2-hash-table");
    body.appendChild(h("style", null,
      ".wid-t2-hash-table input{font:inherit;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--surface);color:var(--text)}" +
      ".wid-t2-hash-table input.ht-name{font-family:var(--mono);width:190px;text-transform:none}" +
      ".wid-t2-hash-table .ht-hash{font:14px/1.7 var(--mono);background:var(--surface-2);border-radius:10px;padding:8px 12px;overflow-x:auto;white-space:nowrap}" +
      ".wid-t2-hash-table .ht-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin:8px 0}" +
      "@media (max-width:560px){.wid-t2-hash-table .ht-grid{grid-template-columns:minmax(0,1fr)}}" +
      ".wid-t2-hash-table .ht-slot{display:flex;gap:8px;align-items:center;border:1px solid var(--line);border-radius:8px;padding:4px 8px;font:13px var(--mono);background:var(--bg);min-width:0}" +
      ".wid-t2-hash-table .ht-slot .i{color:var(--muted);min-width:30px}" +
      ".wid-t2-hash-table .ht-slot .n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}" +
      ".wid-t2-hash-table .ht-slot .p{color:var(--muted);font-size:11px;white-space:nowrap}" +
      ".wid-t2-hash-table .ht-slot.used{background:var(--accent-soft);border-color:var(--accent)}" +
      ".wid-t2-hash-table .ht-slot.probe{background:var(--warn-soft);border-color:var(--warn)}" +
      ".wid-t2-hash-table .ht-slot.final{background:var(--good-soft);border-color:var(--good);font-weight:700}" +
      ".wid-t2-hash-table .ht-slot.miss{background:var(--bad-soft);border-color:var(--bad)}" +
      ".wid-t2-hash-table .ht-msg{padding:8px 12px;border-radius:10px;background:var(--surface-2);margin:8px 0}" +
      ".wid-t2-hash-table .ht-msg.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      ".wid-t2-hash-table .ht-msg.ok{background:var(--good-soft)}" +
      ".wid-t2-hash-table .ht-chips .btn{font-family:var(--mono);font-size:13px;padding:4px 8px}" +
      ".wid-t2-hash-table .ht-fill{height:8px;border-radius:4px;background:var(--surface-2);overflow:hidden;max-width:300px}" +
      ".wid-t2-hash-table .ht-fill div{height:100%;background:var(--accent)}" +
      ".wid-t2-hash-table .ht-fill.hi div{background:var(--bad)}"));

    var st = EDC.store("t2-hash-table", { rows: null });
    var t = tableNew(), last = null;
    var saved = st.get().rows;
    if (Array.isArray(saved)) saved.forEach(function (r) {
      if (r && typeof r[0] === "number" && r[0] >= 0 && r[0] < PARAM_CAP && typeof r[1] === "string" && !t.slots[r[0]].used) {
        t.slots[r[0]] = { name: r[1].slice(0, 15), value: Math.fround(+r[2] || 0), used: true }; t.count++;
      }
    });
    else DEMO.forEach(function (d) { paramSet(t, d[0], d[1]); });

    body.appendChild(h("p", { class: "w-hint" },
      "Введи ім'я параметра і натисни param_set (додати/змінити) або param_get (знайти). Побачиш хеш FNV-1a, домашню комірку " +
      "hash % 16 і шлях зондування: жовті комірки — зайняті іншим ім'ям, зелена — результат."));

    var nameInp = h("input", { type: "text", id: "ht-name", class: "ht-name", value: "ARMING_CHECK", autocomplete: "off", spellcheck: "false", maxlength: "40" });
    var valInp = h("input", { type: "number", id: "ht-val", value: "1", step: "any", style: "width:100px" });
    nameInp.addEventListener("input", function () { last = null; render(); });
    nameInp.addEventListener("keydown", function (e) { if (e.key === "Enter") doGet(); });
    body.appendChild(h("div", { class: "w-row" }, h("label", { for: "ht-name" }, "name ="), nameInp, h("label", { for: "ht-val" }, "value ="), valInp));
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", "data-act": "set", onclick: doSet }, "param_set"),
      h("button", { type: "button", class: "btn", "data-act": "get", onclick: doGet }, "param_get"),
      h("button", { type: "button", class: "btn", "data-act": "demo", onclick: function () { t = tableNew(); DEMO.forEach(function (d) { paramSet(t, d[0], d[1]); }); last = null; save(); render(); } }, "Таблиця з уроку"),
      h("button", { type: "button", class: "btn", "data-act": "clear", onclick: function () { t = tableNew(); last = null; save(); render(); } }, "Очистити")));
    var chips = h("div", { class: "w-row ht-chips", "aria-label": "Швидко вставити ім'я" });
    DEMO.map(function (d) { return d[0]; }).concat(MORE).forEach(function (nm) {
      chips.appendChild(h("button", { type: "button", class: "btn", onclick: function () { nameInp.value = nm; last = null; render(); nameInp.focus(); } }, nm));
    });
    body.appendChild(chips);

    var hashBox = h("div", { class: "ht-hash", "aria-live": "polite", "data-out": "hash" });
    var msg = h("div", { class: "ht-msg", "aria-live": "polite" });
    var fill = h("div", { class: "ht-fill" }, h("div"));
    var fillTxt = h("div", { class: "w-hint", "data-out": "count" });
    var grid = h("div", { class: "ht-grid", role: "list", "aria-label": "Комірки таблиці" });
    var code = h("div", { class: "w-code" });
    body.appendChild(hashBox); body.appendChild(msg);
    body.appendChild(fillTxt); body.appendChild(fill); body.appendChild(grid);
    body.appendChild(code);

    function save() {
      var rows = [];
      t.slots.forEach(function (s, i) { if (s.used) rows.push([i, s.name, s.value]); });
      st.set({ rows: rows });
    }
    function cur() { return nameInp.value.trim(); }
    function doSet() {
      var nm = cur();
      if (!nm) { nameInp.setAttribute("aria-invalid", "true"); return; }
      nameInp.setAttribute("aria-invalid", "false");
      var v = parseFloat(valInp.value);
      if (isNaN(v)) v = 0;
      last = { op: "set", name: nm, v: v, r: paramSet(t, nm, v) };
      save(); render();
    }
    function doGet() {
      var nm = cur();
      if (!nm) { nameInp.setAttribute("aria-invalid", "true"); return; }
      last = { op: "get", name: nm, r: paramGet(t, nm) };
      render();
    }

    function render() {
      var nm = cur(), hv = nm ? fnv1a(nm) : 0, home = hv % PARAM_CAP, bytes = utf8(nm).length;
      hashBox.textContent = "";
      if (nm) {
        hashBox.appendChild(h("div", null, "hash_fnv1a(\"" + nm + "\") = " + hv + "  (" + hex(hv) + ")"));
        hashBox.appendChild(h("div", null, hv + " % " + PARAM_CAP + " = ", h("b", { "data-out": "home" }, String(home)), "   ← домашня комірка"));
        hashBox.appendChild(h("div", { class: bytes >= NAME_LEN ? "w-bad" : "" }, "strlen = " + bytes + (bytes >= NAME_LEN ? " ≥ NAME_LEN (16) — param_set поверне false" : " (до 15 + '\\0')")));
      } else hashBox.textContent = "Введи ім'я.";

      var path = last ? last.r.path : (nm && bytes < NAME_LEN ? findSlot(t, nm).path : []);
      var fin = last ? last.r.slot : (path.length ? path[path.length - 1] : -2);
      grid.textContent = "";
      t.slots.forEach(function (s, i) {
        var k = path.indexOf(i), c = "ht-slot" + (s.used ? " used" : "");
        if (k >= 0) {
          if (i === fin && (!last || last.r.ok)) c += " final";
          else if (i === fin && last && last.op === "get") c += " miss";
          else c += " probe";
        }
        grid.appendChild(h("div", { class: c, role: "listitem", "data-slot": String(i) },
          h("span", { class: "i" }, "[" + (i < 10 ? " " : "") + i + "]"),
          h("span", { class: "n" }, s.used ? s.name + " = " + f1(s.value) : "(вільна)"),
          h("span", { class: "p" }, k >= 0 ? "спроба " + (k + 1) : "")));
      });

      var pct = Math.round(100 * t.count / PARAM_CAP);
      fillTxt.textContent = "Записів: " + t.count + " з " + PARAM_CAP + " комірок (" + pct + "%)" + (pct > 70 ? " — більше 70%: ланцюжки зондування довшають, O(1) перетворюється на O(n)" : "");
      fill.className = "ht-fill" + (pct > 70 ? " hi" : "");
      fill.firstChild.style.width = pct + "%";

      msg.className = "ht-msg"; msg.textContent = "";
      if (!last) {
        if (nm && bytes < NAME_LEN) {
          var f = findSlot(t, nm);
          msg.textContent = f.slot < 0 ? "Таблиця повна — find_slot поверне -1." :
            t.slots[f.slot].used ? "«" + nm + "» уже в таблиці: комірка " + f.slot + ", спроб: " + f.path.length + "." :
              "Імені немає. Шлях: " + f.path.join(" → ") + (f.path.length > 1 ? " — колізія! домашня комірка зайнята іншим." : " — домашня комірка вільна.");
        }
      } else if (last.op === "set") {
        var r = last.r;
        if (!r.ok) { msg.className = "ht-msg bad"; msg.textContent = r.reason === "long" ? "param_set → false: ім'я задовге (strlen ≥ 16), у char name[16] не влізе." : "param_set → false: таблиця повна, вільної комірки немає."; }
        else { msg.className = "ht-msg ok"; msg.textContent = "param_set → true: " + (r.isNew ? "нове ім'я в комірці " : "оновили значення в комірці ") + r.slot + " (спроб: " + r.path.length + (r.path.length > 1 ? ", колізії в " + r.path.slice(0, -1).join(", ") : "") + "). count = " + t.count + "."; }
      } else {
        var g = last.r;
        if (g.ok) { msg.className = "ht-msg ok"; msg.textContent = "param_get → true: " + last.name + " = " + f1(g.value) + " (комірка " + g.slot + ", спроб: " + g.path.length + ")."; }
        else { msg.className = "ht-msg bad"; msg.textContent = "param_get → false: " + (g.slot < 0 ? "переглянули всі 16 комірок." : "дійшли до вільної комірки " + g.slot + " — отже імені немає (спроб: " + g.path.length + "). Нічого не створено, count = " + t.count + "."); }
      }

      code.textContent = "";
      var lines = ["int find_slot(const ParamTable *t, const char *name)", "{",
        "    int i = (int)(hash_fnv1a(name) % PARAM_CAP);" + (nm ? "   // " + home : ""),
        "    for (int k = 0; k < PARAM_CAP; k++) {",
        "        if (!t->slots[i].used || strcmp(t->slots[i].name, name) == 0) {", "            return i;" + (path.length ? "   // " + path[path.length - 1] : ""), "        }",
        "        i = (i + 1) % PARAM_CAP;    /* лінійне зондування */", "    }", "    return -1;", "}"];
      lines.forEach(function (l, i) { code.appendChild(h("span", { class: "ln" + ((i === 7 && path.length > 1) ? " hit" : (i === 2 || i === 5) && nm ? " cur" : "") }, l)); });
    }
    render();
  });
})();
