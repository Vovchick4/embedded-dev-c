/* Тема 5, урок 10: симулятор GitHub Actions для code/lesson10 (ci.yml і release.yml).
 * Логи — скорочені, але з реальними рядками (вивід ctest/Unity знято локально зі зламаним тестом 94→95). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-ci-pipeline";
  var CSS =
    ".wid-t5-ci-pipeline .ci-yaml{font:12.5px/1.5 var(--mono);background:var(--code-bg);border-radius:8px;padding:8px 12px;white-space:pre;overflow-x:auto;margin:8px 0}" +
    ".wid-t5-ci-pipeline .ci-yaml .chg{background:var(--warn-soft);color:var(--warn);font-weight:700}" +
    ".wid-t5-ci-pipeline fieldset{border:1px solid var(--line);border-radius:10px;padding:6px 10px;margin:6px 0}" +
    ".wid-t5-ci-pipeline legend{font-size:13px;color:var(--muted);padding:0 4px}" +
    ".wid-t5-ci-pipeline .ci-jobs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px;margin:8px 0}" +
    ".wid-t5-ci-pipeline .ci-job{border:2px solid var(--line);border-radius:10px;padding:8px;min-width:0;background:var(--bg)}" +
    ".wid-t5-ci-pipeline .ci-job.ok{border-color:var(--good)}" +
    ".wid-t5-ci-pipeline .ci-job.bad{border-color:var(--bad)}" +
    ".wid-t5-ci-pipeline .ci-job h5{margin:0 0 6px;font:600 13px var(--mono);overflow-wrap:anywhere}" +
    ".wid-t5-ci-pipeline .ci-step{font-size:13px;padding:2px 0;cursor:pointer}" +
    ".wid-t5-ci-pipeline .ci-step button{all:unset;cursor:pointer;display:block;width:100%}" +
    ".wid-t5-ci-pipeline .ci-step button:focus-visible{outline:2px solid var(--accent)}" +
    ".wid-t5-ci-pipeline .ci-step .ic{display:inline-block;width:1.4em;text-align:center;font-weight:700}" +
    ".wid-t5-ci-pipeline .ci-step.ok .ic{color:var(--good)}.wid-t5-ci-pipeline .ci-step.bad .ic{color:var(--bad)}" +
    ".wid-t5-ci-pipeline .ci-step.run .ic{color:var(--warn)}.wid-t5-ci-pipeline .ci-step.skip{color:var(--muted)}" +
    ".wid-t5-ci-pipeline .ci-log{background:var(--term-bg);color:var(--term-text);font:12px/1.45 var(--mono);border-radius:8px;padding:8px 10px;white-space:pre-wrap;overflow-wrap:anywhere;margin-top:6px;max-height:220px;overflow-y:auto}" +
    ".wid-t5-ci-pipeline .ci-badge{display:inline-flex;font:600 12px var(--font);border-radius:4px;overflow:hidden;vertical-align:middle}" +
    ".wid-t5-ci-pipeline .ci-badge span{padding:3px 7px;color:#fff}" +
    ".wid-t5-ci-pipeline .ci-badge span:first-child{background:#555}" +
    ".wid-t5-ci-pipeline .ci-rel{border:1px solid var(--line);border-radius:10px;padding:8px 12px;margin-top:8px}" +
    ".wid-t5-ci-pipeline h4{margin:14px 0 4px;font-size:15px}";

  var CC = { gcc: "GNU 13.3.0", clang: "Clang 18.1.3" };

  EDC.register(ID, "конвеєр GitHub Actions: CI і реліз", function (body) {
    var st = EDC.store(ID, { comp: ["gcc"], os: ["ubuntu-24.04"], broken: false, art: false, uniq: true, releases: [] });
    var S = st.get();
    var timers = [], status = null;
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" }, "Редагуй matrix і зроби push: GitHub запустить по job на кожну комбінацію. Зламай тест — побачиш червоний job і бейдж. Унизу — реліз за тегом."));

    function cb(id, label, checked, fn) {
      var c = h("input", { type: "checkbox", id: ID + "-" + id });
      c.checked = checked;
      c.addEventListener("change", function () { fn(c.checked); save(); drawYaml(); });
      return h("label", { for: ID + "-" + id, style: "margin-right:12px" }, c, " " + label);
    }
    function toggle(arr, v, on) { var i = arr.indexOf(v); if (on && i < 0) arr.push(v); if (!on && i >= 0) arr.splice(i, 1); }
    wrap.appendChild(h("fieldset", {}, h("legend", {}, "matrix"),
      h("div", {}, h("b", {}, "compiler: "), cb("gcc", "gcc", S.comp.indexOf("gcc") >= 0, function (v) { toggle(S.comp, "gcc", v); }),
        cb("clang", "clang (TODO 1)", S.comp.indexOf("clang") >= 0, function (v) { toggle(S.comp, "clang", v); })),
      h("div", {}, h("b", {}, "os: "), cb("ubuntu", "ubuntu-24.04", S.os.indexOf("ubuntu-24.04") >= 0, function (v) { toggle(S.os, "ubuntu-24.04", v); }),
        cb("macos", "macos-latest", S.os.indexOf("macos-latest") >= 0, function (v) { toggle(S.os, "macos-latest", v); }))));
    wrap.appendChild(h("fieldset", {}, h("legend", {}, "репозиторій"),
      h("div", {}, cb("art", "TODO 3: завантажувати артефакт build/battery_monitor", S.art, function (v) { S.art = v; })),
      h("div", {}, cb("uniq", "ім'я артефакту з ${{ matrix.compiler }} (унікальне)", S.uniq, function (v) { S.uniq = v; })),
      h("div", {}, cb("broken", "зламати тест: TEST_ASSERT_EQUAL_INT(95, …) замість 94", S.broken, function (v) { S.broken = v; }))));
    var jobsCount = h("div", { role: "status", style: "font-weight:600" });
    var yaml = h("div", { class: "ci-yaml", "aria-label": ".github/workflows/ci.yml" });
    wrap.appendChild(jobsCount);
    wrap.appendChild(yaml);
    var badge = h("span", { class: "ci-badge", "aria-label": "бейдж CI" });
    wrap.appendChild(h("div", { class: "w-row" },
      h("button", { type: "button", class: "btn primary", onclick: push }, "git push origin main"),
      h("span", {}, "README: "), badge));
    var jobsBox = h("div", { class: "ci-jobs" });
    var art = h("div", { class: "w-hint" });
    wrap.appendChild(jobsBox);
    wrap.appendChild(art);

    // ---- CD ----
    wrap.appendChild(h("h4", {}, "CD: тег → GitHub Release (release.yml, on: push: tags: ['v*'])"));
    var tag = h("input", { type: "text", id: ID + "-tag", value: "v1.0.0", style: "width:9em", spellcheck: "false" });
    var relLog = h("div", { class: "ci-log", role: "status" }, "$ ");
    var relList = h("div", {});
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-tag" }, "git tag"), tag,
      h("button", { type: "button", class: "btn primary", onclick: release }, "git push origin <тег>")));
    wrap.appendChild(relLog);
    wrap.appendChild(relList);

    function save() { st.set(S); }
    function jobs() {
      var out = [];
      S.os.forEach(function (o) { S.comp.forEach(function (c) { out.push({ os: o, cc: c }); }); });
      return out;
    }
    function drawYaml() {
      var j = jobs(), two = S.os.length > 1 || S.os[0] !== "ubuntu-24.04";
      jobsCount.textContent = "Jobs у запуску: " + S.os.length + " os × " + S.comp.length + " compiler = " + j.length + (j.length ? "" : " — порожня matrix, workflow впаде з помилкою");
      yaml.innerHTML = "";
      var L = [["name: ci"], ["on:"], ["  push:"], ["    branches: [main]"], ["  pull_request:"], ["jobs:"], ["  build-test:"],
        ["    runs-on: " + (two ? "${{ matrix.os }}" : "ubuntu-24.04"), two], ["    strategy:"], ["      fail-fast: false"], ["      matrix:"],
        ["        compiler: [" + S.comp.join(", ") + "]", S.comp.join() !== "gcc"]];
      if (two) L.push(["        os: [" + S.os.join(", ") + "]", true]);
      L.push(["    steps:"], ["      - name: Отримати код"], ["        uses: actions/checkout@v4"], ["      - name: Інструменти"],
        ["        run: sudo apt-get update && sudo apt-get install -y cmake gcc" + (S.comp.indexOf("clang") >= 0 ? " clang" : ""), S.comp.indexOf("clang") >= 0],
        ["      - name: Unity"], ["        run: ./get_unity.sh"], ["      - name: Збірка (${{ matrix.compiler }})"],
        ["        run: |"], ["          cmake -S . -B build -DCMAKE_C_COMPILER=${{ matrix.compiler }} -DCMAKE_BUILD_TYPE=Release"], ["          cmake --build build"],
        ["      - name: Тести"], ["        run: ctest --test-dir build --output-on-failure"]);
      if (S.art) L.push(["      - uses: actions/upload-artifact@v4", true], ["        with:", true],
        ["          name: battery_monitor" + (S.uniq ? "-${{ matrix.compiler }}" : ""), true], ["          path: build/battery_monitor", true]);
      L.forEach(function (x) { yaml.appendChild(h("span", { class: x[1] ? "chg" : "" }, x[0])); yaml.appendChild(document.createTextNode("\n")); });
    }
    function drawBadge() {
      badge.innerHTML = "";
      var c = status === "passing" ? "#2e8540" : status === "failing" ? "#c0392b" : status === "running" ? "#b8860b" : "#9f9f9f";
      badge.appendChild(h("span", {}, "CI"));
      badge.appendChild(h("span", { style: "background:" + c }, status || "no status"));
    }
    function stepsFor(jb, idx, all) {
      var mac = jb.os === "macos-latest";
      var S1 = [
        ["Set up job", "Runner: " + jb.os + "\nmatrix: compiler=" + jb.cc + (S.os.length > 1 || mac ? ", os=" + jb.os : ""), true],
        ["Отримати код", "Syncing repository: <user>/battery-monitor\nHEAD is now at a1b2c3d Battery monitor with CI", true],
        ["Інструменти", mac ? "Run sudo apt-get update && sudo apt-get install -y cmake gcc\nsudo: apt-get: command not found\nError: Process completed with exit code 1.\n\n(на macOS немає apt — потрібен brew або інший крок для цієї ОС)"
          : "Reading package lists...\ncmake is already the newest version\n" + (jb.cc === "clang" ? "clang is already the newest version (1:18.0-59~exp2).\n" : "") + "0 upgraded, 0 newly installed", !mac],
        ["Unity", "Cloning into '.../third_party/Unity'...\nГотово: Unity v2.6.1 у .../third_party/Unity", true],
        ["Збірка (" + jb.cc + ")", "-- The C compiler identification is " + CC[jb.cc] + "\n-- Configuring done\n-- Build files have been written to: .../build\n[ 50%] Built target battery_monitor\n[100%] Built target battery_tests", true],
        ["Тести", S.broken
          ? "    Start 1: battery_tests\n1/1 Test #1: battery_tests ....................***Failed    0.00 sec\n.../tests/test_battery.c:16:test_percent_in_range:FAIL: Expected 95 Was 94\n.../tests/test_battery.c:47:test_percent_is_clamped:PASS\n...\n5 Tests 1 Failures 0 Ignored \nFAIL\n\n0% tests passed, 1 tests failed out of 1\nErrors while running CTest\nError: Process completed with exit code 8."
          : "    Start 1: battery_tests\n1/1 Test #1: battery_tests ....................   Passed    0.00 sec\n\n100% tests passed, 0 tests failed out of 1", !S.broken]
      ];
      if (S.art) {
        var dup = !S.uniq && all.filter(function (x) { return true; }).length > 1 && idx > 0;
        S1.push(["upload-artifact", dup ? "Error: Failed to CreateArtifact: (409) Conflict: an artifact with this name already exists on the workflow run\n(у v4 ім'я має бути унікальним — додай ${{ matrix.compiler }})"
          : "Uploaded artifact battery_monitor" + (S.uniq ? "-" + jb.cc : "") + " (1 file)", !dup]);
      }
      return S1;
    }
    function clear() { timers.forEach(clearTimeout); timers = []; }
    function push() {
      clear();
      var J = jobs();
      jobsBox.innerHTML = ""; art.textContent = "";
      if (!J.length) { status = "failing"; drawBadge(); art.textContent = "Invalid workflow: matrix порожня — не створено жодного job."; return; }
      status = "running"; drawBadge();
      var done = 0, failed = 0, arts = [];
      J.forEach(function (jb, idx) {
        var steps = stepsFor(jb, idx, J);
        var box = h("div", { class: "ci-job", "data-job": jb.cc + "-" + jb.os }, h("h5", {}, "build-test (" + jb.cc + (S.os.length > 1 || jb.os !== "ubuntu-24.04" ? ", " + jb.os : "") + ")"));
        var log = h("div", { class: "ci-log", hidden: true });
        var els = steps.map(function (s) {
          var ic = h("span", { class: "ic" }, "·");
          var el = h("div", { class: "ci-step" }, h("button", { type: "button", onclick: function () { log.hidden = false; log.textContent = el.dataset.log || "крок ще не виконувався"; } }, ic, s[0]));
          el.ic = ic; box.appendChild(el); return el;
        });
        box.appendChild(log);
        jobsBox.appendChild(box);
        var k = 0, dead = false;
        function next() {
          if (k >= steps.length) { finish(); return; }
          var el = els[k], s = steps[k];
          if (dead) { el.className = "ci-step skip"; el.ic.textContent = "⊘"; el.dataset.log = "пропущено: попередній крок упав"; k++; next(); return; }
          el.className = "ci-step run"; el.ic.textContent = "◌";
          timers.push(setTimeout(function () {
            el.className = "ci-step " + (s[2] ? "ok" : "bad"); el.ic.textContent = s[2] ? "✓" : "✗"; el.dataset.log = s[1];
            if (!s[2]) { dead = true; log.hidden = false; log.textContent = s[0] + "\n" + s[1]; }
            if (s[0] === "upload-artifact" && s[2]) arts.push("battery_monitor" + (S.uniq ? "-" + jb.cc : ""));
            k++; next();
          }, 140));
        }
        function finish() {
          box.classList.add(dead ? "bad" : "ok");
          done++; if (dead) failed++;
          if (done === J.length) {
            status = failed ? "failing" : "passing"; drawBadge();
            art.textContent = (failed ? "✗ " + failed + " з " + J.length + " jobs червоні — main зламано, PR не зливають. " : "✓ Усі " + J.length + " jobs зелені. ") +
              (arts.length ? "Artifacts: " + arts.join(", ") : S.art ? "" : "Артефактів немає (TODO 3).");
          }
        }
        next();
      });
    }
    function release() {
      var t = tag.value.trim();
      relLog.textContent = "$ git tag " + t + "\n$ git push origin " + t + "\n";
      if (!/^v/.test(t) || !/^[\w.\-]+$/.test(t)) { relLog.textContent += "\n(тег не підходить під 'v*' — workflow release не запустився)"; return; }
      if (S.releases.indexOf(t) >= 0) { relLog.textContent += "! [rejected] " + t + " -> " + t + " (already exists)"; return; }
      relLog.textContent += " * [new tag]  " + t + " -> " + t + "\n\nrelease: Збірка і тести …";
      timers.push(setTimeout(function () {
        if (S.broken) { relLog.textContent += " ✗ ctest: 1 tests failed\nError: Process completed with exit code 8.\nКрок «GitHub Release» пропущено — зламаний код не публікується."; return; }
        relLog.textContent += " ✓\nrelease: GitHub Release …\n$ gh release create \"" + t + "\" build/battery_monitor --title \"" + t + "\" --generate-notes\nhttps://github.com/<user>/battery-monitor/releases/tag/" + t;
        S.releases.push(t); save(); drawRel();
      }, 400));
    }
    function drawRel() {
      relList.innerHTML = "";
      S.releases.slice().reverse().forEach(function (t, i) {
        relList.appendChild(h("div", { class: "ci-rel", "data-rel": t }, h("b", {}, t + (i === 0 ? "  Latest" : "")), h("div", { class: "w-hint" }, "Assets: battery_monitor · Source code (zip) · Source code (tar.gz)")));
      });
      if (S.releases.length) relList.appendChild(h("button", { type: "button", class: "btn", onclick: function () { S.releases = []; save(); drawRel(); } }, "Видалити релізи"));
      var m = /^v(\d+)\.(\d+)\.(\d+)$/.exec(S.releases[S.releases.length - 1] || "");
      if (m) tag.value = "v" + m[1] + "." + m[2] + "." + (+m[3] + 1);
    }
    drawYaml(); drawBadge(); drawRel();
  });
})();
