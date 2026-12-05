# Урок 3. MAVLink на C: пакет, MAVLink C library, TCP-клієнт

> Тема 4 · аудиторія 3 год · самостійно 5 год

## Що вивчимо

- Як виглядає пакет MAVLink 2 по байтах: старт 0xFD, довжина, номер, хто надіслав, що за повідомлення, дані, CRC.
- Як рахується контрольна сума CRC-16/MCRF4XX («X.25») і навіщо CRC_EXTRA.
- Як підключити **MAVLink C library** (c_library_v2) до свого проєкту.
- Функції бібліотеки: `mavlink_msg_heartbeat_pack`, `mavlink_msg_to_send_buffer`, `mavlink_parse_char`, `mavlink_msg_*_decode`.
- TCP-клієнт на POSIX-сокетах, неблокуючий цикл з `poll()` і власний HEARTBEAT раз на секунду.
- Спільний модуль курсу `common/mav_link.c`: один код для TCP (SITL) і serial (справжній дрон).

## Навіщо це дрону / embedded-розробнику

MAVLink — «спільна мова» дронів: нею говорять ArduPilot, PX4, Mission Planner, QGroundControl,
камери, підвіси, бортові комп'ютери. MAVLink C library — це той самий код, що всередині
багатьох автопілотів і пультів на мікроконтролерах: лише заголовні файли, без `malloc`,
без потоків. Якщо ти розумієш пакет на рівні байтів і вмієш користуватися бібліотекою —
ти можеш підключити до дрона будь-що: свою наземну станцію, журнал на Raspberry Pi, пульт на STM32.

## Теорія

### Пакет MAVLink 2 по байтах

```
 ┌──────┬─────┬─────────┬────────┬─────┬───────┬────────┬─────────┬──────────┬───────┬───────────┐
 │ 0xFD │ len │ incompat│ compat │ seq │ sysid │ compid │ msgid   │ payload  │ CRC   │ підпис    │
 │ 1 Б  │ 1 Б │  1 Б    │  1 Б   │ 1 Б │ 1 Б   │ 1 Б    │ 3 Б     │ 0–255 Б  │ 2 Б   │ 13 Б (опц)│
 └──────┴─────┴─────────┴────────┴─────┴───────┴────────┴─────────┴──────────┴───────┴───────────┘
  старт  довжина  прапорці        номер  хто надіслав      що за      дані       контр.  лише якщо
         даних                    пакета                   повідомл.             сума    incompat & 1
```

| Поле | Що означає |
|---|---|
| `0xFD` | початок пакета MAVLink 2 (у старого MAVLink 1 — `0xFE` і коротший заголовок) |
| `len` | довжина payload у байтах |
| `incompat_flags` | біт 0 = пакет підписаний (наприкінці ще 13 байтів підпису). Невідомий біт — пакет відкидають |
| `compat_flags` | прапорці, які можна ігнорувати |
| `seq` | номер пакета 0..255 по колу — за пропусками видно втрати в радіоканалі |
| `sysid`, `compid` | хто надіслав: номер апарата і номер пристрою в ньому |
| `msgid` | номер повідомлення, 3 байти little-endian (0 = HEARTBEAT, 33 = GLOBAL_POSITION_INT) |
| `payload` | дані; поля впорядковані за розміром (спершу 8-, 4-, 2-байтові, потім 1-байтові), little-endian |
| `CRC` | контрольна сума, 2 байти, молодший перший |

Справжній пакет — наш HEARTBEAT, який надрукує програма цього уроку:

```
FD 09 00 00 00 F5 BE 00 00 00 | 00 00 00 00 06 08 00 04 03 | 1B 89
 │  │  │  │  │  │  │  └─msgid─┘   custom_mode  │  │  │  │  │   CRC 0x891B
 │  │  │  │  │  │  compid 190 (0xBE)          │  │  │  │  mavlink_version 3
 │  │  │  │  │  sysid 245 (0xF5)              │  │  │  system_status 4 (ACTIVE)
 │  │  │  │  seq 0                            │  │  base_mode 0
 │  │  incompat, compat                       │  autopilot 8 (INVALID: «я не автопілот»)
 │  len 9                                     type 6 (GCS)
 старт
```

