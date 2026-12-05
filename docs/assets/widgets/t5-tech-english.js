/* Тема 5, урок 11: флеш-картки зі словника уроку (7 розділів «Словник: …», 160 слів, з прикладами),
 * режим тесту з варіантами, лічильник вивченого (EDC.store), озвучення speechSynthesis (якщо є англійський голос). */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-tech-english";
  // [назва розділу, [[EN, UA, приклад], ...]]
  var VOC = [["embedded і електроніка", [["microcontroller (MCU)", "мікроконтролер", "The MCU runs at 180 MHz."], ["firmware", "прошивка", "Flash the new firmware to the board."], ["to flash", "прошити", "I flashed the board via ST-LINK."], ["peripheral", "периферія (UART, SPI, таймер)", "The SPI peripheral is not clocked."], ["register", "регістр", "Set bit 5 in the ODR register."], ["pin / pinout", "вивід / розпіновка", "Check the pinout before wiring."], ["GPIO", "порт введення-виведення", "Configure PA5 as a GPIO output."], ["pull-up resistor", "підтягувальний резистор", "I2C lines need pull-up resistors."], ["interrupt / ISR", "переривання / обробник", "Keep the ISR short."], ["timer", "таймер", "The timer generates a 50 Hz PWM signal."], ["PWM (duty cycle)", "ШІМ (коефіцієнт заповнення)", "Set the duty cycle to 7.5%."], ["ADC", "АЦП", "The ADC reads the battery voltage."], ["clock / clock source", "тактування / джерело тактування", "The external crystal is the clock source."], ["baud rate", "швидкість (бод)", "The GPS uses 9600 baud by default."], ["bus", "шина", "Two sensors share the I2C bus."], ["ground (GND)", "земля, загальний провід", "Connect the grounds together."], ["supply voltage", "напруга живлення", "The supply voltage is 3.3 V."], ["current draw", "споживаний струм", "The current draw is 15 mA in sleep mode."], ["watchdog", "сторожовий таймер", "The watchdog resets the MCU if the loop hangs."], ["bootloader", "завантажувач", "Hold BOOT0 to enter the bootloader."], ["debugger / breakpoint", "відлагоджувач / точка зупинки", "Set a breakpoint in the ISR."], ["stack overflow", "переповнення стеку", "The task crashed because of a stack overflow."], ["heap", "купа", "Avoid heap allocation in the control loop."], ["real-time", "реального часу", "FreeRTOS is a real-time operating system."], ["task / scheduler", "задача / планувальник", "The scheduler switches tasks every tick."], ["mutex / semaphore", "м'ютекс / семафор", "Protect the buffer with a mutex."], ["ring buffer", "кільцевий буфер", "UART data goes into a ring buffer."], ["checksum / CRC", "контрольна сума", "The packet is dropped on CRC mismatch."], ["endianness (little-endian)", "порядок байтів", "MAVLink fields are little-endian."], ["datasheet", "технічна документація на чип", "According to the datasheet, the max current is 25 mA."]]], ["мова C і збірка", [["source file / header file", "файл коду (.c) / заголовковий файл (.h)", "Declare the function in the header file."], ["include guard", "захист від повторного включення", "The header is missing an include guard."], ["declaration / definition", "оголошення / визначення", "The declaration doesn't match the definition."], ["pointer / null pointer", "вказівник / нульовий вказівник", "The function crashes on a null pointer."], ["to dereference", "розіменувати (взяти значення за вказівником)", "Don't dereference the pointer before the check."], ["function pointer", "вказівник на функцію", "Pass the ADC reader as a function pointer."], ["struct / enum", "структура / перелічення", "The telemetry packet is a struct."], ["macro / preprocessor", "макрос / препроцесор", "CHECK is a macro, not a function."], ["array / buffer / out of bounds", "масив / буфер / вихід за межі", "The loop reads out of bounds."], ["buffer overflow", "переповнення буфера", "Use snprintf to avoid a buffer overflow."], ["memory leak", "витік пам'яті", "Every malloc needs a free, or we leak memory."], ["undefined behaviour (UB)", "невизначена поведінка", "Shifting a 32-bit value by 32 is undefined behaviour."], ["integer overflow / integer division", "переповнення цілого / ціле ділення", "The root cause was integer division."], ["cast / implicit conversion", "приведення типу / неявне перетворення", "Add an explicit cast to uint16_t."], ["segmentation fault (segfault)", "падіння через доступ до чужої пам'яті", "The parser segfaults on an empty line."], ["compiler warning", "попередження компілятора", "Fix all compiler warnings before review."], ["linker error / undefined reference", "помилка лінкера / невизначене посилання", "`undefined reference to 'setUp'` is a linker error."], ["object file / static library", "об'єктний файл / статична бібліотека", "CMake builds the logic as a static library."], ["volatile", "`volatile` (змінну може змінити залізо або переривання)", "The flag set in the ISR must be volatile."], ["sanitizer (ASan, UBSan)", "санітайзер (перевірка пам'яті під час роботи)", "AddressSanitizer found a heap overflow."]]], ["мережі", [["network interface", "мережевий інтерфейс", "The capture runs on the loopback interface."], ["IP address", "IP-адреса", "The companion has a static IP address."], ["subnet / subnet mask", "підмережа / маска", "Both hosts must be in the same subnet."], ["default gateway", "шлюз за замовчуванням", "The default gateway is 192.168.1.1."], ["routing table", "таблиця маршрутизації", "Add a static route to the routing table."], ["hop", "перехід (через роутер)", "The packet takes two hops."], ["switch / router", "комутатор / маршрутизатор", "The camera is connected to port 3 of the switch."], ["broadcast", "широкомовна розсилка", "ARP requests are broadcast."], ["VLAN / trunk port", "VLAN / магістральний порт", "VLAN 20 is allowed on the trunk port."], ["packet / frame", "пакет / кадр", "The frame is 106 bytes long."], ["header / payload", "заголовок / корисні дані", "The UDP header is 8 bytes."], ["port (TCP/UDP)", "порт", "SITL listens on TCP port 5760."], ["socket", "сокет", "Open a UDP socket and bind it."], ["to bind / to listen", "прив'язати / слухати", "The server binds to 0.0.0.0."], ["handshake", "рукостискання", "The TCP handshake completed."], ["retransmission", "повторна передача", "We see many retransmissions on the radio link."], ["packet loss", "втрата пакетів", "Packet loss is 3%."], ["latency", "затримка", "Telemetry latency is about 200 ms."], ["bandwidth / throughput", "смуга / пропускна здатність", "Video uses most of the bandwidth."], ["jitter", "коливання затримки", "High jitter breaks the video stream."], ["timeout", "тайм-аут", "The connection timed out."], ["to capture traffic", "захопити трафік", "Capture the traffic with tcpdump."], ["filter", "фільтр", "Apply the display filter `tcp.port == 5760`."], ["DNS / to resolve", "DNS / розпізнати ім'я", "The hostname does not resolve."], ["NAT", "трансляція адрес", "The modem is behind NAT."], ["firewall", "міжмережевий екран", "The firewall blocks UDP 14550."]]], ["Linux", [["shell / terminal", "оболонка / термінал", "Run the command in the shell."], ["path", "шлях", "Add the folder to your PATH."], ["environment variable", "змінна середовища", "Set the `CC` environment variable to clang."], ["permission denied", "доступ заборонено", "I got \"Permission denied\" when opening /dev/ttyUSB0."], ["owner / group", "власник / група", "Change the owner with chown."], ["root / superuser", "адміністратор", "Don't run Wireshark as root."], ["process / PID", "процес / ідентифікатор", "Find the PID of the logger."], ["to kill a process", "завершити процес", "Kill the process with SIGTERM first."], ["signal", "сигнал", "The service handles SIGTERM gracefully."], ["service / daemon", "сервіс / демон", "The telemetry service failed to start."], ["to enable (a service)", "увімкнути автозапуск", "Enable the service so it starts on boot."], ["log / journal", "журнал", "Check the journal for errors."], ["package / package manager", "пакет / менеджер пакетів", "Install it with the package manager."], ["dependency", "залежність", "The build fails because of a missing dependency."], ["pipe / redirect", "конвеєр / перенаправлення", "Pipe the output to grep."], ["exit code", "код виходу", "The script returns exit code 1 on error."], ["script", "скрипт", "I wrote a bash script to parse the logs."], ["remote host", "віддалений вузол", "Copy the file to the remote host with scp."], ["SSH key", "SSH-ключ", "Add your public SSH key to the server."], ["to mount", "змонтувати", "The SD card is mounted at /media/pi."]]], ["дрони і автопілот", [["UAV / drone", "БПЛА / дрон", "The UAV returned home safely."], ["autopilot / flight controller", "автопілот / польотний контролер", "The flight controller runs ArduPilot."], ["ground control station (GCS)", "наземна станція керування", "Connect the GCS to TCP 5760."], ["companion computer", "бортовий комп'ютер", "The companion computer streams video."], ["telemetry", "телеметрія", "Telemetry is sent at 4 Hz."], ["heartbeat", "серцебиття (сигнал «я живий»)", "No heartbeat for 3 seconds."], ["to arm / disarm", "увімкнути / вимкнути мотори", "The vehicle refuses to arm."], ["takeoff / landing", "зліт / посадка", "Takeoff to 10 m."], ["flight mode", "режим польоту", "Switch the flight mode to GUIDED."], ["waypoint / mission", "точка маршруту / місія", "The mission has five waypoints."], ["geofence", "геозона", "The vehicle breached the geofence."], ["return to launch (RTL)", "повернення додому", "RTL is triggered on low battery."], ["failsafe", "аварійний захист", "The radio failsafe did not trigger."], ["altitude / heading", "висота / курс", "Altitude is relative to home."], ["attitude (roll, pitch, yaw)", "орієнтація (крен, тангаж, рискання)", "Attitude is reported in degrees."], ["GPS fix / satellites", "фіксація GPS / супутники", "We have a 3D fix with 12 satellites."], ["battery cell / voltage sag", "банка батареї / просідання напруги", "Voltage sags under load."], ["ESC / motor / propeller", "регулятор / мотор / пропелер", "Remove the propellers before testing."], ["parameter", "параметр", "Set the parameter FENCE_ENABLE to 1."], ["simulator (SITL)", "симулятор", "The bug reproduces in SITL."]]], ["тестування і баг-трекінг", [["bug / defect / issue", "помилка / дефект / тікет", "I filed an issue on GitHub."], ["to reproduce (repro)", "відтворити", "I can't reproduce it on my machine."], ["steps to reproduce", "кроки відтворення", "Please add steps to reproduce."], ["expected / actual result", "очікуваний / фактичний результат", "Expected: 94%. Actual: 77%."], ["workaround", "обхідний шлях", "As a workaround, restart the service."], ["root cause", "першопричина", "The root cause was integer division."], ["regression", "регресія (повернення старого бага)", "This is a regression from v1.3."], ["severity / priority", "серйозність / пріоритет", "Severity: major, priority: high."], ["edge case", "граничний випадок", "Zero cells is an edge case."], ["flaky test", "нестабільний тест", "The SITL test is flaky: it fails 1 in 20 runs."], ["unit / integration test", "модульний / інтеграційний тест", "Add a unit test for the parser."], ["test case / test plan", "тест-кейс / тест-план", "The test plan has 40 test cases."], ["test fixture (setUp / tearDown)", "підготовка і прибирання для тесту", "Reset the fake HAL in setUp."], ["fake / stub / mock", "заглушка замість справжнього модуля", "The test uses a fake ADC."], ["to pass / to fail", "пройти / впасти (про тест)", "Two tests fail on clang."], ["test coverage", "покриття тестами", "Coverage is 80%."], ["assertion", "перевірка (assert)", "The assertion failed on line 42."], ["crash / hang / freeze", "падіння / зависання", "The app crashes on startup."], ["intermittent", "періодичний, нестабільний", "An intermittent CRC error."], ["log / stack trace", "журнал / стек викликів", "Attach the full stack trace."], ["triage", "розбір і сортування тікетів", "We triage new issues every morning."], ["duplicate", "дубль", "Closing as a duplicate of #12."], ["to assign", "призначити", "The bug is assigned to Oleh."], ["fix / patch", "виправлення", "The fix is in PR #57."]]], ["Git, CI і робота в команді", [["repository (repo)", "репозиторій", "Clone the repo."], ["commit", "коміт", "Commit your changes with a clear message."], ["branch / to merge", "гілка / злити", "Merge the branch into main."], ["merge conflict", "конфлікт злиття", "Resolve the merge conflict."], ["pull request (PR) / merge request", "запит на злиття", "I opened a PR for the fix."], ["code review / reviewer", "перегляд коду / рецензент", "The reviewer requested changes."], ["to approve", "схвалити", "The PR was approved."], ["to revert", "відкотити", "Revert the commit that broke the build."], ["tag / release", "тег / реліз", "Tag the release v1.0.0."], ["build", "збірка", "The build is broken."], ["pipeline / workflow", "конвеєр CI", "The pipeline failed at the test stage."], ["artifact", "артефакт", "Download the firmware artifact."], ["warning / error", "попередження / помилка", "Treat warnings as errors."], ["to deploy", "розгорнути", "Deploy the new version to the server."], ["backlog / sprint", "список задач / спринт", "It's in the backlog for the next sprint."], ["deadline / estimate", "термін / оцінка", "My estimate is two days."], ["blocker / blocked by", "блокер / заблоковано", "I'm blocked by the missing hardware."], ["stand-up", "щоденна коротка зустріч", "I'll mention it at the stand-up."], ["requirement / spec", "вимога / специфікація", "It doesn't meet the requirement."], ["to refactor", "переписати без зміни поведінки", "I refactored the parser."]]]];
  var CSS =
    ".wid-t5-tech-english .te-card{border:2px solid var(--accent);border-radius:14px;padding:18px 16px;min-height:150px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;background:var(--bg);cursor:pointer;margin:8px 0;width:100%;box-sizing:border-box;font:inherit;color:inherit}" +
    ".wid-t5-tech-english .te-card:focus-visible{outline:3px solid var(--accent);outline-offset:2px}" +
    ".wid-t5-tech-english .te-card.back{background:var(--accent-soft)}" +
    ".wid-t5-tech-english .te-w{font-size:24px;font-weight:700;overflow-wrap:anywhere}" +
    ".wid-t5-tech-english .te-ex{font-size:14px;color:var(--muted);margin-top:8px;font-style:italic;overflow-wrap:anywhere}" +
    ".wid-t5-tech-english .te-sec{font-size:12px;color:var(--muted);margin-bottom:6px}" +
    ".wid-t5-tech-english .te-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px;margin:8px 0}" +
    ".wid-t5-tech-english .te-opts .btn{text-align:left;white-space:normal}" +
    ".wid-t5-tech-english .te-bar{height:10px;border-radius:5px;background:var(--surface-2);overflow:hidden;margin:4px 0}" +
    ".wid-t5-tech-english .te-bar i{display:block;height:100%;background:var(--good);transition:width .3s}" +
    ".wid-t5-tech-english .te-secs{font-size:13px;color:var(--muted)}";

  function clean(s) { return s.replace(/`/g, ""); }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  EDC.register(ID, "технічна англійська: флеш-картки і тест", function (body) {
    var st = EDC.store(ID, { learned: [], sec: -1, dir: "en", mode: "cards" });
    var S = st.get();
    var learned = {};
    (Array.isArray(S.learned) ? S.learned : []).forEach(function (k) { learned[k] = 1; });
    var sec = typeof S.sec === "number" ? S.sec : -1, dir = S.dir === "ua" ? "ua" : "en", mode = S.mode === "test" ? "test" : "cards";
    var deck = [], pos = 0, flipped = false, score = { ok: 0, all: 0 }, voice = null;
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" }, "Слова зі словника цього уроку. Клікни картку (або Enter), щоб перевернути; «Знаю» позначає слово вивченим. У режимі тесту вибери правильний переклад."));
    var secSel = h("select", { id: ID + "-sec" }, h("option", { value: "-1" }, "усі розділи"), VOC.map(function (s, i) { return h("option", { value: i }, s[0] + " (" + s[1].length + ")"); }));
    secSel.value = String(sec);
    var dirSel = h("select", { id: ID + "-dir" }, h("option", { value: "en" }, "EN → UA"), h("option", { value: "ua" }, "UA → EN"));
    dirSel.value = dir;
    var bCards = h("button", { type: "button", class: "btn", onclick: function () { mode = "cards"; build(); } }, "Картки");
    var bTest = h("button", { type: "button", class: "btn", onclick: function () { mode = "test"; build(); } }, "Тест");
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-sec" }, "Розділ:"), secSel, h("label", { for: ID + "-dir" }, "Напрям:"), dirSel, bCards, bTest));
    var prog = h("div", { role: "status" }), bar = h("i", {}), secs = h("div", { class: "te-secs" });
    wrap.appendChild(prog); wrap.appendChild(h("div", { class: "te-bar" }, bar)); wrap.appendChild(secs);
    var stage = h("div", {});
    wrap.appendChild(stage);
    secSel.addEventListener("change", function () { sec = +secSel.value; build(); });
    dirSel.addEventListener("change", function () { dir = dirSel.value; build(); });

    function key(si, wi) { return si + ":" + wi; }
    function save() { st.set({ learned: Object.keys(learned), sec: sec, dir: dir, mode: mode }); }
    function pool() {
      var out = [];
      VOC.forEach(function (s, si) { if (sec >= 0 && si !== sec) return; s[1].forEach(function (w, wi) { out.push({ si: si, wi: wi, w: w }); }); });
      return out;
    }
    function paintProg() {
      var all = 0, got = 0, parts = [];
      VOC.forEach(function (s, si) {
        var g = 0; s[1].forEach(function (w, wi) { if (learned[key(si, wi)]) g++; });
        all += s[1].length; got += g; parts.push(s[0] + " " + g + "/" + s[1].length);
      });
      prog.textContent = "Вивчено: " + got + " з " + all + (mode === "test" && score.all ? " · тест: " + score.ok + " з " + score.all : "");
      bar.style.width = (100 * got / all).toFixed(1) + "%";
      secs.textContent = parts.join(" · ");
    }
    function findVoice() {
      try {
        if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return null;
        var vs = window.speechSynthesis.getVoices() || [];
        return vs.filter(function (v) { return /^en(-|_|$)/i.test(v.lang); })[0] || null;
      } catch (e) { return null; }
    }
    function speak(text) {
      try {
        var u = new SpeechSynthesisUtterance(text);
        u.lang = voice.lang; u.voice = voice; u.rate = 0.9;
        window.speechSynthesis.cancel(); window.speechSynthesis.speak(u);
      } catch (e) { /* озвучення недоступне — нічого страшного */ }
    }
    function speakBtn(text) {
      if (!voice) return null;
      return h("button", { type: "button", class: "btn", "aria-label": "Озвучити англійською", onclick: function (e) { e.stopPropagation(); speak(text); } }, "🔊 вимова");
    }
    function build() {
      bCards.className = "btn" + (mode === "cards" ? " primary" : ""); bTest.className = "btn" + (mode === "test" ? " primary" : "");
      bCards.setAttribute("aria-pressed", mode === "cards" ? "true" : "false"); bTest.setAttribute("aria-pressed", mode === "test" ? "true" : "false");
      var p = pool();
      var fresh = p.filter(function (x) { return !learned[key(x.si, x.wi)]; });
      deck = shuffle(mode === "cards" && fresh.length ? fresh : p);
      pos = 0; flipped = false; score = { ok: 0, all: 0 };
      save(); show();
    }
    function show() {
      paintProg();
      stage.innerHTML = "";
      if (!deck.length) return;
      var c = deck[pos % deck.length], w = c.w, en = clean(w[0]), ua = clean(w[1]), ex = clean(w[2] || "");
      var front = dir === "en" ? en : ua, back = dir === "en" ? ua : en;
      if (mode === "cards") {
        var card = h("button", { type: "button", class: "te-card" + (flipped ? " back" : ""), "aria-live": "polite", onclick: function () { flipped = !flipped; show(); } },
          h("div", { class: "te-sec" }, VOC[c.si][0] + (learned[key(c.si, c.wi)] ? " · вивчено ✓" : "")),
          h("div", { class: "te-w" }, flipped ? back : front),
          flipped ? h("div", { class: "te-ex" }, ex) : h("div", { class: "te-ex" }, "клікни, щоб перевернути"));
        stage.appendChild(card);
        stage.appendChild(h("div", { class: "w-row" },
          h("button", { type: "button", class: "btn good", onclick: function () { learned[key(c.si, c.wi)] = 1; save(); nextCard(); } }, "Знаю ✓"),
          h("button", { type: "button", class: "btn", onclick: function () { delete learned[key(c.si, c.wi)]; save(); nextCard(); } }, "Ще повторити"),
          speakBtn(en),
          h("span", { class: "w-hint" }, "картка " + (pos % deck.length + 1) + " з " + deck.length)));
      } else {
        var others = shuffle(pool().filter(function (x) { return x !== c && clean(x.w[dir === "en" ? 1 : 0]) !== back; })).slice(0, 3);
        var opts = shuffle(others.map(function (x) { return clean(x.w[dir === "en" ? 1 : 0]); }).concat([back]));
        var res = h("div", { role: "status", style: "min-height:2.8em" });
        var grid = h("div", { class: "te-opts" });
        var answered = false;
        opts.forEach(function (o) {
          var b = h("button", { type: "button", class: "btn", onclick: function () {
            if (answered) return;
            answered = true; score.all++;
            var good = o === back;
            if (good) { score.ok++; learned[key(c.si, c.wi)] = 1; save(); }
            Array.prototype.forEach.call(grid.children, function (x) { if (x.textContent === back) x.className = "btn good"; else if (x === b) x.className = "btn bad"; x.disabled = true; });
            res.className = good ? "w-ok" : "w-bad";
            res.textContent = (good ? "Так! " : "Ні, правильно: " + back + ". ") + ex;
            paintProg();
          } }, o);
          grid.appendChild(b);
        });
        stage.appendChild(h("div", { class: "te-card", style: "cursor:default" }, h("div", { class: "te-sec" }, VOC[c.si][0] + " · питання " + (score.all + 1)), h("div", { class: "te-w" }, front)));
        stage.appendChild(grid);
        stage.appendChild(res);
        stage.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn primary", onclick: nextCard }, "Далі ▶"), speakBtn(en)));
      }
    }
    function nextCard() { pos = (pos + 1) % deck.length; flipped = false; show(); }
    wrap.appendChild(h("div", { class: "w-row" }, h("button", { type: "button", class: "btn", onclick: function () { learned = {}; save(); build(); } }, "Скинути вивчене")));
    voice = findVoice();
    try {
      if (window.speechSynthesis && !voice && "onvoiceschanged" in window.speechSynthesis) {
        window.speechSynthesis.addEventListener("voiceschanged", function () { if (!voice) { voice = findVoice(); if (voice) show(); } });
      }
    } catch (e) { /* ок */ }
    build();
  });
})();
