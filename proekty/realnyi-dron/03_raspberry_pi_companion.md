# Етап 3. Raspberry Pi як бортовий комп'ютер

> Проєкт «Реальний дрон + Raspberry Pi» · аудиторія 2 год · самостійно 2 год

## Що зробимо

- Встановимо Raspberry Pi OS і інструменти збирання C.
- Підключимо Pi 5 до TELEM2 польотного контролера по UART і живлення від окремого BEC.
- Налаштуємо UART на Pi і порт SERIAL2 в ArduPilot.
- Зберемо на Pi програми теми 4 і перевіримо зв'язок `lesson04_telemetry` через serial.

> Пропелерів немає. Дрон на столі. Мотори не вмикаємо.

## Кроки

### 1. Система на Pi

1. Raspberry Pi Imager → **Raspberry Pi OS Lite (64-bit)** на microSD. У налаштуваннях образу задай
   ім'я користувача, пароль, Wi-Fi і увімкни SSH — працюватимеш з ноутбука по SSH.
2. Перше завантаження з монітором або по SSH: `ssh користувач@ім'я-pi.local`.
3. Інструменти:

```bash
sudo apt update && sudo apt full-upgrade -y
sudo apt install -y build-essential cmake git
gcc --version && cmake --version
```

### 2. Живлення і дроти

```
   LiPo 4S ──► BEC 5 В 5 А ──► Raspberry Pi 5 (USB-C або піни 5V/GND за документацією BEC)

   Pixhawk 6C TELEM2                         Raspberry Pi 5
   ┌──────────────┐                          ┌──────────────────────┐
   │ +5V   ── НЕ ПІДКЛЮЧАТИ                   │                      │
   │ TX  ─────────┼─────────────────────────►│ GPIO15 RXD (пін 10)  │
   │ RX  ◄────────┼──────────────────────────┤ GPIO14 TXD (пін 8)   │
   │ GND ─────────┼──────────────────────────┤ GND (пін 6)          │
   └──────────────┘    3.3 В логіка           └──────────────────────┘
```

- **Окремий BEC 5 В 5 А**, не 5 В з контролера і не пін +5V роз'єму TELEM (вправа 6 уроку 8).
- TX ↔ RX перехресно, спільна земля. Нумерацію пінів роз'єму TELEM2 звір з документацією плати.
- Pi — на віброгасниках або хоча б на двосторонньому скотчі з поролоном, подалі від GPS і компаса
  (Pi 5 з Wi-Fi — джерело радіозавад).
- Поки налаштовуєш, живити Pi можна і від звичайного блока живлення USB-C — тоді з'єднай лише TX, RX, GND.

### 3. UART на Pi

```bash
sudo raspi-config
#   Interface Options -> Serial Port
#     login shell over serial?   -> No
#     serial port hardware?      -> Yes
sudo reboot
```

Після перезавантаження:

```bash
ls -l /dev/serial0              # має вказувати на ttyAMA0
groups                          # має бути dialout
```

Якщо `/dev/ttyAMA0` немає — додай у `/boot/firmware/config.txt` рядок `dtparam=uart0=on`, перезавантаж.
Якщо немає групи dialout — `sudo usermod -a -G dialout $USER` і перезайди.

### 4. SERIAL2 в ArduPilot

Mission Planner (по USB або SiK) → Config → Full Parameter List:

| Параметр | Значення |
|---|---|
| `SERIAL2_PROTOCOL` | 2 (MAVLink2) |
| `SERIAL2_BAUD` | 921 (921600) |
| `BRD_SER2_RTSCTS` | 0 (без керування потоком) |

**Write Params**, потім перезавантаж контролер (вимкни/увімкни живлення або Actions → Preflight Reboot).

### 5. Код курсу на Pi

```bash
cd ~
git clone <адреса репозиторію курсу> embedded-dev-c
cd embedded-dev-c/tema-4-miltech/code
./scripts/get_mavlink.sh
./scripts/run.sh lesson04_telemetry serial:/dev/serial0:921600 10
```

Та сама програма, що в уроці 4 з SITL, — без змін у коді. `mav_open()` побачить `serial:` і відкриє
UART через termios (8N1, сирий режим, 921600).

**Очікуваний результат:** `Автопілот знайдено (sysid 1)`, три `COMMAND_ACK ... ACCEPTED`, режим і
DISARMED; у приміщенні позиції може не бути. Повний приклад виводу — в [уроці 8](../../tema-4-miltech/08_elektronika_drona_i_raspberry_pi.md)
(його отримано через псевдотермінал з імітатором, **не на справжньому Pi** — тут ти перевіряєш уперше).

### 6. Якщо «Автопілот не знайдено»

Іди по ланцюжку від простого до складного:

| Перевірка | Як |
|---|---|
| Дроти | TX↔RX перехресно? GND з'єднано? Мультиметром — продзвонити |
| Порт існує | `ls -l /dev/serial0 /dev/ttyAMA0` |
| Порт не зайнятий консоллю | `cat /proc/cmdline` — не має бути `console=serial0` |
| Байти взагалі йдуть | `sudo apt install minicom`; `minicom -b 921600 -D /dev/serial0` — має бігти «сміття» (це двійковий MAVLink). Вихід: Ctrl+A, X |
| Швидкість | `SERIAL2_BAUD = 921` і `:921600` в адресі |
| Протокол | `SERIAL2_PROTOCOL = 2`, контролер перезавантажено після зміни |
| Керування потоком | `BRD_SER2_RTSCTS = 0` |

Сміття в minicom є, а програма не бачить HEARTBEAT — майже завжди не та швидкість.
Сміття немає — дроти, живлення контролера або параметри SERIAL2.

## Вправи

| № | Що зробити | Складність |
|---|---|---|
| 1 | Підключи Pi до TELEM2, отримай телеметрію `lesson04_telemetry` через serial; запиши, з якої спроби вийшло і що було не так | ★★ |
| 2 | Запусти на Pi `lesson07_params --url serial:/dev/serial0:921600` і порівняй значення з Mission Planner | ★ |
| 3 | Встанови `SERIAL2_BAUD = 115` і запусти програму з `:921600`. Що бачиш? Поверни 921 | ★ |

## Перевір себе

1. Що змінюється в коді програми уроку 4 при переїзді з SITL на Pi?
<details><summary>Відповідь</summary>Нічого. Змінюється лише адреса в командному рядку: `serial:/dev/serial0:921600`.</details>

2. Чому на Pi вимикаємо login shell на serial?
<details><summary>Відповідь</summary>Інакше Linux пише в UART запрошення до входу і читає з нього команди — це ламає двійковий MAVLink-потік в обидва боки.</details>

## Коротко

- Pi OS Lite 64-bit, `build-essential cmake git`, SSH з ноутбука.
- TELEM2 ↔ Pi: TX↔RX, GND, 3.3 В; Pi — від окремого BEC 5 В 5 А.
- raspi-config: login shell — No, UART — Yes; `/dev/serial0` → `ttyAMA0`; група dialout.
- ArduPilot: `SERIAL2_PROTOCOL = 2`, `SERIAL2_BAUD = 921`, `BRD_SER2_RTSCTS = 0`, перезавантаження.
- Перевірка: `lesson04_telemetry serial:/dev/serial0:921600`.
