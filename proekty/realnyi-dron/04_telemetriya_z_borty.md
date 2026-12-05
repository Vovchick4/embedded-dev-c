# Етап 4. Телеметрія з борту: журнал і вартовий

> Проєкт «Реальний дрон + Raspberry Pi» · аудиторія 1 год · самостійно 3 год

## Що зробимо

- Розберемо програму `code/src/onboard_logger.c`: журнал польоту в CSV + «вартовий».
- Перевіримо логіку вартового модульними тестами без дрона (`tests/test_guard.c`, CTest).
- Прогонимо програму вдома з SITL на порту SERIAL2, паралельно з польотом програми уроку 5.
- Налаштуємо автозапуск на Pi через systemd.

## Як влаштована програма

```
 onboard_logger (Raspberry Pi, compid 191, тип ONBOARD_CONTROLLER)
 ┌──────────────────────────────────────────────────────────────────────────┐
 │ mav_open("serial:/dev/serial0:921600")   ← той самий mav_link.c, що в темі 4 │
 │ drone_wait_heartbeat + drone_request_default_streams                     │
 │ цикл:                                                                    │
 │   drone_poll(100 мс)          -> struct Drone (позиція, батарея, GPS, режим) │
 │   ARM? -> запам'ятати дім                                                │
 │   раз на секунду:                                                        │
 │     guard_check(cfg, input)   -> прапорці BATT_LOW | TOO_FAR | ...        │
 │     рядок у CSV + fflush                                                 │
 │     прапорці змінилися? -> printf + STATUSTEXT у наземну станцію         │
 └──────────────────────────────────────────────────────────────────────────┘
```

Програма **нічого не керує** — не перемикає режими, не надсилає команд польоту. Попередження
з'являються в Mission Planner (вкладка Messages) як `Pi guard: BATT_LOW` — їх бачить оператор, а рішення
ухвалює пілот. Бортові реакції (RTL, LAND) — справа failsafe-ів ArduPilot і Lua (урок 7, 9 теми 4).

### Вартовий — чиста функція

```c
GuardConfig cfg;               /* пороги: 150 м, 60 м, 30 %, 20 % */
guard_default_config(&cfg);
GuardInput in = {link_ok, armed, battery_pct, dist_home_m, rel_alt_m, gps_fix};
unsigned flags = guard_check(&cfg, &in);   /* GUARD_BATT_LOW | GUARD_TOO_FAR | ... */
```

| Прапорець | Умова |
|---|---|
| `LINK_LOST` | HEARTBEAT від контролера не було > 3 с (решту даних не оцінюємо — вони застаріли) |
| `BATT_CRIT` / `BATT_LOW` | заряд відомий (≥ 0) і < 20 % / < 30 % |
| `TOO_FAR` | мотори увімкнено і відстань від дому > 150 м |
| `TOO_HIGH` | мотори увімкнено і висота над домом > 60 м |
| `GPS_BAD` | `fix_type` < 3 |

Пороги змінюються ключами: `--max-dist 100 --max-alt 40 --low-batt 35 --crit-batt 25`.
`guard.c` не знає про MAVLink — тому `tests/test_guard.c` перевіряє його за мілісекунди.

### Журнал CSV

```
t_s,mode,armed,lat,lon,rel_alt_m,amsl_m,speed_m_s,battery_pct,battery_v,gps_fix,sats,dist_home_m,warnings
14.1,GUIDED,1,50.4503938,30.5236768,15.00,195.00,0.00,86,12.60,6,14,38.1,TOO_FAR
```

Ім'я файлу — за часом старту (`flight_20261205_143000.csv`). Після кожного рядка — `fflush`: на дроні
живлення вимикають просто від'єднанням батареї, і все, що лишилося в буфері, загубиться.

## Кроки

### 1. Збери і прожени тести (на ноутбуці)

```bash
cd tema-4-miltech/code && ./scripts/get_mavlink.sh && cd -
cd proekty/realnyi-dron/code
cmake -S . -B build && cmake --build build
ctest --test-dir build
```

**Що маєш побачити** (кінець):

```
100% tests passed, 0 tests failed out of 1
```

`./build/test_guard` надрукує кожну перевірку `[OK] ...` і `Усе зроблено!`.

### 2. Прожени з SITL

SITL і GCS запущені (урок 2 теми 4). Програма журналу — на порту **5763** (SERIAL2), програма польоту —
на 5762, як буде на дроні: Pi — на TELEM2, а наземна станція — на іншому каналі.

```bash
# Термінал 2: журнал
./build/onboard_logger tcp:127.0.0.1:5763 --seconds 40 --max-dist 30 --log test.csv
# Термінал 3: політ (тема 4, урок 5)
cd tema-4-miltech/code && ./scripts/run.sh lesson05_goto
```

**Що маєш побачити** в терміналі журналу. Цей вивід отримано на **імітаторі автопілота** курсу (через
проміжну програму, що дає два порти, як SITL), з `BATT_CAPACITY = 400`, щоб батарея сідала швидко;
у SITL рядки й числа будуть інші; порт 5773 — порт тієї проміжної програми, шлях до журналу скорочено:

```
Підключаюся до tcp:127.0.0.1:5773 ...
Контролер знайдено (sysid 1). Ми: sysid 1, compid 191.
Журнал: flight.csv. Пороги: відстань 30 м, висота 60 м, заряд 30/20 %.
[   1.0 с] STABILIZE DISARMED, висота 0.0 м, від дому -1.0 м, батарея 100%, GPS 6/14
  [автопілот] Arming motors
[  11.0 с] GUIDED DISARMED, висота 0.0 м, від дому -1.0 м, батарея 100%, GPS 6/14
ARM: дім 50.4501000, 30.5234000
[  14.1 с] вартовий: TOO_FAR
[  21.0 с] вартовий: OK
[  21.0 с] GUIDED ARMED, висота 15.0 м, від дому 19.1 м, батарея 49%, GPS 6/14
[  25.0 с] вартовий: BATT_LOW
  [автопілот] Land complete
  [автопілот] Disarming motors
[  27.0 с] вартовий: BATT_CRIT
[  31.0 с] LAND DISARMED, висота 0.0 м, від дому 0.0 м, батарея 19%, GPS 6/14
Записано рядків: 40 у flight.csv. Готово.
```

`від дому -1.0` — дому ще немає (до ARM). Попередження `TOO_FAR` з'явилось, коли дрон відлетів далі 30 м,
і зникло на зворотному шляху. У Mission Planner у цей час у Messages — `Pi guard: TOO_FAR`.

Повернути батарею: `./scripts/run.sh lesson07_params BATT_CAPACITY 5200` (або перезапусти SITL).

### 3. На Pi (стенд без пропелерів)

```bash
cd ~/embedded-dev-c/proekty/realnyi-dron/code
cmake -S . -B build && cmake --build build && ctest --test-dir build
mkdir -p ~/flight-logs && cd ~/flight-logs
~/embedded-dev-c/proekty/realnyi-dron/code/build/onboard_logger --seconds 60
```

Без адреси програма бере `serial:/dev/serial0:921600`. Перемкни режими на пульті (без ARM) — у
журналі має змінюватися колонка `mode`. Від'єднай SiK-модем на ноутбуці: журнал на Pi пишеться далі —
він не залежить від наземної станції.

### 4. Автозапуск (systemd)

```bash
sudo cp ~/embedded-dev-c/proekty/realnyi-dron/code/systemd/onboard-logger.service /etc/systemd/system/
sudo nano /etc/systemd/system/onboard-logger.service     # перевір User і шляхи
sudo systemctl daemon-reload
sudo systemctl enable --now onboard-logger
journalctl -u onboard-logger -f                           # що програма друкує
```

`Restart=on-failure`: якщо зв'язку з контролером ще немає (контролер завантажується), програма вийде
з кодом 1, і systemd перезапустить її через 3 с. Зупинка `sudo systemctl stop onboard-logger` надсилає
SIGTERM — програма акуратно закриває CSV.

## Типові проблеми

| Проблема | Причина | Що робити |
|---|---|---|
| `від дому -1.0` увесь час | дрон не армили / немає позиції | нормально на стенді; дім з'являється при ARM |
| `GPS_BAD` у приміщенні | немає супутників | нормально; на вулиці має зникнути |
| CSV порожній після вимкнення живлення | файл не закрито, буфер не скинуто | у програмі вже `fflush` після рядка; перевір, що пишеш у `~/flight-logs` |
| Служба не стартує | неправильні шляхи / користувач у `.service` | `journalctl -u onboard-logger` |

## Вправи

| № | Що зробити | Складність |
|---|---|---|
| 1 | Додай у `guard.c` прапорець `GUARD_FEW_SATS` (менше 8 супутників) і тест на нього | ★★ |
| 2 | Напиши `csv_summary.c`: прочитати CSV, надрукувати тривалість польоту, максимальну відстань і висоту, мінімальний заряд (використай функції вправ уроку 9 теми 4) | ★★ |
| 3 | Попередження надсилаються лише при зміні прапорців. Додай повтор `BATT_CRIT` раз на 10 с, поки стан не зміниться | ★★ |
| 4 | Запусти журнал у SITL під час `lesson09_sitl_test --battery` (порт 5763) і знайди в CSV момент переходу в RTL | ★ |

## Перевір себе

1. Чому вартовий лише попереджає, а не вмикає RTL сам?
<details><summary>Відповідь</summary>Програма на Linux може зависнути або помилитися; рішення в польоті ухвалює пілот, а автоматичні реакції на борту вже є (failsafe-и ArduPilot, Lua). Друга незалежна «автоматика», що смикає режими, може заважати пілоту.</details>

2. Навіщо `fflush` після кожного рядка?
<details><summary>Відповідь</summary>На дроні живлення зникає миттєво (від'єднали батарею, аварія). Без `fflush` останні секунди журналу лишаться в буфері і загубляться — а саме вони найцікавіші при розборі.</details>

## Коротко

- `onboard_logger`: `mav_link` (serial) → `struct Drone` → раз на секунду CSV + вартовий → STATUSTEXT оператору.
- Вартовий — чиста функція `guard_check`, перевірена CTest без дрона.
- Вдома — SITL на порту 5763 паралельно з польотом на 5762; на дроні — `serial:/dev/serial0:921600`.
- Автозапуск — systemd з `Restart=on-failure`; журнал — `fflush` після кожного рядка.