Службових байтів — 12 (10 заголовок + 2 CRC). HEARTBEAT: 9 байтів даних → пакет 21 байт.

**Обрізання нулів.** MAVLink 2 не передає нулі в кінці payload: якщо останні поля дорівнюють 0,
`len` зменшується. Приймач сам «доповнює» нулями. COMMAND_ACK має 10 байтів полів, а з
нулями в кінці по дроту йдуть лише 2. Це економить радіоканал (вправа 4).

### Контрольна сума: CRC-16/MCRF4XX і CRC_EXTRA

CRC рахується від байта `len` до кінця payload (стартовий байт не входить), а потім до неї
додається ще один байт — **CRC_EXTRA**. Це «відбиток» опису повідомлення (назви й типи полів):
у HEARTBEAT він 50, у GLOBAL_POSITION_INT — 104. Сам CRC_EXTRA по дроту не передається.
Навіщо: якщо в автопілота й GCS різні версії опису повідомлення, CRC не зійдеться, і пакет
буде відкинуто, а не розібрано неправильно.

Алгоритм (у MAVLink його називають X.25; повна назва — CRC-16/MCRF4XX), початкове значення 0xFFFF:

```c
void crc_accumulate(uint8_t b, uint16_t *crc)
{
    uint8_t tmp = b ^ (uint8_t)(*crc & 0xFF);
    tmp ^= (uint8_t)(tmp << 4);
    *crc = (*crc >> 8) ^ ((uint16_t)tmp << 8) ^ ((uint16_t)tmp << 3) ^ (tmp >> 4);
}
```

Перевірка: CRC рядка `"123456789"` = 0x6F91. Той самий прийом, що CRC8 у темі 3, лише 16 бітів.

**Підпис (signing)** — 13 байтів наприкінці пакета з `incompat_flags = 0x01`; захищає від чужих команд
у радіоканалі. Ключ налаштовують в автопілоті й GCS; у SITL і на наших уроках підпис вимкнено.

### Найважливіші повідомлення

| Повідомлення (msgid) | Хто надсилає | Що всередині |
|---|---|---|
| **HEARTBEAT** (0) | усі, раз на секунду | тип апарата, тип автопілота, `base_mode` (біт 7 = ARMED), `custom_mode` (номер режиму: 4 = GUIDED) |
| **SYS_STATUS** (1) | автопілот | напруга батареї (мВ), струм (сА), заряд (%) |
| **GLOBAL_POSITION_INT** (33) | автопілот | `lat`, `lon` — градуси × 10⁷; `alt` — мм над морем; `relative_alt` — мм над домом |
| **COMMAND_LONG** (76) | GCS → автопілот | номер команди + 7 параметрів: 400 = ARM/DISARM, 22 = TAKEOFF, 511 = частота повідомлень |
| **COMMAND_ACK** (77) | автопілот → GCS | відповідь на команду: ACCEPTED / DENIED / FAILED / UNSUPPORTED |
| **STATUSTEXT** (253) | автопілот | текст для оператора: `PreArm: ...`, `Arming motors` |

### sysid і compid: хто є хто

| Учасник | sysid | compid |
|---|---|---|
| Автопілот ArduPilot | 1 | 1 (`MAV_COMP_ID_AUTOPILOT1`) |
| Mission Planner / QGC | 255 | 190 |
| **Наша програма-GCS** | **245** | 190 (`MAV_COMP_ID_MISSIONPLANNER`) |
| Бортовий комп'ютер (Raspberry Pi, урок 8) | 1 (як у дрона) | 191 (`MAV_COMP_ID_ONBOARD_COMPUTER`) |

