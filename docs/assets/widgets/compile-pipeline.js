/* Віджет уроку 1: шлях hello.c від тексту до запуску (ПК і STM32). */
(function () {
  "use strict";
  var h = EDC.h;

  var SRC = [
    "#include <stdio.h>",
    "#define MOTORS 4",
    "",
    "int main(void)",
    "{",
    "    printf(\"Motors: %d\\n\", MOTORS);",
    "    return 0;",
    "}"
  ];

  var STAGES = ["Код", "Препроцесор", "Компілятор", "Асемблер", "Лінкер", "Запуск"];

  // Кожен крок: title, text, cmd (рядки команд), out (рядки виводу/вмісту), hit (індекси рядків out для підсвітки), files
  var PC = [
    {
      title: "Вихідний код: hello.c",
      text: "Звичайний текстовий файл, який ти пишеш у редакторі. Процесор його не розуміє — це лише літери. " +
        "Рядки з # — команди для препроцесора, решта — мова C.",
      cmd: ["nano hello.c        # або VS Code", "wc -l hello.c", "8 hello.c"],
      out: SRC, hit: [0, 1], files: "hello.c (8 рядків тексту)"
    },
    {
      title: "1. Препроцесор: пошук і заміна в тексті",
      text: "Рядок #include <stdio.h> замінено на вміст файлу stdio.h (сотні рядків оголошень, серед них — printf). " +
        "Слово MOTORS замінено на 4, а рядок #define зник. Результат — усе ще текст на C.",
      cmd: ["gcc -std=c11 -E hello.c -o hello.i", "wc -l hello.i", "549 hello.i      # gcc 13, Ubuntu 24.04"],
      out: [
        "...  (≈540 рядків зі stdio.h і файлів, які він підключає)",
        "extern int printf (const char *__restrict __format, ...);",
        "...",
        "# 4 \"hello.c\"",
        "int main(void)",
        "{",
        "    printf(\"Motors: %d\\n\", 4);",
        "    return 0;",
        "}"
      ],
      hit: [1, 6], files: "hello.c → hello.i (текст, ~549 рядків)"
    },
    {
      title: "2. Компілятор: C → команди процесора (асемблер)",
      text: "Компілятор перевіряє правила мови (тут ловляться помилки) і перекладає C у команди процесора x86-64. " +
        "Асемблер — це текстовий запис машинних команд. Бачиш, як 4 стало командою «поклади 4 у регістр esi»?",
      cmd: ["gcc -std=c11 -S hello.c -o hello.s", "less hello.s"],
      out: [
        ".LC0:",
        "        .string \"Motors: %d\\n\"",
        "main:",
        "        endbr64",
        "        pushq   %rbp",
        "        movq    %rsp, %rbp",
        "        movl    $4, %esi          <- MOTORS = 4",
        "        leaq    .LC0(%rip), %rax  <- адреса рядка формату",
        "        movq    %rax, %rdi",
        "        movl    $0, %eax",
        "        call    printf@PLT        <- виклик printf",
        "        movl    $0, %eax          <- return 0",
        "        popq    %rbp",
        "        ret"
      ],
      hit: [6, 10], files: "hello.i → hello.s (текст, асемблер x86-64; службові рядки .cfi прибрано)"
    },
    {
      title: "3. Асемблер: об'єктний файл hello.o",
      text: "Тепер це вже не текст, а байти машинного коду — саме їх виконує процесор. " +
        "be 04 00 00 00 — це «movl $4, %esi». А e8 00 00 00 00 — виклик printf, але адреса ще нулі: " +
        "де лежить printf, файл hello.o не знає. Це заповнить лінкер.",
      cmd: ["gcc -std=c11 -c hello.c -o hello.o", "objdump -d hello.o", "nm hello.o"],
      out: [
        "початок файлу: 7f 45 4c 46 02 01 01 00 ...   (7f 'E' 'L' 'F' — формат ELF)",
        "",
        "main:",
        "  f3 0f 1e fa            endbr64",
        "  55                     push   %rbp",
        "  48 89 e5               mov    %rsp,%rbp",
        "  be 04 00 00 00         mov    $0x4,%esi",
        "  48 8d 05 00 00 00 00   lea    0x0(%rip),%rax",
        "  48 89 c7               mov    %rax,%rdi",
        "  b8 00 00 00 00         mov    $0x0,%eax",
        "  e8 00 00 00 00         call   ...  <- адреса printf ще невідома",
        "  b8 00 00 00 00         mov    $0x0,%eax",
        "  5d                     pop    %rbp",
        "  c3                     ret",
        "",
        "nm hello.o:   T main     U printf   (U = undefined, «шукай деінде»)"
      ],
      hit: [6, 10, 15], files: "hello.s → hello.o (1512 байтів, машинний код лише твого файлу)"
    },
    {
      title: "4. Лінкер: склеює все в готову програму",
      text: "Лінкер додає стартовий код (_start, який викликає main) і з'єднує виклик printf зі стандартною " +
        "бібліотекою C (libc). Тепер у файлі немає «дірок» — це виконуваний файл.",
      cmd: ["gcc hello.o -o hello", "ls -l hello", "file hello"],
      out: [
        "-rwxr-xr-x 1 student student 15960 Dec  5 10:00 hello",
        "",
        "hello: ELF 64-bit LSB pie executable, x86-64, dynamically linked, ...",
        "",
        "x у -rwxr-xr-x — файл можна запускати",
        "x86-64 — машинний код для процесора ноутбука"
      ],
      hit: [0, 2], files: "hello.o + libc → hello (≈16 КБ)"
    },
    {
      title: "5. Запуск",
      text: "ОС копіює машинний код з диска в RAM, процесор починає з main. printf друкує рядок, " +
        "main повертає 0 — код повернення «все добре».",
      cmd: ["./hello", "Motors: 4", "echo $?", "0"],
      out: SRC, hit: [5, 6], files: "hello → RAM → процесор виконує main"
    }
  ];

  var ARM = "arm-none-eabi-gcc -std=c11 -mcpu=cortex-m4 -mthumb";
  var MCU = [
    {
      title: "Вихідний код: той самий hello.c",
      text: "Код на C той самий — у цьому сила C. Але на справжньому МК main зазвичай не завершується (нескінченний цикл), " +
        "а printf має кудись друкувати — наприклад, у UART. Це налаштуємо в темі 3.",
      cmd: ["nano hello.c"], out: SRC, hit: [0, 1], files: "hello.c"
    },
    {
      title: "1. Препроцесор — так само, лише інший stdio.h",
      text: "Крос-компілятор бере заголовки зі своєї бібліотеки (newlib для ARM), а не з /usr/include ПК. " +
        "Заміна MOTORS → 4 така сама.",
      cmd: [ARM + " -E hello.c -o hello.i"],
      out: ["...  (оголошення з stdio.h бібліотеки newlib)", "int printf (const char *__restrict, ...);", "...",
        "int main(void)", "{", "    printf(\"Motors: %d\\n\", 4);", "    return 0;", "}"],
      hit: [5], files: "hello.c → hello.i"
    },
    {
      title: "2. Компілятор: команди ARM Cortex-M4 (Thumb)",
      text: "Тут головна різниця: команди зовсім інші, бо процесор інший (ARM, а не x86-64). " +
        "Тому програму з ноутбука не можна просто скопіювати на STM32. Фрагмент типовий для збірки без оптимізації (-O0); " +
        "точний вигляд залежить від версії компілятора.",
      cmd: [ARM + " -S hello.c -o hello.s"],
      out: ["main:", "        push    {r7, lr}", "        add     r7, sp, #0",
        "        movs    r1, #4          <- MOTORS = 4", "        ldr     r0, .L3         <- адреса рядка формату",
        "        bl      printf          <- виклик printf", "        movs    r3, #0          <- return 0",
        "        mov     r0, r3", "        pop     {r7, pc}", ".L3:", "        .word   .LC0"],
      hit: [3, 5], files: "hello.i → hello.s (асемблер ARM)"
    },
    {
      title: "3. Асемблер: hello.o для ARM",
      text: "Машинні команди Thumb займають 2 або 4 байти. 04 21 — «movs r1, #4». ff f7 fe ff — виклик printf, " +
        "адресу заповнить лінкер. Ці байти ноутбук виконати не може.",
      cmd: [ARM + " -c hello.c -o hello.o", "file hello.o", "hello.o: ELF 32-bit LSB relocatable, ARM, EABI5 ..."],
      out: ["main:", "  80 b5         push   {r7, lr}", "  00 af         add    r7, sp, #0", "  04 21         movs   r1, #4",
        "  03 48         ldr    r0, [pc, #12]", "  ff f7 fe ff   bl     printf   <- адреса ще невідома",
        "  00 23         movs   r3, #0", "  18 46         mov    r0, r3", "  80 bd         pop    {r7, pc}"],
      hit: [3, 5], files: "hello.s → hello.o"
    },
    {
      title: "4. Лінкер: .elf з адресами Flash і RAM",
      text: "Лінкеру потрібен скрипт (.ld), який каже, де у STM32F446RE Flash (з адреси 0x08000000, 512 КБ) " +
        "і RAM (з 0x20000000, 128 КБ), і стартовий файл (startup), що готує пам'ять і викликає main. " +
        "Результат — hello.elf, з нього objcopy робить «сирий» образ прошивки .bin.",
      cmd: [ARM + " -T STM32F446RETx_FLASH.ld \\", "    startup_stm32f446xx.s hello.o -o hello.elf",
        "arm-none-eabi-objcopy -O binary hello.elf hello.bin"],
      out: ["Flash  0x08000000  512 КБ   <- код і константи (рядок \"Motors: %d\\n\")",
        "RAM    0x20000000  128 КБ   <- змінні і стек",
        "", "hello.elf — програма + адреси + налагоджувальна інформація", "hello.bin — лише байти, які запишуть у Flash"],
      hit: [0], files: "hello.o + startup + бібліотеки → hello.elf → hello.bin"
    },
    {
      title: "5. Прошивка у Flash і запуск",
      text: "Програматор ST-Link (вбудований у плату Nucleo) записує байти у Flash. Після скидання (reset) процесор сам " +
        "починає виконувати код з Flash — ОС немає. Вивід побачиш у терміналі послідовного порту, якщо printf " +
        "перенаправлено в UART (тема 3).",
      cmd: ["st-flash write hello.bin 0x08000000   # або STM32CubeProgrammer", "./hello.elf     # спроба запустити на ПК:",
        "bash: ./hello.elf: cannot execute binary file: Exec format error"],
      out: ["Живлення / reset → Reset_Handler (startup) → main()", "", "UART-термінал:  Motors: 4"],
      hit: [2], files: "hello.bin → Flash STM32 → процесор Cortex-M4"
    }
  ];

  EDC.register("compile-pipeline", "шлях hello.c: від тексту до запуску", function (body) {
    body.classList.add("wid-compile-pipeline");
    body.appendChild(h("style", null,
      ".wid-compile-pipeline .cp-stages{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 12px}" +
      ".wid-compile-pipeline .cp-stage{font-size:13px;padding:5px 10px;border-radius:999px}" +
      ".wid-compile-pipeline .cp-stage[aria-current=step]{background:var(--accent);border-color:var(--accent);color:var(--surface);font-weight:600}" +
      ".wid-compile-pipeline .cp-stage.done{border-color:var(--accent);color:var(--accent-text)}" +
      ".wid-compile-pipeline .cp-title{font-weight:700;margin:4px 0}" +
      ".wid-compile-pipeline .cp-text{margin:4px 0 10px}" +
      ".wid-compile-pipeline .cp-cmd{min-height:0;margin:8px 0;padding:8px 12px;overflow-x:auto;white-space:pre;word-break:normal}" +
      ".wid-compile-pipeline .cp-files{font-size:13px;color:var(--muted);font-family:var(--mono)}" +
      ".wid-compile-pipeline .cp-lbl{font-size:12px;color:var(--muted);text-transform:uppercase;letter-spacing:.5px;margin-top:10px}"));

    var st = EDC.store("compile-pipeline", { step: 0, mode: "pc" });
    var s = st.get();
    var step = Math.max(0, Math.min(5, s.step | 0));
    var mode = s.mode === "mcu" ? "mcu" : "pc";

    var bPc = h("button", { type: "button", class: "btn", onclick: function () { mode = "pc"; render(); } }, "Для ПК (gcc)");
    var bMcu = h("button", { type: "button", class: "btn", onclick: function () { mode = "mcu"; render(); } }, "Для STM32 (arm-none-eabi-gcc)");
    body.appendChild(h("p", { class: "w-hint" }, "Натискай «Далі» і дивись, на що перетворюється файл на кожному кроці. Перемикач — порівняй збірку для ноутбука і для STM32."));
    body.appendChild(h("div", { class: "w-row", role: "group", "aria-label": "Платформа" }, bPc, bMcu));

    var stagesBox = h("div", { class: "cp-stages", role: "group", "aria-label": "Етапи збірки" });
    var stageBtns = STAGES.map(function (name, i) {
      var b = h("button", { type: "button", class: "btn cp-stage", onclick: function () { step = i; render(); } }, name);
      stagesBox.appendChild(b);
      return b;
    });
    body.appendChild(stagesBox);

    var title = h("div", { class: "cp-title", "aria-live": "polite" });
    var text = h("p", { class: "cp-text" });
    var cmd = h("div", { class: "w-term cp-cmd" });
    var outLbl = h("div", { class: "cp-lbl" }, "Що всередині файлу");
    var out = h("div", { class: "w-code cp-out" });
    var files = h("div", { class: "cp-files" });
    body.appendChild(title);
    body.appendChild(text);
    body.appendChild(h("div", { class: "cp-lbl" }, "Команда в терміналі"));
    body.appendChild(cmd);
    body.appendChild(outLbl);
    body.appendChild(out);
    body.appendChild(files);

    var prev = h("button", { type: "button", class: "btn", onclick: function () { if (step > 0) { step--; render(); } } }, "← Назад");
    var next = h("button", { type: "button", class: "btn primary", onclick: function () { if (step < 5) { step++; render(); } } }, "Далі →");
    var counter = h("span", { class: "w-hint" });
    body.appendChild(h("div", { class: "w-row", style: "margin-top:12px" }, prev, next, counter));

    function render() {
      st.set({ step: step, mode: mode });
      var data = (mode === "pc" ? PC : MCU)[step];
      bPc.setAttribute("aria-pressed", mode === "pc" ? "true" : "false");
      bMcu.setAttribute("aria-pressed", mode === "mcu" ? "true" : "false");
      bPc.classList.toggle("primary", mode === "pc");
      bMcu.classList.toggle("primary", mode === "mcu");
      stageBtns.forEach(function (b, i) {
        if (i === step) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
        b.classList.toggle("done", i < step);
      });
      title.textContent = data.title;
      text.textContent = data.text;
      cmd.textContent = "";
      data.cmd.forEach(function (c, i) {
        // рядки, що йдуть за командою без «$», — це вивід
        var isCmd = i === 0 || /^(gcc|arm-|nano|wc|less|objdump|nm|ls|file|\.\/|echo|st-flash|    )/.test(c);
        cmd.appendChild(document.createTextNode((isCmd && !/^    /.test(c) ? "$ " : "") + c + "\n"));
      });
      out.textContent = "";
      data.out.forEach(function (l, i) {
        out.appendChild(h("span", { class: "ln" + (data.hit.indexOf(i) >= 0 ? " hit" : "") }, l || " "));
      });
      outLbl.textContent = step === 5 ? "Що виконується" : step === 0 ? "Що всередині файлу" : "Результат кроку (фрагмент)";
      files.textContent = "Файли: " + data.files;
      prev.disabled = step === 0;
      next.disabled = step === 5;
      counter.textContent = "Крок " + (step + 1) + " з 6" + (step === 2 || step === 3 ? " · в уроці кроки 2–3 разом звуться «компілятор»" : "");
    }
    render();
  });
})();
