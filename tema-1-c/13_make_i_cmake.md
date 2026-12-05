# Урок 13. Make і CMake

> Тема 1 · аудиторія 4 год · самостійно 5 год

## Що вивчимо

- як розкласти програму на кілька файлів і як вони збираються окремо;
- чому для проєкту не вистачає однієї команди `gcc`;
- `Makefile`: цілі, залежності, команди, змінні `CC` і `CFLAGS`, шаблонне правило `%.o`;
- CMake для C: `project(x C)`, `add_executable`, `add_library`, include-директорії;
- тести як окремий виконуваний файл: `add_test` і `ctest`;
- багатофайловий міні-проєкт "телеметрія дрона", який збирається і Make, і CMake.

## Навіщо це дрону / embedded-розробнику

Справжня прошивка — це сотні файлів: драйвери датчиків, фільтри, протоколи, логіка польоту.
Збирати їх руками неможливо: треба пам'ятати всі файли, ключі компілятора, порядок. Система
збірки робить це однією командою і перезбирає лише те, що змінилося. `make` — найстаріший і
досі всюдисущий інструмент: STM32CubeIDE генерує Makefile, ядро Linux збирається через `make`.
CMake — сучасний стандарт: ним збираються FreeRTOS, бібліотеки MAVLink, SDK для STM32 і
Raspberry Pi Pico, а VS Code і CLion відкривають CMake-проєкти напряму. Окремий виконуваний
файл з тестами дозволяє перевіряти логіку на ПК, ще до прошивки плати — це основа Test
Automation і CI/CD у темі 5.

## Теорія

### Кілька файлів: нагадування

З [уроку 9](09_struktury_i_moduli.md): модуль = заголовок `.h` (типи і прототипи, include guards)
\+ реалізація `.c`. Кожен `.c` компілюється **окремо** в об'єктний файл `.o`, потім лінкер з'єднує їх:

```
battery.c   --gcc -c-->  battery.o   \
telemetry.c --gcc -c-->  telemetry.o  >--лінкування-->  drone_app
main.c      --gcc -c-->  main.o      /
```

Вручну:

```bash
gcc -std=c11 -Wall -Wextra -Iinclude -c src/battery.c -o battery.o
gcc -std=c11 -Wall -Wextra -Iinclude -c src/telemetry.c -o telemetry.o
gcc -std=c11 -Wall -Wextra -Iinclude -c src/main.c -o main.o
gcc battery.o telemetry.o main.o -o drone_app -lm
```

(`-c` — тільки компілювати, без лінкування; `-Iinclude` — шукати заголовки в папці `include`.)

Змінив `battery.c` — треба перекомпілювати лише його і перелінкувати. А змінив `battery.h` — усі
`.c`, які його підключають. Відстежувати це вручну ніхто не хоче. Тут і з'являється система збірки.

### Структура проєкту уроку

```
lesson13/
├── Makefile                збірка через make
├── CMakeLists.txt          збірка через CMake
├── include/                заголовки (.h)
│   ├── battery.h
│   └── telemetry.h
├── src/                    реалізації (.c)
│   ├── battery.c           готовий код
│   ├── telemetry.c         TODO — твої вправи
│   └── main.c              програма drone_app
└── tests/
    └── test_main.c         тести — програма drone_tests
```

Це типова структура C-проєкту — запам'ятай її.

### Make і Makefile

`make` читає файл `Makefile` з **правилами**. Кожне правило каже: щоб отримати **ціль**,
потрібні **залежності**, і ось **команда**, як її зробити.

```make
ціль: залежності
	команда
```

**Рядок команди починається з символу табуляції (TAB), не з пробілів!** Інакше —
`Makefile:5: *** missing separator.  Stop.` VS Code для файлів `Makefile` ставить TAB сам.

`make` порівнює час зміни файлів: якщо ціль новіша за всі залежності — нічого не робить. Інакше
виконує команду. Так перезбирається лише змінене.

Найпростіший Makefile:

```make
drone_app: main.o battery.o
	gcc main.o battery.o -o drone_app

main.o: main.c battery.h
	gcc -std=c11 -Wall -Wextra -c main.c -o main.o

battery.o: battery.c battery.h
	gcc -std=c11 -Wall -Wextra -c battery.c -o battery.o
```

Команда `make` бере першу ціль (`drone_app`), бачить, що для неї потрібні `main.o` і `battery.o`,
спершу робить їх, потім лінкує.

### Змінні і шаблонні правила