Беремо 245, а не 255, щоб автопілот і ти в журналах відрізняли нашу програму від Mission Planner.
ArduPilot — MAVLink-маршрутизатор: усе, що він надсилає, бачать і GCS (порт 5760), і програма (5762),
а команди від кожного він виконує. Тому в Mission Planner видно, як дрон злітає за командою з C.

**Власний HEARTBEAT.** Наша програма — теж учасник мережі, тож раз на секунду надсилає свій HEARTBEAT
(тип `MAV_TYPE_GCS`). Без нього ArduPilot не знає, що GCS на зв'язку (від цього залежить failsafe
втрати GCS, урок 9), а деякі автопілоти не шлють дані «мовчазним» клієнтам.

### MAVLink C library: підключення

Бібліотека згенерована з XML-описів повідомлень і складається лише з `.h`-файлів. Збирати нічого
не треба — достатньо вказати компілятору папку.

```bash
cd tema-4-miltech/code
./scripts/get_mavlink.sh        # = git clone --depth 1 https://github.com/mavlink/c_library_v2 third_party/c_library_v2
```

У своєму git-репозиторії зручно підключити її як **підмодуль** — тоді версія бібліотеки зафіксована:

```bash
git submodule add https://github.com/mavlink/c_library_v2 third_party/c_library_v2
git submodule update --init         # після клонування чужого репозиторію
```

У коді — один include. Папка `ardupilotmega/` — **діалект** ArduPilot: усі стандартні повідомлення
(`common`) плюс специфічні для ArduPilot. Для PX4 вистачило б `common/mavlink.h`.

```c
#include "ardupilotmega/mavlink.h"
```

Компілятору — шлях до бібліотеки через `-isystem` (у CMake — `SYSTEM`):

```bash
gcc -std=c11 -Wall -Wextra -isystem third_party/c_library_v2 src/lesson03_connect.c -o lesson03_connect
```

`-isystem` замість `-I` каже: «це чужі системні заголовки, не показуй мені їхні попередження».
З `-I` gcc видасть десятки попереджень `-Waddress-of-packed-member` з файлів бібліотеки — вони не
від твого коду. У `code/CMakeLists.txt` це вже зроблено (`target_include_directories(... SYSTEM ...)`),
а якщо бібліотеки немає, CMake зупиниться з підказкою запустити `get_mavlink.sh`.

### Чотири функції бібліотеки

```c
mavlink_message_t msg;                       /* «конверт»: заголовок + payload */
uint8_t buf[MAVLINK_MAX_PACKET_LEN];         /* найбільший можливий пакет (~280 байтів) */

/* 1. Запакувати: ми (245, 190) — GCS, без автопілота, без режимів, стан «активний» */
mavlink_msg_heartbeat_pack(245, MAV_COMP_ID_MISSIONPLANNER, &msg,
                           MAV_TYPE_GCS, MAV_AUTOPILOT_INVALID, 0, 0, MAV_STATE_ACTIVE);

/* 2. Перетворити на байти (заголовок, payload без нулів у кінці, CRC) */
uint16_t len = mavlink_msg_to_send_buffer(buf, &msg);
send(fd, buf, len, 0);

/* 3. Розібрати потік байтів: функція повертає 1, коли пакет зібрано і CRC збіглася */
mavlink_status_t status;
for (ssize_t i = 0; i < n; i++) {
    if (mavlink_parse_char(MAVLINK_COMM_0, rx[i], &msg, &status)) {
        /* 4. Дістати поля конкретного повідомлення */
        if (msg.msgid == MAVLINK_MSG_ID_HEARTBEAT) {
            mavlink_heartbeat_t hb;
            mavlink_msg_heartbeat_decode(&msg, &hb);
            bool armed = (hb.base_mode & MAV_MODE_FLAG_SAFETY_ARMED) != 0;
        }
    }
}
```

