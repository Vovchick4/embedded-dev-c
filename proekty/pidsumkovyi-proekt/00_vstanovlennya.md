# Урок 0. Встановлення (Windows / macOS / Linux)

## Якщо ти вже пройшов тему 4

У тебе вже є все: gcc, CMake, SITL, наземна станція і MAVLink C library. Просто скопіюй папку
проєкту (крок 2 для своєї системи), виконай `./scripts/get_mavlink.sh` і переходь до **перевірки** внизу.

## Що потрібно

| Що | Навіщо | Потрібно для уроків |
|---|---|---|
| Компілятор C (gcc або clang) + CMake | збирати код | 1–5 |
| ArduPilot SITL | симулятор дрона | 4–5 |
| MAVLink C library (`c_library_v2`, лише заголовки) | «мова» автопілота на C | 4–5 |
| Mission Planner або QGroundControl | бачити дрон і маршрут на карті | 3–5 |

Жодних інших бібліотек не треба: MAVLink C library — це набір `.h`-файлів, її не треба ні
збирати, ні встановлювати в систему. Скрипт `get_mavlink.sh` просто кладе її в `third_party/`.

---

## Windows

На Windows увесь код і симулятор працюють у **WSL Ubuntu** (Linux усередині Windows), а
Mission Planner — звичайна програма Windows.

**Крок 1.** WSL і ArduPilot — як у [темі 4, урок 2](../../tema-4-miltech/02_ardupilot_sitl_gcs.md).
Коротко, **PowerShell (адмін):** `wsl --install -d Ubuntu`, перезавантажити; далі в **Ubuntu**:

```bash
sudo apt update && sudo apt install -y build-essential cmake git
```

і збірка ArduPilot SITL за уроком 2 теми 4.

**Крок 2.** Клонувати репозиторій курсу **всередину** Ubuntu. **Ubuntu:**

```bash
cd ~
git clone https://github.com/Vovchick4/embedded-dev-cpp.git ~/embedded-dev-c
cd ~/embedded-dev-c/proekty/pidsumkovyi-proekt/code
chmod +x scripts/*.sh
./scripts/get_mavlink.sh
```

> Не клонуй репозиторій у `/mnt/c/...`: там збірка в рази повільніша, а скрипти можуть не
> запускатися через інші символи кінця рядка Windows.

**Крок 3.** Mission Planner: <https://ardupilot.org/planner/docs/mission-planner-installation.html>.
Підключення: вгорі праворуч `TCP` -> `Connect` -> `127.0.0.1` -> `5760`.

**Де лежать файли WSL для Windows-програм.** Файл маршруту з уроку 3 Mission Planner
відкриває за адресою:

```
\\wsl$\Ubuntu\home\ТВОЄ_ІМ'Я_В_UBUNTU\embedded-dev-c\proekty\pidsumkovyi-proekt\code\route.waypoints
```

(Можна вставити цей шлях прямо у вікно вибору файлу.)

## macOS

Усе працює нативно, без WSL. Mission Planner на Mac нестабільний — використовуємо
**QGroundControl**.

**Крок 1.** Інструменти й ArduPilot — як у [темі 4, урок 2](../../tema-4-miltech/02_ardupilot_sitl_gcs.md) (розділ для macOS).
Коротко, **Термінал:**

```bash
xcode-select --install          # компілятор (gcc на Mac — це clang, команди ті самі)
brew install cmake git
```

і ArduPilot: `git clone --recurse-submodules ...`, `Tools/environment_install/install-prereqs-mac.sh -y`,
`./waf configure --board sitl && ./waf copter`.

**Крок 2.** Проєкт:

```bash
git clone https://github.com/Vovchick4/embedded-dev-cpp.git ~/embedded-dev-c
cd ~/embedded-dev-c/proekty/pidsumkovyi-proekt/code
chmod +x scripts/*.sh
./scripts/get_mavlink.sh
```

**Крок 3.** QGroundControl (`.dmg`): <https://docs.qgroundcontrol.com/master/en/qgc-user-guide/getting_started/download_and_install.html>.
Підключення: Application Settings -> Comm Links -> Add -> Type `TCP`, `127.0.0.1`, порт `5760`.

**Особливості macOS:**

- Якщо ArduPilot лежить не в `~/ardupilot`, запускай симулятор так:
  `ARDUPILOT_DIR=~/Documents/GitHub/ardupilot ./scripts/run_sitl.sh`
- Перший запуск симулятора — macOS спитає про вхідні мережеві з'єднання -> **Allow**.

## Linux (Ubuntu 22.04 / 24.04)

Те саме, що в Windows, тільки без WSL — одразу в терміналі:

```bash
sudo apt install -y build-essential cmake git
# ArduPilot SITL — за темою 4, урок 2
git clone https://github.com/Vovchick4/embedded-dev-cpp.git ~/embedded-dev-c
cd ~/embedded-dev-c/proekty/pidsumkovyi-proekt/code && chmod +x scripts/*.sh
./scripts/get_mavlink.sh
```

Наземна станція — **QGroundControl** (AppImage): <https://docs.qgroundcontrol.com/master/en/qgc-user-guide/getting_started/download_and_install.html>.
Перед першим запуском: `chmod +x QGroundControl*.AppImage`.

---

## Перевірка (усі системи)

З папки `proekty/pidsumkovyi-proekt/code`:

```bash
./scripts/run.sh tests
```

**Що маєш побачити:** збірка, а потім 24 рядки `[OK]` і `Усе працює!`.

Якщо MAVLink C library ще не завантажено, при першій збірці буде рядок

```
MAVLink C library не знайдено: збираю тільки plan і tests (уроки 1–3). Для уроків 4–5: ./scripts/get_mavlink.sh
```

Це нормально: уроки 1–3 можна робити вже зараз.

Перевірка симулятора (для уроків 4–5):

```bash
./scripts/run_sitl.sh
```

**Що маєш побачити:** серед рядків — `SERIAL0 on TCP port 5760`. Підключи наземну станцію —
дрон з'явиться на карті (за замовчуванням `run_sitl.sh` ставить дім у Києві, `50.4501, 30.5234`;
змінити — `HOME_LOC=...`). Зупинити симулятор: `Ctrl+C`.

> `run_sitl.sh` запускає SITL з робочої папки `~/sitl-copter`: там симулятор зберігає параметри
> (`eeprom.bin`), логи і шукає Lua-скрипти (`~/sitl-copter/scripts/`). Знадобиться в уроці 5.