Реальний Makefile уроку (скорочено):

```make
CC      = gcc
CFLAGS  = -std=c11 -Wall -Wextra -Iinclude -MMD -MP
LDFLAGS =
LDLIBS  = -lm
BUILD   = build-make

LIB_SRC = src/battery.c src/telemetry.c
LIB_OBJ = $(LIB_SRC:src/%.c=$(BUILD)/%.o)

all: $(BUILD)/drone_app $(BUILD)/drone_tests

$(BUILD)/drone_app: $(BUILD)/main.o $(LIB_OBJ)
	$(CC) $(LDFLAGS) $^ -o $@ $(LDLIBS)

$(BUILD)/%.o: src/%.c | $(BUILD)
	$(CC) $(CFLAGS) -c $< -o $@

$(BUILD):
	mkdir -p $(BUILD)

test: $(BUILD)/drone_tests
	./$(BUILD)/drone_tests

clean:
	rm -rf $(BUILD)

.PHONY: all test clean
-include $(wildcard $(BUILD)/*.d)
```

| Запис | Що означає |
|---|---|
| `CC = gcc` | змінна: який компілятор (традиційна назва `CC`) |
| `CFLAGS` | ключі компіляції (традиційна назва) |
| `LDFLAGS`, `LDLIBS` | ключі і бібліотеки для лінкування (`-lm`) |
| `$(CC)` | підставити значення змінної |
| `$(LIB_SRC:src/%.c=$(BUILD)/%.o)` | замінити в списку `src/X.c` на `build-make/X.o` |
| `%.o: src/%.c` | **шаблонне правило**: будь-який `X.o` робиться з `src/X.c` |
| `$<` | перша залежність (сам `.c`) |
| `$^` | усі залежності |
| `$@` | ціль (ім'я файлу, що створюємо) |
| `\| $(BUILD)` | "спершу має існувати папка", але її час зміни не враховувати |
| `.PHONY: all test clean` | це не файли, а імена дій |
| `-MMD -MP` і `-include ...d` | компілятор записує в `.d`, від яких `.h` залежить кожен `.c`; змінив `.h` — перезберуться потрібні `.c` |

Змінні можна перевизначити з командного рядка:

```bash
make                 # зібрати все (ціль all)
make test            # зібрати і запустити тести
make clean           # прибрати
make CC=clang        # зібрати іншим компілятором
make -j              # паралельно на всіх ядрах
```

### Що таке CMake

Makefile пишеться під конкретний компілятор і систему. **CMake** — генератор систем збірки: ти
описуєш **що** зібрати в `CMakeLists.txt`, а CMake генерує Makefile (або файли для Ninja, Visual
Studio) під конкретну машину. Один `CMakeLists.txt` працює в Linux, macOS і Windows.

```
CMakeLists.txt --cmake -S . -B build--> build/Makefile --cmake --build build--> програми
  (опис)            (налаштування)        (згенеровано)       (збірка)
```

### CMakeLists.txt по рядках

```cmake
cmake_minimum_required(VERSION 3.16)
project(DroneTelemetry LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

add_library(drone_lib STATIC
    src/battery.c
    src/telemetry.c
)
target_include_directories(drone_lib PUBLIC include)
target_compile_options(drone_lib PRIVATE -Wall -Wextra)
target_link_libraries(drone_lib PUBLIC m)

add_executable(drone_app src/main.c)
target_link_libraries(drone_app PRIVATE drone_lib)

add_executable(drone_tests tests/test_main.c)
target_link_libraries(drone_tests PRIVATE drone_lib)

enable_testing()
add_test(NAME drone_tests COMMAND drone_tests)
```

| Команда | Що означає |
|---|---|
| `cmake_minimum_required` | мінімальна версія CMake |
| `project(... LANGUAGES C)` | назва проєкту і мова — **C** (без цього CMake шукатиме ще й компілятор C++) |
| `set(CMAKE_C_STANDARD 11)` | стандарт C11 (замість ключа `-std=c11`); `EXTENSIONS OFF` — без розширень GNU |
| `add_library(ім'я STATIC файли...)` | **бібліотека**: скомпільований код без `main`, для повторного використання |
| `target_include_directories(... PUBLIC include)` | де шукати заголовки; `PUBLIC` — це успадкують і ті, хто підключає бібліотеку |
| `target_compile_options(... PRIVATE -Wall -Wextra)` | ключі компілятора для цієї цілі |
| `target_link_libraries(drone_lib PUBLIC m)` | підключити математичну бібліотеку (`-lm`) |
| `add_executable(ім'я файли...)` | **виконуваний файл** (програма з `main`) |
| `target_link_libraries(програма PRIVATE бібліотека)` | підключити бібліотеку до програми |
| `enable_testing()` + `add_test(...)` | зареєструвати тест для `ctest` |

**Ціль** (target) — те, що CMake збирає: бібліотека або програма. Усі `target_...` команди
налаштовують конкретну ціль.

**Чому бібліотека?** І `drone_app`, і `drone_tests` потребують код батареї і телеметрії.
Замість компілювати його двічі, ми збираємо бібліотеку `drone_lib` (файл `libdrone_lib.a`) один
раз і підключаємо до обох програм. У кожній програмі — свій `main`.

### Збірка через CMake

```bash
cd tema-1-c/code/lesson13
cmake -S . -B build        # налаштування: -S — де CMakeLists.txt, -B — куди складати збірку
cmake --build build        # збірка
./build/drone_app          # запуск програми
./build/drone_tests        # запуск тестів
ctest --test-dir build     # запуск тестів через CTest
```

Усі згенеровані файли лежать у папці `build/` — вихідний код залишається чистим. Папку `build/`
додають у `.gitignore` ([урок 12](12_git.md)), її можна будь-коли видалити (`rm -rf build`) і
зібрати заново.

`cmake -S . -B build` потрібно виконати один раз (CMake сам помічає зміни в `CMakeLists.txt`).
Після правок у `.c` достатньо `cmake --build build` — перезбереться лише змінене.

| Команда | Навіщо |
|---|---|
| `cmake -S . -B build -DCMAKE_BUILD_TYPE=Debug` | збірка з `-g` для gdb |
| `cmake -S . -B build -DCMAKE_BUILD_TYPE=Release` | оптимізована збірка |
| `CC=clang cmake -S . -B build-clang` | налаштувати збірку з іншим компілятором |
| `cmake --build build -j` | збирати паралельно на всіх ядрах |
| `cmake --build build --verbose` | показати справжні команди компілятора |
| `ctest --test-dir build --output-on-failure` | тести; при падінні показати їхній вивід |

### Make чи CMake?

| | Make | CMake |
|---|---|---|
| Що це | виконує правила з Makefile | генерує Makefile (або інше) з опису |
| Переносимість | Makefile часто прив'язаний до системи | одна конфігурація для Linux/macOS/Windows |
| Залежності від `.h` | вручну (`-MMD`) | автоматично |
| Тести | своя ціль `test` | вбудований CTest |
| Де зустрінеш | STM32CubeIDE, ядро Linux, старі проєкти | FreeRTOS, MAVLink, Pico SDK, більшість нових проєктів |

Знати треба обидва: читати Makefile доведеться часто, а нові проєкти зручніше починати з CMake.

### Тести як окремий виконуваний файл

Тест — це програма, яка викликає твої функції з відомими вхідними даними і перевіряє
результат. Ти вже користувався таким підходом у всіх `exercises.c` (функція `check`).
Тут тести винесені в окремий файл `tests/test_main.c` і окрему ціль `drone_tests`.

Код повернення тестів важливий: `0` — усе пройшло, інше — є помилки. `make`, `ctest` і системи
автоматичної перевірки на GitHub (CI, тема 5) дивляться саме на нього. У реальних C-проєктах
використовують бібліотеки тестування (Unity, CMocka — тема 5), але принцип той самий.

### Збірка для мікроконтролера

Для STM32 усе виглядає так само, тільки замість `gcc` — крос-компілятор `arm-none-eabi-gcc`, а
результат — файл прошивки `.elf`. Типовий підхід у професійних командах: логіка (фільтри,
парсери протоколів, розрахунки батареї) — у бібліотеці без залежності від заліза, і вона
тестується на ПК. У темі 3 ми використовуватимемо PlatformIO — він робить схожу роботу для
мікроконтролерів.

## Запусти приклад

### Через Make

```bash
cd tema-1-c/code/lesson13
make
./build-make/drone_app
```

**Що маєш побачити** (збірка):

```
mkdir -p build-make
gcc -std=c11 -Wall -Wextra -Iinclude -MMD -MP -c src/main.c -o build-make/main.o
gcc -std=c11 -Wall -Wextra -Iinclude -MMD -MP -c src/battery.c -o build-make/battery.o
gcc -std=c11 -Wall -Wextra -Iinclude -MMD -MP -c src/telemetry.c -o build-make/telemetry.o
gcc  build-make/main.o build-make/battery.o build-make/telemetry.o -o build-make/drone_app -lm
gcc -std=c11 -Wall -Wextra -Iinclude -MMD -MP -c tests/test_main.c -o build-make/test_main.o
gcc  build-make/test_main.o build-make/battery.o build-make/telemetry.o -o build-make/drone_tests -lm
```

Програма (до виконання вправ — телеметрія ще не реалізована):

```
Монітор батареї 4S
  16.8 В -> 100% [OK]
  15.4 В -> 50% [OK]
  14.6 В -> 21% [LOW]
  14.0 В -> 0% [CRITICAL]
  13.2 В -> 0% [CRITICAL]
Кадр телеметрії: ""
Контрольна сума: 255
```

Тепер зміни лише один файл і перезбери — `make` перекомпілює тільки його:

```bash
touch src/battery.c
make
```

```
gcc -std=c11 -Wall -Wextra -Iinclude -MMD -MP -c src/battery.c -o build-make/battery.o
gcc  build-make/main.o build-make/battery.o build-make/telemetry.o -o build-make/drone_app -lm
gcc  build-make/test_main.o build-make/battery.o build-make/telemetry.o -o build-make/drone_tests -lm
```

Тести: `make test` — тести батареї (готовий код) показують `[OK]`, тести телеметрії — `[FAIL]`,
а `make` наприкінці повідомить про помилку, бо програма тестів повернула 1:

```
./build-make/drone_tests
[OK]   battery_percent(16.8 В, 4S) == 100
...
[OK]   battery_status(19) == CRITICAL
[FAIL] checksum("") == 0
[FAIL] checksum("A") == 65
...
make: *** [Makefile:46: test] Error 1
```

### Через CMake

```bash
cmake -S . -B build
cmake --build build
```

**Що маєш побачити** (налаштування — тут для Linux з gcc; на macOS буде AppleClang):

```
-- The C compiler identification is GNU 13.3.0
-- Detecting C compiler ABI info
-- Detecting C compiler ABI info - done
-- Check for working C compiler: /usr/bin/cc - skipped
-- Detecting C compile features
-- Detecting C compile features - done
-- Configuring done (0.1s)
-- Generating done (0.0s)
-- Build files have been written to: .../lesson13/build
```

Збірка:

```
[ 14%] Building C object CMakeFiles/drone_lib.dir/src/battery.c.o
[ 28%] Building C object CMakeFiles/drone_lib.dir/src/telemetry.c.o
[ 42%] Linking C static library libdrone_lib.a
[ 42%] Built target drone_lib
[ 57%] Building C object CMakeFiles/drone_app.dir/src/main.c.o
[ 71%] Linking C executable drone_app
[ 71%] Built target drone_app
[ 85%] Building C object CMakeFiles/drone_tests.dir/tests/test_main.c.o
[100%] Linking C executable drone_tests
[100%] Built target drone_tests
```

Після виконання вправ 1–4 останні рядки `./build/drone_app` стануть такими:

```
Кадр телеметрії: "ALT=120.5;BAT=50;GPS=1"
Контрольна сума: 107
```

А `ctest --test-dir build`:

```
    Start 1: drone_tests
1/1 Test #1: drone_tests ......................   Passed    0.00 sec

100% tests passed, 0 tests failed out of 1
```

(до виконання вправ там буде `***Failed` і `0% tests passed, 1 tests failed out of 1`).

## Типові помилки

| Помилка | Що буде | Як виправити |
|---|---|---|
| Пробіли замість TAB у Makefile | `*** missing separator.  Stop.` | рядок команди — з TAB |
| `fatal error: battery.h: No such file or directory` | компілятор не знає, де заголовки | `-Iinclude` у `CFLAGS` / `target_include_directories(... include)` |
| `undefined reference to 'battery_percent'` | `.c` не додано до збірки або бібліотека не підключена | додай файл у `LIB_SRC` / `add_library`, перевір `target_link_libraries` |
| `undefined reference to 'sqrt'` | не підключено `libm` | `LDLIBS = -lm` / `target_link_libraries(... m)` |
| `multiple definition of ...` | тіло функції в `.h`, підключеному в кількох `.c` | тіла — в `.c`, у `.h` — прототипи |
| Немає include guards | `redefinition of 'TelemetryFrame'` | `#ifndef X_H / #define X_H / #endif` |
| `project(x)` без `LANGUAGES C` | CMake шукає ще й компілятор C++ | `project(x LANGUAGES C)` |
| `cmake --build build` без налаштування | `Error: could not load cache` | спершу `cmake -S . -B build` |
| `cmake .` у папці з кодом | сміття (CMakeCache, Makefile) серед коду | завжди окрема папка: `-B build` |
| Змінив `.h`, а Makefile без `-MMD` | `.c` не перезібрався, дивні баги | `-MMD -MP` + `-include *.d`, або `make clean && make` |

## Вправи

Робоча папка: `code/lesson13/`. Вправи 1–4 — у файлі `src/telemetry.c`, перевіряє їх
`drone_tests`. Після кожної правки: `make test` або `cmake --build build && ./build/drone_tests`.

| № | Що зробити | Складність |
|---|---|---|
| 1 | `checksum` — XOR усіх байтів рядка (як контрольна сума NMEA у GPS) | ★ |
| 2 | `format_frame` — кадр у рядок `"ALT=120.5;BAT=87;GPS=1"` через `snprintf` з перевіркою розміру буфера | ★★ |
| 3 | `is_frame_valid` — перевірка меж висоти і заряду | ★ |
| 4 | `parse_frame` — розбір рядка назад у кадр через `strncmp`, `strtod`, `strtol` з перевіркою формату | ★★★ |
| 5 | Санітайзери: у `Makefile` — `make SANITIZE=1` додає `-g -fsanitize=address,undefined` (`ifeq ($(SANITIZE),1) ... endif`); у `CMakeLists.txt` — `option(ENABLE_SANITIZERS ...)` з `add_compile_options` + `add_link_options`. Перевір: `make clean && make SANITIZE=1 test` і `cmake -S . -B build-asan -DENABLE_SANITIZERS=ON && cmake --build build-asan && ./build-asan/drone_tests` | ★★ |
| 6 | Додай модуль `include/geo.h` + `src/geo.c` з функцією `double distance2d(double x1, double y1, double x2, double y2)`, підключи його і в `Makefile`, і в `CMakeLists.txt`, виклич з `main.c` | ★★ |

Мета: `make test` і `ctest --test-dir build` — зелені; збірка з `CC=clang` теж без попереджень.

## Перевір себе

1. Що станеться, якщо запустити `make` двічі поспіль, нічого не змінюючи?
   <details><summary>Відповідь</summary>Другий раз нічого не перезбереться (<code>make: Nothing to be done for 'all'.</code>): усі цілі новіші за свої залежності.</details>
2. Що означають `$@`, `$<` і `$^` у Makefile?
   <details><summary>Відповідь</summary><code>$@</code> — ціль, <code>$&lt;</code> — перша залежність, <code>$^</code> — усі залежності.</details>
3. Чим `add_library` відрізняється від `add_executable`?
   <details><summary>Відповідь</summary><code>add_executable</code> створює програму з функцією <code>main</code>. <code>add_library</code> — бібліотеку (код без <code>main</code>), яку підключають до програм через <code>target_link_libraries</code>.</details>
4. Що роблять `cmake -S . -B build` і `cmake --build build`?
   <details><summary>Відповідь</summary>Перша — налаштування: читає <code>CMakeLists.txt</code> і генерує файли збірки в папці <code>build</code>. Друга — запускає саму збірку.</details>
5. Навіщо тести виносити в окремий виконуваний файл?
   <details><summary>Відповідь</summary>Щоб перевіряти логіку незалежно від основної програми, запускати тести автоматично (<code>make test</code>, <code>ctest</code>, CI) і не змішувати тестовий код з робочим. Код повернення 0/1 каже, чи пройшли тести.</details>

## Коротко

- Кожен `.c` компілюється окремо (`-c`) в `.o`, лінкер з'єднує `.o` у програму; `-Iinclude` — де заголовки.
- Makefile: `ціль: залежності` + команда з TAB; змінні `CC`, `CFLAGS`, `LDLIBS`; шаблон `%.o: src/%.c`; `make`, `make test`, `make clean`.
- CMake: `project(x LANGUAGES C)`, `CMAKE_C_STANDARD 11`, `add_library`, `add_executable`, `target_include_directories`, `target_link_libraries`.
- Збірка CMake: `cmake -S . -B build`, потім `cmake --build build`; усе — у `build/`.
- Тести — окрема ціль з кодом повернення 0/1: `add_test` + `ctest`.
