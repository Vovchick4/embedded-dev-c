/* Віджет теми 3, урок 10: розбір NMEA ($GNRMC/$GNGGA) і контрольна сума XOR — логіка як у code/lesson10/src/nmea.c. */
(function () {
  "use strict";
  var h = EDC.h;
  var SAMPLES = [
    "$GNRMC,083559.00,A,5027.00600,N,03031.40400,E,0.052,,291126,,,A*63",
    "$GNGGA,083559.00,5027.00600,N,03031.40400,E,1,09,0.95,179.3,M,27.1,M,,*4A",
    "$GNRMC,,V,,,,,,,,,,N*4D",
    "$GNGGA,,,,,,0,00,99.99,,,,,,*56"
  ];
  var RMC = ["тип речення", "час UTC hhmmss.ss", "статус: A — є фікс, V — немає", "широта ддмм.ммммм", "N/S", "довгота дддмм.ммммм", "E/W",
    "швидкість, вузли", "курс, °", "дата ддммрр", "магнітне схилення", "E/W схилення", "режим"];
  var GGA = ["тип речення", "час UTC", "широта", "N/S", "довгота", "E/W", "якість фіксу (0 — немає)", "кількість супутників", "HDOP (менше — точніше)",
    "висота над рівнем моря", "одиниці (M)", "висота геоїда", "одиниці (M)", "вік DGPS", "станція DGPS"];

  function hex2(v) { return ("0" + v.toString(16).toUpperCase()).slice(-2); }
  function hexDigit(c) { var i = "0123456789ABCDEF".indexOf(c.toUpperCase()); return c.length === 1 ? i : -1; }
  // nmea_checksum_ok(): XOR усіх символів між '$' і '*'
  function checksum(line) {
    if (line.charAt(0) !== "$") return { err: "рядок має починатися з '$'" };
    var sum = 0, i = 1;
    while (i < line.length && line.charAt(i) !== "*") { sum ^= line.charCodeAt(i) & 0xFF; i++; }
    if (line.charAt(i) !== "*") return { sum: sum, err: "немає '*' з контрольною сумою" };
    var hi = hexDigit(line.charAt(i + 1) || "x"), lo = hexDigit(line.charAt(i + 2) || "x");
    if (hi < 0 || lo < 0) return { sum: sum, err: "після '*' мають бути дві hex-цифри" };
    return { sum: sum, given: hi * 16 + lo, ok: sum === hi * 16 + lo, star: i };
  }
  // nmea_field(): пропустити index ком; порожні поля зберігаються (на відміну від strtok)
  function fields(line) {
    var s = line.charAt(0) === "$" ? line.slice(1) : line;
    var star = s.indexOf("*"); if (star >= 0) s = s.slice(0, star);
    return s.split(",");
  }
  // parse_fixed(): "123.45" -> 12345 при decimals = 2 (зайві знаки відкидаються)
  function parseFixed(s, dec) {
    var m = /^(-?)(\d*)(?:\.(\d*))?$/.exec(s);
    if (!m || s === "" || s === "-") return null;
    var frac = (m[3] || "").slice(0, dec); while (frac.length < dec) frac += "0";
    var v = parseInt((m[2] || "0") + frac, 10);
    return m[1] ? -v : v;
  }
  // nmea_parse_coord(): ддмм.ммммм -> градуси × 10^7 (цілими, як у C)
  function coordE7(val, hemi) {
    var v = parseFixed(val, 5);
    if (v === null || v < 0) return null;
    var deg = Math.floor(v / 10000000), minE5 = v % 10000000;
    var e7 = deg * 10000000 + Math.floor(minE5 * 5 / 3);
    if (hemi === "S" || hemi === "W") e7 = -e7; else if (hemi !== "N" && hemi !== "E") return null;
    return { e7: e7, deg: deg, min: minE5 / 1e5 };
  }
  function fmtE7(e7) { var s = e7 < 0 ? "-" : ""; e7 = Math.abs(e7); return s + Math.floor(e7 / 1e7) + "," + ("0000000" + (e7 % 1e7)).slice(-7); }

  EDC.register("t3-nmea-parser", "розбір NMEA і контрольна сума", function (body) {
    var P = ".wid-t3-nmea-parser";
    body.classList.add("wid-t3-nmea-parser");
    body.appendChild(h("style", null,
      P + " .nm-in{width:100%;box-sizing:border-box;font:14px var(--mono);padding:7px 9px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--text)}" +
      P + " .nm-in[aria-invalid=true]{border-color:var(--bad)}" +
      P + " .nm-line{font:14px/1.9 var(--mono);overflow-x:auto;white-space:nowrap;padding:6px 8px;background:var(--code-bg);border-radius:8px}" +
      P + " .nm-line span{padding:1px 0;border-radius:3px}" +
      P + " .nm-line .f{background:var(--accent-soft)} .wid-t3-nmea-parser .nm-line .f.alt{background:var(--surface-2)}" +
      P + " .nm-line .sel{outline:2px solid var(--accent)} .wid-t3-nmea-parser .nm-line .bad{background:var(--bad-soft);outline:2px solid var(--bad)}" +
      P + " .nm-line .ck{background:var(--warn-soft)}" +
      P + " .nm-tbl{overflow-x:auto} .wid-t3-nmea-parser table{border-collapse:collapse;font-size:14px;width:100%}" +
      P + " td,.wid-t3-nmea-parser th{border-bottom:1px solid var(--line);padding:4px 8px;text-align:left;vertical-align:top}" +
      P + " td.v{font-family:var(--mono);white-space:nowrap}" +
      P + " .nm-res{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin:10px 0}" +
      P + " .nm-res div{background:var(--surface-2);border-radius:8px;padding:6px 10px} .wid-t3-nmea-parser .nm-res small{display:block;color:var(--muted);font-size:12px}" +
      P + " .nm-res b{font:600 15px var(--mono)}" +
      P + " .nm-box{padding:8px 12px;border-radius:10px;margin:8px 0;font-size:14px}" +
      P + " .nm-box.ok{background:var(--good-soft)} .wid-t3-nmea-parser .nm-box.bad{background:var(--bad-soft);border-left:3px solid var(--bad)}" +
      P + " .nm-xor{font:12px var(--mono);overflow-x:auto;white-space:nowrap;color:var(--muted);padding:4px 0}" +
      P + " .nm-term{min-height:0;padding:8px 12px}" +
      P + " .nm-samples .btn[aria-pressed=true]{background:var(--accent);border-color:var(--accent);color:var(--surface)}"));

    var st = EDC.store("t3-nmea-parser", { line: SAMPLES[0] });
    var line = String(st.get().line || SAMPLES[0]).slice(0, 120);
    var corrupted = -1, corruptCount = 0;

    body.appendChild(h("p", { class: "w-hint" },
      "Обери рядок з уроку або встав свій. Подивись поля, координати в градусах і контрольну суму. " +
      "Натисни «Зіпсувати символ» — так виглядає рядок, пошкоджений перешкодою."));
    var sRow = h("div", { class: "w-row nm-samples", role: "group", "aria-label": "Приклади" });
    var sBtns = SAMPLES.map(function (s, i) {
      var b = h("button", { type: "button", class: "btn", onclick: function () { line = s; corrupted = -1; inp.value = line; render(); } },
        ["RMC з фіксом", "GGA з фіксом", "RMC без фіксу", "GGA без фіксу"][i]);
      sRow.appendChild(b); return b;
    });
    body.appendChild(sRow);
    var inp = h("input", { type: "text", class: "nm-in", id: "nm-in", value: line, spellcheck: "false", autocomplete: "off", maxlength: "120", "aria-label": "Рядок NMEA" });
    inp.addEventListener("input", function () { line = inp.value; corrupted = -1; render(); });
    body.appendChild(inp);
    body.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn bad", onclick: corrupt }, "Зіпсувати символ"),
      h("button", { type: "button", class: "btn", onclick: fixSum }, "Перерахувати суму (*HH)")));

    var lineEl = h("div", { class: "nm-line", "aria-hidden": "true" });
    var ckEl = h("div", { "aria-live": "polite" });
    var xorEl = h("div", { class: "nm-xor" });
    var resEl = h("div", { class: "nm-res" });
    var tblEl = h("div", { class: "nm-tbl" });
    var term = h("div", { class: "w-term nm-term" });
    var code = h("div", { class: "w-code" });
    [lineEl, ckEl, xorEl, resEl].forEach(function (e) { body.appendChild(e); });
    body.appendChild(h("div", { style: "font-weight:600;margin-top:8px" }, "Що повертає код уроку"));
    body.appendChild(code);
    body.appendChild(term);
    body.appendChild(h("details", null, h("summary", null, "Усі поля рядка"), tblEl));

    function corrupt() {
      var star = line.indexOf("*"); if (star < 0) star = line.length;
      var pos = [];
      for (var i = 1; i < star; i++) if (/[0-9]/.test(line.charAt(i))) pos.push(i);
      if (!pos.length) return;
      var p = pos[(corruptCount * 7 + 3) % pos.length]; corruptCount++;
      var c = line.charAt(p), nc = String.fromCharCode(c === "9" ? 56 : c.charCodeAt(0) + 1);
      line = line.slice(0, p) + nc + line.slice(p + 1); corrupted = p; inp.value = line; render();
    }
    function fixSum() {
      var star = line.indexOf("*"), base = star >= 0 ? line.slice(0, star) : line;
      if (base.charAt(0) !== "$") return;
      var c = checksum(base + "*00");
      line = base + "*" + hex2(c.sum); corrupted = -1; inp.value = line; render();
    }

    function cell(label, val) { return h("div", null, h("small", null, label), h("b", null, val)); }

    function render() {
      st.set({ line: line });
      sBtns.forEach(function (b, i) { b.setAttribute("aria-pressed", SAMPLES[i] === line ? "true" : "false"); });
      var ck = checksum(line);
      inp.setAttribute("aria-invalid", ck.ok ? "false" : "true");
      var F = fields(line), type = F[0] || "", kind = type.length === 5 ? type.slice(2) : "";

      // підсвічений рядок
      lineEl.textContent = "";
      var fi = 0, starAt = ck.star !== undefined ? ck.star : line.indexOf("*");
      for (var i = 0; i < line.length; i++) {
        var ch = line.charAt(i), cls;
        if (starAt >= 0 && i >= starAt) cls = "ck";
        else if (ch === "," || ch === "$") cls = "";
        else cls = "f" + (fi % 2 ? " alt" : "");
        if (i === corrupted) cls += " bad";
        lineEl.appendChild(h("span", { class: cls, title: ch === "," || ch === "$" || cls === "ck" ? null : "поле " + fi }, ch));
        if (ch === ",") fi++;
      }

      ckEl.textContent = "";
      if (ck.err) ckEl.appendChild(h("div", { class: "nm-box bad" }, "nmea_checksum_ok() → false: " + ck.err + "."));
      else if (ck.ok) ckEl.appendChild(h("div", { class: "nm-box ok" },
        h("span", { class: "w-ok" }, "Сума збігається: "), "XOR усіх символів між $ і * = 0x" + hex2(ck.sum) + ", у рядку *" + hex2(ck.given) + "."));
      else ckEl.appendChild(h("div", { class: "nm-box bad" },
        h("b", { class: "w-bad" }, "Сума НЕ збігається: "), "пораховано 0x" + hex2(ck.sum) + ", а в рядку *" + hex2(ck.given) +
        ". nmea_checksum_ok() → false, рядок відкидається (у статистиці уроку — «погана сума»)." +
        (corrupted >= 0 ? " Ми змінили один символ (підсвічено) — XOR одразу інший." : "")));

      xorEl.textContent = "";
      if (ck.sum !== undefined) {
        var parts = [], acc = 0, end = starAt >= 0 ? starAt : line.length;
        for (var k = 1; k < end && k < 18; k++) { acc ^= line.charCodeAt(k) & 0xFF; parts.push("'" + line.charAt(k) + "'→" + hex2(acc)); }
        xorEl.textContent = "sum = 0; sum ^= кожен символ: " + parts.join(" ") + (end > 18 ? " … = 0x" + hex2(ck.sum) : "");
      }

      resEl.textContent = "";
      var out = [], codeL = [];
      var parsedOk = ck.ok && type.length === 5 && (kind === "RMC" || kind === "GGA");
      if (ck.ok && type.length === 5 && kind === "RMC") {
        var tm = F[1] || "";
        if (tm.length >= 6) resEl.appendChild(cell("час UTC (поле 1)", tm.slice(0, 2) + ":" + tm.slice(2, 4) + ":" + tm.slice(4, 6)));
        var valid = (F[2] || "").charAt(0) === "A";
        resEl.appendChild(cell("статус (поле 2)", valid ? "A — є фікс" : "V — немає фіксу"));
        if (valid) {
          var la = coordE7(F[3] || "", F[4] || ""), lo = coordE7(F[5] || "", F[6] || "");
          if (la) resEl.appendChild(cell("широта " + F[3] + "," + F[4], la.deg + "° " + String(la.min).replace(".", ",") + "' = " + fmtE7(la.e7) + "°"));
          if (lo) resEl.appendChild(cell("довгота " + F[5] + "," + F[6], lo.deg + "° " + String(lo.min).replace(".", ",") + "' = " + fmtE7(lo.e7) + "°"));
          var kn = parseFloat(F[7]);
          if (!isNaN(kn)) resEl.appendChild(cell("швидкість (поле 7)", F[7] + " вуз × 1,852 = " + String(+(kn * 1.852).toFixed(3)).replace(".", ",") + " км/год"));
          codeL.push("fix.rmc_valid = true;");
          if (la) codeL.push("fix.lat_e7 = " + la.e7 + ";   /* градуси × 10^7: хвилини × 10^5 × 5 / 3 */");
          if (lo) codeL.push("fix.lon_e7 = " + lo.e7 + ";");
          var sp = parseFixed(F[7] || "", 2);
          if (sp !== null && sp >= 0 && F[7]) codeL.push("fix.speed_knots_x100 = " + sp + ";   /* parse_fixed(\"" + F[7] + "\", 2) — зайві знаки відкинуто */");
          if (la && lo && tm.length >= 6) out.push("GPS " + tm.slice(0, 2) + ":" + tm.slice(2, 4) + ":" + tm.slice(4, 6) + " " + la.e7 + " " + lo.e7);
        } else { codeL.push("fix.rmc_valid = false;   /* рядок коректний, просто фіксу ще немає */"); out.push("GPS немає фіксу"); }
      } else if (ck.ok && type.length === 5 && kind === "GGA") {
        var q = parseFixed(F[6] || "", 0), sats = parseFixed(F[7] || "", 0), alt = parseFixed(F[9] || "", 2);
        if (q !== null) resEl.appendChild(cell("якість фіксу (поле 6)", q + (q === 0 ? " — немає" : q === 1 ? " — GPS" : q === 2 ? " — DGPS" : "")));
        if (sats !== null) resEl.appendChild(cell("супутників (поле 7)", String(sats)));
        if (F[8]) resEl.appendChild(cell("HDOP (поле 8)", F[8]));
        if (alt !== null) resEl.appendChild(cell("висота (поле 9)", F[9] + " м = " + alt + " см"));
        if (q !== null) codeL.push("fix.fix_quality = " + q + ";");
        if (sats !== null) codeL.push("fix.sats = " + sats + ";");
        if (alt !== null) codeL.push("fix.alt_cm = " + alt + ";");
        out.push("супутн. " + (sats === null ? 0 : sats) + (alt !== null ? " h=" + alt + " см" : ""));
      }
      if (ck.ok && !parsedOk) resEl.appendChild(cell("тип " + type, "парсер уроку розбирає лише RMC і GGA"));

      code.textContent = "";
      var head = ["nmea_checksum_ok(line)  → " + (ck.ok ? "true" : "false"), "nmea_parse(line, &fix)  → " + (parsedOk ? "true" : "false")];
      head.concat(codeL).forEach(function (l, j) { code.appendChild(h("span", { class: "ln" + (j < 2 ? (j === 0 && !ck.ok ? " hit" : " cur") : "") }, l)); });
      term.textContent = ck.ok ? (out.join("  ") || "(нічого не змінилось)") : "NMEA ok ..., погана сума +1";

      tblEl.textContent = "";
      var names = kind === "GGA" ? GGA : RMC;
      var tb = h("table", null, h("tr", null, h("th", null, "№"), h("th", null, "значення"), h("th", null, "що це")));
      F.forEach(function (v, j) { tb.appendChild(h("tr", null, h("td", null, String(j)), h("td", { class: "v" }, v === "" ? "(порожнє)" : v), h("td", null, names[j] || ""))); });
      tblEl.appendChild(tb);
      tblEl.appendChild(h("p", { class: "w-hint" }, "Порожні поля (,,) теж рахуються — тому strtok не годиться: він «склеює» коми й зсуває номери полів."));
    }
    render();
  });
})();