Головне про `mavlink_parse_char`: TCP і UART — це **потік байтів**, а не пакетів. Один `recv()` може
повернути пів пакета, або три з половиною. Тому байти годуємо по одному: бібліотека сама пам'ятає,
на якому байті пакета вона зупинилась (стан зберігається окремо для кожного каналу `MAVLINK_COMM_0`,
`MAVLINK_COMM_1`, ...). Зіпсовані пакети (CRC не збіглася) вона мовчки відкидає й рахує в
`status.packet_rx_drop_count`.

Для кожного повідомлення є пара функцій: `mavlink_msg_<назва>_pack(...)` і
`mavlink_msg_<назва>_decode(&msg, &struct)`; структури звуться `mavlink_<назва>_t`, номери —
`MAVLINK_MSG_ID_<НАЗВА>`. Опис полів — у самому заголовку, наприклад
`third_party/c_library_v2/common/mavlink_msg_global_position_int.h` (відкрий і подивись!).

### TCP-клієнт на POSIX і неблокуючий цикл

SITL — TCP-сервер на порту 5762, наша програма — клієнт (сокети детально — тема 5, урок 7):

```c
int fd = socket(AF_INET, SOCK_STREAM, 0);
struct sockaddr_in addr = {0};
addr.sin_family = AF_INET;
addr.sin_port = htons(5762);                     /* порт у мережевому порядку байтів */
inet_pton(AF_INET, "127.0.0.1", &addr.sin_addr);
if (connect(fd, (struct sockaddr *)&addr, sizeof(addr)) != 0) {
    printf("Автопілот не знайдено. Чи запущено SITL?\n");
}
```

Програма має робити дві речі одночасно: **слухати** автопілот і **раз на секунду говорити** (HEARTBEAT).
Якщо просто викликати `recv()`, він заблокує програму, поки не прийдуть дані, — і HEARTBEAT запізниться.
Тому чекаємо через `poll()` з тайм-аутом:

```c
for (;;) {
    if (now_ms() - last_hb >= 1000) {            /* пора сказати «я тут» */
        last_hb = now_ms();
        send_heartbeat(fd);
    }
    struct pollfd p = {fd, POLLIN, 0};
    if (poll(&p, 1, 200) <= 0) {                 /* чекаємо дані не довше 200 мс */
        continue;
    }
    ssize_t n = recv(fd, rx, sizeof(rx), 0);     /* дані точно є — recv не заблокує */
    /* ... mavlink_parse_char для кожного байта ... */
}
```

Це той самий «суперцикл» з тайм-аутами, що в прошивках теми 3 (замість `HAL_GetTick()` — `clock_gettime`).

### Спільний модуль `common/mav_link.c`

`src/lesson03_connect.c` написано «вручну», щоб було видно кожен крок. Для наступних уроків ті самі
кроки зібрано в модуль, який вміє і TCP, і serial-порт:

| Функція | Що робить |
|---|---|
| `mav_open(&link, "tcp:127.0.0.1:5762")` | TCP-клієнт до SITL |
| `mav_open(&link, "serial:/dev/serial0:921600")` | UART Raspberry Pi → TELEM2 контролера (termios, 8N1, сирий режим) |
| `mav_send(&link, &msg)` | надіслати повідомлення |
| `mav_recv(&link, &msg, 100)` | отримати одне повідомлення, чекаючи ≤ 100 мс (1 / 0 тайм-аут / -1 обрив); попутно шле HEARTBEAT раз на секунду |
| `mav_set_identity(&link, 1, 191, MAV_TYPE_ONBOARD_CONTROLLER)` | ми — бортовий комп'ютер, а не GCS |

У цьому сила модуля: програми уроків 4–9 **не знають**, сокет у них чи UART. На Raspberry Pi
(урок 8) змінюється лише рядок адреси в командному рядку.

## Запусти приклад

