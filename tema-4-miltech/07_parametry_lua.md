# Урок 7. Параметри автопілота та Lua-скрипти на борту

> Тема 4 · аудиторія 3 год · самостійно 5 год

## Що вивчимо

- Що таке параметри ArduPilot і які з них важливі для безпеки (і в яких вони одиницях!).
- Протокол параметрів MAVLink: PARAM_REQUEST_READ → PARAM_VALUE, PARAM_SET → PARAM_VALUE.
- Пастку `param_id[16]`: ім'я довжиною 16 символів приходить **без** `'\0'`.
- Параметри симулятора `SIM_*`: вітер, батарея, вимкнення GPS.
- Lua-скрипти, які працюють **на борту** автопілота: «вартовий» дистанції і батареї.

## Навіщо це дрону / embedded-розробнику

Той самий ArduPilot літає на 250-грамовому квадрику і на рамі X500 курсу — різниця
лише в параметрах. Неправильний параметр (швидкість у см/с, а ти думав у м/с) — і дрон поводиться
не так, як ти чекав. А Lua-скрипти дозволяють додати свою логіку прямо в автопілот, без перезбирання
прошивки: вона працює навіть тоді, коли зв'язку з землею і з Raspberry Pi немає.

## Теорія

### Параметри ArduPilot

**Параметр** — іменоване число, збережене в пам'яті автопілота (flash). Ім'я — до 16 символів.
Їх понад тисячу; групи мають спільний префікс:

| Параметр | Одиниці | Що означає |
|---|---|---|
| `WPNAV_SPEED` | **см/с** | швидкість польоту між точками (GUIDED, AUTO) |
| `WPNAV_SPEED_UP` / `_DN` | см/с | швидкість набору / зниження |
| `RTL_ALT` | **см** | мінімальна висота повернення додому |
| `LAND_SPEED` | см/с | швидкість посадки на останніх метрах |
| `FENCE_ENABLE`, `FENCE_TYPE`, `FENCE_RADIUS`, `FENCE_ALT_MAX`, `FENCE_ACTION` | —, біти, м, м, — | геозона (урок 6) |
| `BATT_CAPACITY` | мА·год | ємність батареї — від неї рахується `battery_remaining` |
| `BATT_LOW_VOLT`, `BATT_CRT_VOLT` | В | пороги «низький» і «критичний» заряд |
| `BATT_FS_LOW_ACT`, `BATT_FS_CRT_ACT` | — | дія при низькому / критичному заряді (2 — RTL, 1 — LAND) |
| `FS_GCS_ENABLE` | — | failsafe втрати зв'язку з GCS (урок 9) |
| `FS_THR_ENABLE` | — | failsafe втрати сигналу пульта |
| `SCR_ENABLE` | — | 1 — увімкнути Lua-скрипти |
| `SERIAL2_PROTOCOL`, `SERIAL2_BAUD` | —, тисячі бод | порт TELEM2 для Raspberry Pi (урок 8) |

**Увага до одиниць!** `WPNAV_SPEED = 5` — це 5 см/с, дрон ледь повзе. `RTL_ALT = 15` — 15 см.

### Параметри симулятора SIM_*

Тільки в SITL — ними «влаштовуємо неприємності» безпечно:

| Параметр | Приклад | Що робить |
|---|---|---|
| `SIM_WIND_SPD` | 8 | вітер, м/с |
| `SIM_WIND_DIR` | 270 | звідки дме вітер, градуси |
| `SIM_BATT_VOLTAGE` | 10.0 | напруга симульованої батареї, В (урок 9: «розряджаємо» батарею) |
| `SIM_BATT_CAP_AH` | 1.0 | ємність симульованої батареї, А·год |
| `SIM_GPS1_ENABLE` / `SIM_GPS_DISABLE` | 0 / 1 | «вимкнути» GPS (назва залежить від версії) |

### Протокол параметрів

```
  читання:   GCS -> PARAM_REQUEST_READ(param_id = "RTL_ALT", param_index = -1)
             AP  -> PARAM_VALUE(param_id, param_value = 1500.0, param_type, param_count, param_index)

  запис:     GCS -> PARAM_SET(param_id = "RTL_ALT", param_value = 2000.0, param_type)
             AP  -> PARAM_VALUE(... 2000.0 ...)          <- це і є підтвердження
```

`param_index = -1` означає «шукай за іменем». Значення в MAVLink завжди передається як `float`,
навіть для цілих параметрів (`FENCE_ENABLE`), а тип підказує поле `param_type`
(`MAV_PARAM_TYPE_INT8`, `..._INT32`, `..._REAL32`). Окремого ACK у PARAM_SET немає: автопілот
надсилає PARAM_VALUE з новим значенням — порівнюємо його з тим, що записували. Якщо параметра
не існує, ArduPilot просто мовчить — тому тайм-аут і повтор обов'язкові.

