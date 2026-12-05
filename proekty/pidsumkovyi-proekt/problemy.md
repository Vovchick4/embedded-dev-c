# Якщо щось не працює

## Збірка

| Що бачиш | Що робити |
|---|---|
| `Permission denied` при `./scripts/run.sh` | `chmod +x scripts/*.sh` |
| `bash\r: No such file or directory` | Файли зіпсовані Windows-кінцями рядків. У WSL: `sudo apt install dos2unix && dos2unix scripts/*.sh`. Надалі копіюй проєкт у `~`, а не працюй у `/mnt/c` |
| `cmake: command not found` / `gcc: command not found` | Ubuntu / WSL: `sudo apt install cmake build-essential`. macOS: `xcode-select --install && brew install cmake` |
| `MAVLink C library не знайдено: збираю тільки plan і tests` | Для уроків 1–3 — нормально. Для 4–5: `./scripts/get_mavlink.sh` |
| `make: *** No rule to make target 'fly'` | Те саме: немає `third_party/c_library_v2`, тому `fly` не збирається. `./scripts/get_mavlink.sh` |
| `get_mavlink.sh`: `git: command not found` / помилка мережі | Встанови git; перевір інтернет. Можна завантажити ZIP з github.com/mavlink/c_library_v2 і розпакувати в `third_party/c_library_v2` |
| `fatal error: ardupilotmega/mavlink.h: No such file or directory` | Бібліотека лежить не там. Має бути файл `third_party/c_library_v2/ardupilotmega/mavlink.h`. Потім `rm -rf build` |
| `undefined reference to 'cos'` / `sqrt` | Збираєш вручну без `-lm`. Через `run.sh` цього не буде — бібліотеку `m` підключає `CMakeLists.txt` |
| `warning: ...` у твоєму коді | Не ігноруй: у C попередження часто означає справжню помилку (неініціалізована змінна, не той тип у `printf`) |

## Карта

| Що бачиш | Що робити |
|---|---|
| `рядок N: довжина ..., а має бути ...` | Усі рядки карти однакові за довжиною. Пробіл у кінці рядка теж символ! |
| `рядок N: задовгий (максимум 64 символів)` | Карта ширша за `MAX_COLS`. Зменш карту або збільш `MAX_COLS` у `grid.h` |
| `невідомий символ` | Дозволені тільки `.`, `#`, `S` і великі латинські літери цілей. Кирилична `А` ≠ латинська `A` |
| `До цілі не долетіти` | Шляху немає. Спробуй буфер 0: `plan maps/... 0`. Якщо і так немає — зона справді все закриває |
| `не вдалося відкрити файл` | Запускай з папки `code/`, шлях до карти — `maps/...` |
| `Segmentation fault` після твоїх змін | Найчастіше — вихід за межі масиву (`cells[-1][...]`, `path[n]`). Збери з `-fsanitize=address` (тема 1, урок 11): він покаже рядок |

## Симулятор і політ

| Що бачиш | Що робити |
|---|---|
| `Не знайдено .../arducopter` | ArduPilot не в `~/ardupilot` або не зібраний. `ARDUPILOT_DIR=/шлях/до/ardupilot ./scripts/run_sitl.sh` |
| `Автопілот не знайдено. SITL запущений?` | Запусти `./scripts/run_sitl.sh` в іншому терміналі і дочекайся `SERIAL0 on TCP port 5760`. Програма чекає до 15 с |
| `GPS так і не з'явився` | SITL ще не отримав GPS-фікс або EKF не готовий. Подивись Messages у наземній станції |
| Mission Planner не підключається (Windows) | SITL працює в WSL? Порт `5760`, адреса `127.0.0.1`, тип `TCP` |
| `ARM поки не вдається` кілька разів, `Автопілот: PreArm: ...` | Нормально перші ~30 с. Якщо довше — читай текст після `PreArm:`: він каже причину |
| Дрон «застряг», `до точки` не зменшується | Режим уже не GUIDED (failsafe батареї, Lua RTL, хтось перемкнув у наземній станції). Подивись режим польоту |
| `!!! Зв'язок з автопілотом розірвано` | SITL закрився або впав. Перезапусти SITL і програму |
| Вартовий пише `у буфері` | Дрон проскочив поворот. Нормально при вітрі. Якщо часто — збільш буфер |
| Вартовий пише `У ЗАБОРОНЕНІЙ ЗОНІ` без вітру | Баг у плані чи координатах! Запусти `./scripts/run.sh tests` |
| `route.waypoints` не відкривається в Mission Planner | Шлях з Windows: `\\wsl$\Ubuntu\home\ІМ'Я\embedded-dev-c\proekty\pidsumkovyi-proekt\code\route.waypoints` |

Не допомогло — покажи викладачу **останні 20 рядків** терміналу і карту, на якій запускав.