1. Термінал 1: `./scripts/run_sitl.sh`, підключи GCS до 5760.
2. Термінал 2:

```bash
cd tema-4-miltech/code
./scripts/get_mavlink.sh                 # один раз
./scripts/run.sh lesson03_connect --hex
```

**Що маєш побачити** (вивід з імітатора автопілота курсу; у SITL рядки можуть відрізнятися —
див. пояснення нижче):

```
=== Запускаю lesson03_connect --hex ===
Підключаюся до tcp:127.0.0.1:5762 ...
Наш HEARTBEAT (21 Б): FD 09 00 00 00 F5 BE 00 00 00 00 00 00 00 06 08 00 04 03 1B 89
Отримано HEARTBEAT (17 Б): FE 09 00 01 01 00 00 00 00 00 02 03 01 03 03 6E 84
    старт 0xFE (MAVLink 1), len 9, seq 0, sysid 1, compid 1, msgid 0, CRC 0x846E
Автопілот знайдено!
  sysid 1, compid 1
  тип апарата 2 (квадрокоптер), автопілот 3 (ArduPilot)
  custom_mode 0 (0 = STABILIZE), DISARMED
  протокол: MAVLink 1
Слухаю 5 с ...
Отримано HEARTBEAT (17 Б): FE 09 01 01 01 00 00 00 00 00 02 03 01 03 03 84 FA
    старт 0xFE (MAVLink 1), len 9, seq 1, sysid 1, compid 1, msgid 0, CRC 0xFA84
Отримано HEARTBEAT (17 Б): FE 09 02 01 01 00 00 00 00 00 02 03 01 03 03 BA 79
    старт 0xFE (MAVLink 1), len 9, seq 2, sysid 1, compid 1, msgid 0, CRC 0x79BA

msgid  назва                     кількість за 5 с
    0  HEARTBEAT                 25
Помилок розбору (зіпсованих пакетів): 0
Готово.
```

Що тут видно: наш пакет — MAVLink 2 (`FD`), розібраний вище по байтах. Імітатор курсу відповідає
пакетами **MAVLink 1** (`FE`, заголовок 6 байтів, msgid 1 байт) і, бо запущений з `--speedup 5`, шле
HEARTBEAT 5 разів на секунду; справжній SITL відповідає MAVLink 2, раз на секунду — бібліотека розуміє
обидві версії сама. Крім HEARTBEAT нічого не приходить: позицію й батарею автопілот шле, лише коли
попросиш (урок 4); у SITL у списку можуть бути й інші повідомлення (залежить від параметрів `SRx_*`).

**Без SITL** програма чесно завершується з кодом 1:

```
Підключаюся до tcp:127.0.0.1:5762 ...
Не вдалося підключитися: Connection refused
Автопілот не знайдено. Чи запущено SITL і чи правильний порт (5762)?
```

## Типові помилки

| Помилка | Що буде | Як виправити |
|---|---|---|
| Програма на тому ж порту 5760, що й Mission Planner | Хтось один без даних | GCS — 5760, програма — `tcp:127.0.0.1:5762` |
| SITL запущено, але GCS не підключена | `Connection refused` на 5762: SITL ще не відкрив SERIAL1 | Спершу підключи GCS до 5760 |
| `fatal error: ardupilotmega/mavlink.h: No such file` | Не знайдено бібліотеку | `./scripts/get_mavlink.sh` або правильний `-isystem` |
| `-I` замість `-isystem` | Десятки попереджень з файлів бібліотеки | `-isystem` / `SYSTEM` у CMake |
| Вважати, що один `recv()` = один пакет | Пакети «губляться» або ламаються | Годувати кожен байт у `mavlink_parse_char` |
| Блокуючий `recv()` без `poll()` | HEARTBEAT не йде, програма «висить», коли автопілот мовчить | `poll()` з тайм-аутом |
| `printf("%s", statustext.text)` | Текст довжиною рівно 50 — без `'\0'`, друк «сміття» | Копіювати в `char[51]` і ставити `'\0'` (урок 4) |