PARAM_VALUE розсилається **всім**: якщо паралельно Mission Planner читає параметри, тобі прийдуть
і чужі. Тому перевіряємо ім'я.

### Пастка `param_id[16]`

Поле `param_id` — рівно 16 байтів. Якщо ім'я коротше, решта заповнена нулями. Якщо рівно 16 символів
(такі в ArduPilot є, наприклад `RC_OVERRIDE_TIME`), `'\0'` **немає взагалі**:

```
 param_id: 'B''A''T''T''_''L''O''W''_''T''I''M''E''R''_''X' │ далі в пам'яті — інше поле
            0                                           15  │ (жодного '\0' у масиві)
```

`printf("%s", pv.param_id)` або `strcmp(pv.param_id, "...")` тоді читатимуть пам'ять за межами
масиву — невизначена поведінка (тема 1, урок 10). Правильно — копія в буфер на 17:

```c
char name[17];
memcpy(name, pv.param_id, 16);
name[16] = '\0';
```

І навпаки, для запиту: ім'я не довше 16, решта — нулі (`memset` + `memcpy`). Обидві функції —
вправа 2, готова реалізація — у `common/drone.c` (`drone_param_get`, `drone_param_set`).

```c
float speed = 0.0f;
if (drone_param_get(&d, "WPNAV_SPEED", &speed, 1000)) {
    printf("Швидкість: %.1f м/с\n", speed / 100.0f);       /* см/с -> м/с */
}
drone_param_set(&d, "WPNAV_SPEED", 800.0f, 1000);          /* 8 м/с */
```

`drone_param_set` спершу читає параметр (так дізнаємося тип і що він узагалі існує), потім пише й
чекає PARAM_VALUE з новим значенням. Змінені параметри зберігаються одразу; деякі (`SCR_ENABLE`,
`SERIALx_PROTOCOL`) діють лише після перезавантаження автопілота (у SITL — перезапусти `run_sitl.sh`).

### Захист від «товстих пальців»

`lesson07_params` відмовляється записати значення поза «розумними межами» (`RTL_ALT` < 200 см,
`WPNAV_SPEED` < 50 см/с тощо), поки не додаси `--force`. Така перевірка в інструментах — звичайна
практика: помилка одиниць на справжньому дроні коштує дорожче, ніж зайве підтвердження.

### Lua-скрипти: логіка на борту

ArduPilot має вбудований інтерпретатор мови **Lua** — маленької скриптової мови. Скрипт працює
**всередині автопілота**: на справжньому дроні — на STM32 (потрібна плата з 2 МБ flash, наприклад
Pixhawk 6C або H743; на платах F405 з 1 МБ скриптів зазвичай немає), у SITL — у тому ж процесі.

Як увімкнути в SITL:
1. `SCR_ENABLE = 1` (`./scripts/run.sh lesson07_params SCR_ENABLE 1` або Mission Planner).
2. Перезапусти SITL.
3. Поклади `.lua` у папку `scripts/` **поруч із місцем, звідки запущено SITL**.
   Для `run_sitl.sh` це `~/sitl-copter/scripts/`:
   ```bash
   mkdir -p ~/sitl-copter/scripts
   cp tema-4-miltech/code/lua/hello.lua ~/sitl-copter/scripts/
   ```
4. Перезапусти SITL — у Mission Planner (вкладка Messages) з'явиться `hello.lua: started`.

### Lua за 5 хвилин (для тих, хто знає C)

| C | Lua |
|---|---|
| `int x = 5;` | `local x = 5` |
| `if (a != b) { ... }` | `if a ~= b then ... end` |
| `&&`, `\|\|`, `!` | `and`, `or`, `not` |
| `NULL` | `nil` |
| `/* коментар */` | `-- коментар` |
| `snprintf(buf, n, "%d", x)` | `string.format("%d", x)` |

### Структура скрипту: update() і return update, ms

```lua
local PERIOD_MS = 1000

function update()
  -- тут перевірки
  return update, PERIOD_MS      -- «виклич мене знову через 1000 мс»
end

return update, PERIOD_MS        -- перший запуск через 1000 мс
```

Скрипт не має `while(true)` і `sleep`: автопілот сам викликає `update()` за розкладом —
як таймерне переривання в темі 3. Якщо скрипт «зависне» або впаде з помилкою, автопілот його
зупинить, а політ продовжиться.

### Корисні функції API