## Вправи

Файл: `code/exercises/lesson03_exercises.c` — пакет MAVLink 2 **без бібліотеки**: еталонні байти
в `main()` — справжні пакети, зібрані MAVLink C library.

```bash
cd tema-4-miltech/code/exercises
gcc -std=c11 -Wall -Wextra lesson03_exercises.c -o ex03 -lm && ./ex03
```

| № | Що зробити | Складність |
|---|---|---|
| 1 | `crc_x25_accumulate` / `crc_x25` — CRC-16/MCRF4XX вручну; перевір на «123456789», нашому HEARTBEAT і пакеті MAVLink 1 від імітатора | ★ |
| 2 | `read_u32_le` і `decode_heartbeat` — little-endian і розбір payload HEARTBEAT | ★ |
| 3 | `is_armed` і `copter_mode_name` — біт 7 `base_mode` і номер режиму | ★ |
| 4 | `pack_frame_v2` — запакувати кадр байт у байт як бібліотека (з обрізанням нулів і CRC_EXTRA) | ★★ |
| 5 | `parse_frame_v2` — розібрати й перевірити кадр: старт, довжина, прапорці, CRC | ★★★ |
| 6 | SITL: запусти `lesson03_connect`, зупини SITL (`Ctrl+C`) посеред роботи — що надрукує програма? | ★ |
| 7 | SITL: запусти програму на порт 5760, коли GCS уже підключена. Опиши, що сталося і чому | ★ |

## Перевір себе

1. Навіщо CRC_EXTRA, якщо він навіть не передається?
<details><summary>Відповідь</summary>Він входить у CRC і залежить від опису полів повідомлення. Якщо в автопілота й GCS різні версії опису, CRC не зійдеться — пакет відкинуть, замість того щоб розібрати поля неправильно.</details>

2. Чому байти з `recv()` годуємо в `mavlink_parse_char` по одному?
<details><summary>Відповідь</summary>TCP і UART — потік байтів: один `recv()` може повернути частину пакета або кілька пакетів. Бібліотека пам'ятає стан розбору між викликами і повертає 1, коли пакет повністю зібрано і CRC збіглася.</details>

3. Навіщо `poll()` у циклі?
<details><summary>Відповідь</summary>Щоб чекати дані з тайм-аутом і не блокуватися: раз на секунду ми мусимо надіслати HEARTBEAT, навіть якщо автопілот мовчить.</details>

4. COMMAND_ACK має 10 байтів полів, а пакет з ним — лише 14 байтів. Чому?
<details><summary>Відповідь</summary>MAVLink 2 обрізає нулі в кінці payload: якщо додаткові поля нульові, передаються лише перші 2 байти (номер команди). 12 службових + 2 = 14.</details>

5. Що зміниться в програмах, коли вони переїдуть на Raspberry Pi на дроні?
<details><summary>Відповідь</summary>Лише адреса: `serial:/dev/serial0:921600` замість `tcp:127.0.0.1:5762`. Модуль `mav_link.c` сам відкриє UART через termios; решта коду та сама.</details>

## Коротко

- Пакет MAVLink 2: `FD len incompat compat seq sysid compid msgid[3] payload CRC[2]`, нулі в кінці payload обрізаються.
- CRC-16/MCRF4XX від `len` до кінця payload + CRC_EXTRA повідомлення.
- MAVLink C library — лише `.h`: `get_mavlink.sh` (або git submodule), `#include "ardupilotmega/mavlink.h"`, `-isystem`.
- `*_pack` → `mavlink_msg_to_send_buffer` → `send`; `recv` → `mavlink_parse_char` по байту → `*_decode`.
- TCP-клієнт + `poll()` + HEARTBEAT раз на секунду; `common/mav_link.c` — те саме для TCP і serial.