| Функція | Що повертає |
|---|---|
| `ahrs:get_location()` | поточна позиція (`Location`) або `nil`, якщо EKF не готовий |
| `ahrs:home_is_set()`, `ahrs:get_home()` | чи є дім; точка дому |
| `loc:get_distance(other)` | відстань між двома `Location`, м |
| `arming:is_armed()` | мотори увімкнено? |
| `vehicle:get_mode()` | номер поточного режиму |
| `vehicle:set_mode(6)` | перемкнути режим, повертає `true`/`false` |
| `battery:remaining_capacity(0)` | заряд батареї №0, % |
| `gcs:send_text(4, "text")` | повідомлення в GCS (4 — WARNING, 6 — INFO); те саме STATUSTEXT з уроку 4 |

### Вартовий: далеко від дому → RTL

`code/lua/home_guard.lua` (скорочено):

```lua
local MAX_DIST_M = 100
local MODE_RTL = 6
local MODE_LAND = 9
local triggered = false

function update()
  if not arming:is_armed() then
    triggered = false                       -- на землі: скидаємо для наступного польоту
    return update, 1000
  end
  local loc = ahrs:get_location()
  if not loc or not ahrs:home_is_set() then
    return update, 1000                     -- немає позиції — нічого не вирішуємо
  end
  local dist = loc:get_distance(ahrs:get_home())
  local mode = vehicle:get_mode()
  if mode == MODE_RTL or mode == MODE_LAND then
    return update, 1000                     -- уже повертаємося або сідаємо
  end
  if dist > MAX_DIST_M and not triggered then
    gcs:send_text(4, string.format("Guard: %.0fm > %dm, RTL", dist, MAX_DIST_M))
    triggered = vehicle:set_mode(MODE_RTL)
  end
  return update, 1000
end

return update, 1000
```

Прапорець `triggered` потрібен, щоб пілот міг **перехопити керування**: якщо він свідомо
перемкнув режим (наприклад, LOITER з пульта), скрипт не смикатиме RTL щосекунди. У `code/lua/` є ще
`hello.lua` (звіт кожні 5 с) і `battery_guard.lua` (заряд < 30 % → RTL, < 15 % → LAND).

## Запусти приклад

Параметри з C:

```bash
cd tema-4-miltech/code
./scripts/run.sh lesson07_params                     # прочитати таблицю
./scripts/run.sh lesson07_params WPNAV_SPEED 800     # змінити і прочитати
./scripts/run.sh lesson07_params RTL_ALT 15          # відмова: це 15 см
```

**Що маєш побачити** (вивід з імітатора: він знає лише частину параметрів, решта — `-`;
у SITL будуть значення всіх рядків, наприклад `FENCE_TYPE 7`, `FENCE_RADIUS 150`):

```
Автопілот знайдено (sysid 1)
WPNAV_SPEED: було 1000
WPNAV_SPEED = 800 -> збережено

Параметр          Значення     Що означає
----------------  -----------  ----------------------------------------
WPNAV_SPEED       800          швидкість між точками, см/с
RTL_ALT           1500         висота повернення додому, см
LAND_SPEED        50           швидкість посадки, см/с
DISARM_DELAY      10           вимкнути мотори на землі через, с
FENCE_ENABLE      0            геозона: 0 вимк, 1 увімк
FENCE_TYPE        -            типи (біти): 1 висота, 2 коло, 4 полігон
FENCE_RADIUS      -            радіус кола, м
FENCE_ALT_MAX     -            максимальна висота, м
BATT_CAPACITY     5200         ємність батареї, мА*год
BATT_LOW_VOLT     10.500       поріг «низький заряд», В
BATT_FS_LOW_ACT   0            дія: 0 нічого, 1 LAND, 2 RTL
FS_GCS_ENABLE     -            failsafe втрати GCS
SCR_ENABLE        -            Lua-скрипти: 1 увімк
SIM_BATT_VOLTAGE  12.600       SITL: напруга батареї, В
SIM_WIND_SPD      -            SITL: швидкість вітру, м/с
Готово.
```

```
Автопілот знайдено (sysid 1)
RTL_ALT = 15 поза розумними межами 200..8000 (висота повернення додому, см).
Перевір одиниці! Якщо впевнений — додай --force.
```

Lua-вартовий (лише SITL): `SCR_ENABLE = 1`, скопіюй `home_guard.lua` у `~/sitl-copter/scripts/`,
перезапусти SITL. Злети з GCS і «Fly To Here» на 150 м від дому. У Messages:

```
home_guard.lua: max 100m
Guard: 101m > 100m, RTL
```

Дрон розвернеться і полетить додому — **без жодної команди з землі**.

## Типові помилки

| Помилка | Що буде | Як виправити |
|---|---|---|
| Плутанина одиниць (`RTL_ALT = 15`, `WPNAV_SPEED = 5`) | 15 см, 5 см/с | Дивись одиниці в описі параметра; RTL_ALT, WPNAV_* — у сантиметрах |
| `printf("%s")` / `strcmp` прямо з `param_id` | Сміття або збій на імені з 16 символів | Копія в `char[17]` з `'\0'` |
| Ім'я довше 16 у PARAM_SET | Обрізане ім'я — інший або неіснуючий параметр | Перевіряй довжину до надсилання |
| Немає тайм-ауту на PARAM_VALUE | Програма «висить» на неіснуючому параметрі | Тайм-аут і 1–2 повтори |
| Прийняли чужий PARAM_VALUE (для Mission Planner) | Прочитали значення іншого параметра | Порівнюй ім'я у відповіді |
| `SCR_ENABLE = 1` без перезапуску | Скрипти не запускаються | Перезапусти SITL / автопілот |
| Папка `scripts/` не там | Тиша, скрипт не стартує | `scripts/` у робочій папці SITL (`~/sitl-copter/scripts/`) |
| `ahrs:get_location()` без перевірки на `nil` | `attempt to index a nil value`, скрипт зупинено | `if not loc then return update, 1000 end` |
| Кирилиця або довгий текст у `gcs:send_text` | «Кракозябри» або обрізаний текст | Латиниця, до 50 символів |
| `while true do ... end` у скрипті | Автопілот зупинить скрипт | Тільки `return update, ms` |

## Вправи

Код: `code/exercises/lesson07_exercises.c`. Lua — у `code/lua/` (перевіряй у SITL).

| № | Що зробити | Складність |
|---|---|---|
| 1 | `cm_to_m` / `m_to_cm` — одиниці параметрів | ★ |
| 2 | `param_id_to_string` (16 символів без `'\0'`) і `param_name_to_id` (доповнення нулями, довжина > 16) | ★★ |
| 3 | `parse_param_line` — рядок файлу `.param` (кома, пробіл, таб, коментарі, `strtod`) | ★★ |
| 4 | `in_safe_range` — захист від «товстих пальців» | ★★ |
| 5 | `fence_types` — розкласти бітову маску `FENCE_TYPE` у рядок через `snprintf` | ★★★ |
| 6 | SITL: `SIM_WIND_SPD = 10`, запусти `lesson06_route` — як змінився політ і час? | ★ |
| 7 | Lua: зміни `home_guard.lua`, щоб він ще й не пускав вище 40 м (`loc:alt()` — у см над морем; висоту дому бери з `ahrs:get_home():alt()`) → LAND | ★★★ |

## Перевір себе

1. Чому `WPNAV_SPEED = 10` — погана ідея, якщо ти хочеш 10 м/с?
<details><summary>Відповідь</summary>Параметр у см/с: 10 — це 0.1 м/с. Для 10 м/с треба 1000.</details>

2. Як дізнатися, що PARAM_SET спрацював, якщо ACK немає?
<details><summary>Відповідь</summary>Автопілот відповідає PARAM_VALUE з тим самим іменем і новим значенням. Порівнюємо ім'я і значення; якщо відповіді немає за тайм-аут — повторюємо або повідомляємо про помилку.</details>

3. Чому не можна робити `strcmp(pv.param_id, "RTL_ALT")` напряму?
<details><summary>Відповідь</summary>Якщо ім'я займає всі 16 байтів, у масиві немає `'\0'`, і `strcmp` читатиме пам'ять за його межами. Спершу копія в `char[17]` з явним кінцем рядка.</details>

4. Чим Lua-вартовий кращий за таку саму перевірку в програмі на C на ноутбуці чи Pi?
<details><summary>Відповідь</summary>Він працює на борту в самому автопілоті і спрацює навіть без зв'язку з GCS і без працюючого Raspberry Pi.</details>

## Коротко

- Параметри — налаштування автопілота; стеж за одиницями (см, см/с, м, мА·год).
- PARAM_REQUEST_READ / PARAM_SET → PARAM_VALUE; значення завжди `float`, тип — у `param_type`; тайм-аут обов'язковий.
- `param_id[16]` може бути без `'\0'` — копіюй у `char[17]`.
- `SIM_*` — параметри симулятора: вітер, батарея, вимкнення GPS.
- Lua: `SCR_ENABLE = 1`, папка `scripts/` біля SITL, `update()` + `return update, ms`; прапорець, щоб пілот міг перехопити керування.
