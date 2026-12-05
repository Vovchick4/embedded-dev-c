# Урок 3. Середовище PlatformIO, serial monitor, перша прошивка

> Тема 3 · аудиторія 2 год · самостійно 3 год

## Що вивчимо

- Встановимо VS Code + PlatformIO на Windows, macOS і Linux (і розберемося з WSL).
- Розберемо `platformio.ini` з `framework = stm32cube` і структуру HAL-проєкту.
- Зрозуміємо обов'язкові деталі будь-якої HAL-прошивки: `stm32f4xx_hal_conf.h`, `HAL_Init()`,
  `SystemClock_Config()`, `SysTick_Handler()`.
- Налаштуємо USART2 і змусимо `printf` писати в Serial Monitor.
- Зберемо, прошиємо плату і побачимо першу прошивку: блимання світлодіодом і повідомлення.

## Навіщо це дрону / embedded-розробнику

Збірка прошивки — це крос-компіляція: компілятор працює на ПК, а код виконуватиметься на
ARM-процесорі плати. PlatformIO сам завантажує компілятор `arm-none-eabi-gcc`, пакет HAL від ST
і програматор. Те, що ми сьогодні пишемо вручну (тактування, системний тік, консоль), є в КОЖНІЙ
прошивці STM32 — і в польотному контролері теж. Консоль через UART — головний інструмент
налагодження: так само на стенді читають логи автопілота.

## Теорія

### Що таке PlatformIO

PlatformIO — це розширення для VS Code (і утиліта командного рядка `pio`):

| Кнопка в рядку стану VS Code | Команда в терміналі | Що робить |
|---|---|---|
| ✓ (Build) | `pio run` | компілює прошивку |
| → (Upload) | `pio run -t upload` | компілює і записує у Flash плати |
| вилка (Serial Monitor) | `pio device monitor` | відкриває термінал до USART2 плати |
| смітник (Clean) | `pio run -t clean` | видаляє зібрані файли |

Перша збірка завантажує інструменти і пакет STM32CubeF4 (кілька сотень МБ) — потрібен інтернет
і 5–10 хвилин.

### Встановлення

1. Встанови VS Code: https://code.visualstudio.com
2. У VS Code: Extensions (Ctrl+Shift+X) → знайди **PlatformIO IDE** → Install. Дочекайся, поки
   внизу з'явиться значок PlatformIO — встановлення може тривати кілька хвилин.
3. Перезапусти VS Code.

| Система | Що зробити додатково |
|---|---|
| **macOS** | Нічого. Плата з'явиться як `/dev/cu.usbmodemXXXX`. |
| **Linux** | Правила udev і група dialout (див. нижче). Порт — `/dev/ttyACM0`. |
| **Windows** | Див. розділ «WSL — важливий нюанс». Порт — `COM3`, `COM5`... |

**Linux: доступ до USB без sudo.** Без цього Upload падає з помилкою доступу:

```bash
curl -fsSL https://raw.githubusercontent.com/platformio/platformio-core/develop/platformio/assets/system/99-platformio-udev.rules | sudo tee /etc/udev/rules.d/99-platformio-udev.rules
sudo udevadm control --reload-rules
sudo udevadm trigger
sudo usermod -a -G dialout $USER     # доступ до /dev/ttyACM0 (консоль)
```

Після `usermod` **вийди з сеансу і зайди знову**, інакше група не застосується. Перевірка: `groups`.

### WSL — важливий нюанс

У темах 1–2 ти працював у WSL. Але **WSL за замовчуванням не бачить USB-пристроїв**.

**Шлях А (рекомендуємо): VS Code і PlatformIO у самій Windows.** Встанови PlatformIO у звичайному
вікні VS Code (не «WSL: Ubuntu»), скопіюй репозиторій курсу в папку Windows (наприклад
`C:\Users\<ім'я>\embedded-dev-c` — збірка з `\\wsl$\...` повільна) і відкривай папки уроків звідти.
Якщо Windows не бачить плату — встанови драйвер ST-LINK (STSW-LINK009 з st.com). Вправи
`exercises.c` і далі збираєш у WSL через `gcc`.

**Шлях Б: прокинути USB у WSL через usbipd-win.** PowerShell від адміністратора (один раз):

```powershell
winget install --interactive --exact dorssel.usbipd-win
usbipd list                          # знайди "ST-Link Debug..." і його BUSID, наприклад 2-3
usbipd bind --busid 2-3
```

Після кожного підключення плати: `usbipd attach --wsl --busid 2-3`. У WSL перевір `lsusb` і
`ls /dev/ttyACM*`, далі — ті самі udev-правила і група dialout, що й для Linux.

### Структура HAL-проєкту

```
lesson03/
├── platformio.ini                <- плата, фреймворк, швидкість монітора
├── include/
│   └── stm32f4xx_hal_conf.h      <- конфігурація HAL: які модулі увімкнені, частоти генераторів
├── src/
│   └── main.c                    <- твій код
└── .pio/                         <- створюється автоматично: зібрані файли, НЕ додавай у Git
```

```ini
[env:nucleo_f446re]          ; назва «середовища»
platform = ststm32           ; сімейство мікроконтролерів STM32
board = nucleo_f446re        ; конкретна плата
framework = stm32cube        ; бібліотека ST: HAL + CMSIS (пакет STM32CubeF4)
build_src_flags = -std=c11 -Wall -Wextra   ; суворі попередження лише для НАШИХ файлів у src/
monitor_speed = 115200       ; швидкість монітора — та сама, що в huart2.Init.BaudRate
upload_protocol = stlink     ; прошивка через вбудований ST-LINK
```

Що PlatformIO з `framework = stm32cube` робить сам: компілює всі файли HAL з пакета, додає стартовий
код `startup_stm32f446xx.s` (таблиця переривань), `system_stm32f4xx.c`, лінкер-скрипт для 512 КБ / 128 КБ
і визначає макроси `STM32F446xx` і `USE_HAL_DRIVER`. Чого він **не** робить — дивись нижче.

### Обов'язкова деталь 1: `stm32f4xx_hal_conf.h`

Головний заголовок `stm32f4xx_hal.h` підключає файл `stm32f4xx_hal_conf.h`, і без нього HAL не
збирається. У ньому:

- список модулів: `#define HAL_GPIO_MODULE_ENABLED`, `HAL_UART_MODULE_ENABLED`, ... — вимкнений модуль
  компілюється в порожнечу, а його функції «не існують»;
- частоти генераторів: `HSI_VALUE` (16 МГц), `HSE_VALUE`, `LSI_VALUE` — з них HAL рахує таймінги;
- пріоритет системного тіку `TICK_INT_PRIORITY`.

Якщо в проєкті такого файла немає, PlatformIO підставляє копію шаблону з пакета STM32CubeF4
(`stm32f4xx_hal_conf_template.h` — усі модулі увімкнені, `HSE_VALUE` = 25 МГц, що для Nucleo неправда).
Тому **кожен проєкт курсу має власний `include/stm32f4xx_hal_conf.h`** — він має пріоритет, бо папка
`include/` проєкту стоїть у шляхах пошуку раніше за пакет. Файл однаковий в усіх уроках: увімкнені
ADC, CORTEX, DMA, EXTI, FLASH, GPIO, I2C, IWDG, PWR, RCC, SPI, TIM, UART. Тримати копію в кожному
проєкті простіше, ніж один спільний файл з хитрими шляхами: кожну папку уроку можна відкрити й
зібрати окремо.

### Обов'язкова деталь 2: `HAL_Init()` і тактування

```c
int main(void)
{
    HAL_Init();              /* кеші Flash, групи пріоритетів, SysTick 1 мс */
    SystemClock_Config();    /* наша функція: 16 МГц -> 84 МГц */
    ...
}
```

Після скидання STM32F446 працює від внутрішнього RC-генератора **HSI 16 МГц**. Щоб іти швидше,
вмикаємо **PLL** — помножувач частоти:

```
HSI 16 МГц ──/M=8──► 2 МГц ──×N=168──► 336 МГц (VCO) ──/P=4──► SYSCLK 84 МГц
                                                          └/Q=7──► 48 МГц (USB, не використовуємо)
SYSCLK 84 МГц ──► AHB /1 = 84 МГц (ядро, пам'ять, GPIO)
              ├─► APB1 /2 = 42 МГц (USART2, I2C1, TIM2..TIM7; максимум 45 МГц) — таймери APB1 отримують ×2 = 84 МГц
              └─► APB2 /1 = 84 МГц (USART1, SPI1, ADC1, TIM1)
```

**Чому 84, а не 180 МГц?** 180 МГц — максимум F446, але для нього треба режим Over-Drive, 5 тактів
очікування Flash і точне налаштування шин, а Nucleo без кварцу (HSE) тактується від HSI з похибкою ~1 %.
84 МГц — просто, з запасом (регулятор Scale 3, 2 такти очікування Flash), і всі «круглі» числа
виходять легко: таймер 84 МГц / 84 = рівно 1 МГц (1 тік = 1 мкс, [урок 5](05_taimery_shim.md)). Для
навчання і для телеметрійного модуля цього більш ніж досить. Як порахувати свої M, N, P — вправа 2.

`SystemClock_Config()` заповнює дві структури HAL і викликає `HAL_RCC_OscConfig()` (генератори й PLL)
та `HAL_RCC_ClockConfig()` (вибір SYSCLK, подільники шин, такти очікування Flash). Повний код — у
`src/main.c`. Після цього HAL сам оновлює змінну `SystemCoreClock` і переналаштовує SysTick.

### Обов'язкова деталь 3: SysTick і `SysTick_Handler`

**SysTick** — 24-бітний таймер всередині ядра Cortex-M. `HAL_Init()` налаштовує його на переривання
кожну 1 мс. Обробник переривання має збільшити лічильник HAL:

```c
void SysTick_Handler(void)    /* ім'я — з таблиці векторів startup_stm32f446xx.s */
{
    HAL_IncTick();             /* uwTick++ */
}
```

На цьому лічильнику тримаються `HAL_GetTick()` (мілісекунди від старту, як `millis()` в Arduino)
і `HAL_Delay(ms)` (крутиться, поки `HAL_GetTick()` не збільшиться на ms). **У проєкті
`framework = stm32cube` цей обробник ніхто не напише за тебе** — STM32CubeMX кладе його у файл
`stm32f4xx_it.c`, а PlatformIO такого файла не створює. Забув — `HAL_Delay()` зависне назавжди,
а `HAL_GetTick()` завжди повертатиме 0.

Як прив'язується обробник: у стартовому файлі для кожного переривання є «слабке» (weak) ім'я,
яке за замовчуванням веде в нескінченний цикл `Default_Handler`. Коли ти визначаєш функцію з тим
самим ім'ям, лінкер бере твою.

### Обов'язкова деталь 4: консоль USART2 і `printf`

Плата і ПК спілкуються через **USART2** (PA2 = TX, PA3 = RX), який ST-LINK перетворює на віртуальний
COM-порт. Кроки (усе є в `console_init()` у `main.c`):

1. Увімкнути тактування: `__HAL_RCC_GPIOA_CLK_ENABLE()`, `__HAL_RCC_USART2_CLK_ENABLE()`.
2. Віддати піни периферії: `HAL_GPIO_Init` з `Mode = GPIO_MODE_AF_PP`, `Alternate = GPIO_AF7_USART2`
   (номер альтернативної функції AF7 — з таблиці в даташиті).
3. Заповнити «ручку» `UART_HandleTypeDef huart2` (швидкість 115200, 8 бітів, без парності, 1 стоп-біт)
   і викликати `HAL_UART_Init(&huart2)`.

«Ручка» (handle) — це структура, яку HAL передає в усі функції блоку: `HAL_UART_Transmit(&huart2, ...)`.
Так HAL розрізняє USART1, USART2, USART6 — у кожного своя ручка.

Щоб працював звичайний `printf`, згадаймо: стандартна бібліотека на МК (newlib-nano) не знає, куди
виводити символи, і викликає функцію `_write()`. Ми її визначаємо:

```c
int _write(int file, char *ptr, int len)
{
    (void)file;
    HAL_UART_Transmit(&huart2, (uint8_t *)ptr, (uint16_t)len, HAL_MAX_DELAY);
    return len;
}
```

У нашому коді ще й `'\n'` перетворюється на `"\r\n"` — так будь-який термінал правильно переводить
рядок. І ще одна пастка: newlib тримає `stdout` у буфері й чекає, поки той заповниться. Тому одразу
після ініціалізації пишемо `setvbuf(stdout, NULL, _IONBF, 0);` — без буфера, кожен `printf` іде в
UART відразу. Дробові числа (`%f`) newlib-nano за замовчуванням не друкує — у [уроці 10](10_datchyky.md)
увімкнемо їх прапорцем `-u _printf_float`, а поки друкуємо цілі.

### GPIO у двох рядках (детально — урок 4)

```c
HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_SET);    /* LD2 світиться */
HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_RESET);  /* LD2 згас */
```

### Альтернатива: STM32CubeMX і STM32CubeIDE

ST має безкоштовні програми: **STM32CubeMX** — графічний конфігуратор (клікаєш піни, тактування,
периферію — він генерує `main.c`, `stm32f4xx_it.c` з `SysTick_Handler`, `stm32f4xx_hal_msp.c`,
`stm32f4xx_hal_conf.h` і проєкт для STM32CubeIDE, Makefile або CMake) і **STM32CubeIDE** — середовище
на основі Eclipse з CubeMX усередині і зручним налагоджувачем. Це стандарт у промисловості, і
дерево тактування в CubeMX — найкращий спосіб перевірити свої M/N/P.

Наш основний шлях — PlatformIO: однаковий на всіх ОС, легко лягає в Git і CI, а код ми пишемо
власноруч і розуміємо кожен рядок. Згенероване CubeMX можна перенести в PlatformIO: файли з
`Core/Inc` — у `include/`, з `Core/Src` — у `src/`, але **без** `system_stm32f4xx.c` (його додає
PlatformIO; інакше буде «multiple definition»).

## Запусти приклад

Відкрий у VS Code папку `tema-3-embedded/code/lesson03`, підключи Nucleo і натисни **Upload** (→),
потім **Serial Monitor**. Або в терміналі:

```bash
cd tema-3-embedded/code/lesson03
pio run -t upload
pio device monitor        # вийти — Ctrl+C
```

**Що маєш побачити:** під час Upload у терміналі — `** Programming Finished **` і `[SUCCESS]`,
індикатор LD1 блимає. Потім LD2 блимає раз на секунду, а в моніторі:

```
Привіт! Nucleo-F446RE на зв'язку. SYSCLK = 84000000 Гц
Блимання #1, час роботи, с: 2
Блимання #2, час роботи, с: 3
Блимання #3, час роботи, с: 4
```

Натисни чорну кнопку RESET (B2) — лічильник почнеться з #1 знову. Під час збірки лінкер може
написати `warning: _close is not implemented and will always fail` (а також про `_lseek`, `_read`...)
— це нормально: бібліотека nosys чесно попереджає, що файлів на МК немає.

Вправи на ПК:

```bash
gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
```

## Типові помилки

| Помилка | Що буде | Як виправити |
|---|---|---|
| Немає `SysTick_Handler` з `HAL_IncTick()` | `HAL_Delay()` зависає, LED не блимає | Додай обробник (у курсі з уроку 4 він у `board.c`) |
| Немає `include/stm32f4xx_hal_conf.h` або модуль у ньому вимкнений | `undefined reference to HAL_UART_Init` або чужий шаблон з HSE 25 МГц | Поклади файл курсу, увімкни потрібний `HAL_xxx_MODULE_ENABLED` |
| Різна швидкість у `huart2.Init.BaudRate` і `monitor_speed` | Незрозумілі символи в моніторі | Зроби однакові (115200) |
| Забули `setvbuf(stdout, NULL, _IONBF, 0)` | `printf` мовчить або виводить шматками | Вимкни буферизацію після ініціалізації UART |
| Забули `__HAL_RCC_USART2_CLK_ENABLE()` | `HAL_UART_Init` повертає OK, але нічого не передається | Тактування — завжди першим |
| Linux: `LIBUSB_ERROR_ACCESS` або `Permission denied` | Upload / монітор не працюють | udev-правила, група dialout, перелогінитися |
| Відкрили папку `tema-3-embedded`, а не `lesson03` | PlatformIO не бачить проєкт | Відкривай папку, де лежить `platformio.ini` |

## Вправи

Файл: `code/lesson03/exercises.c` (на ПК, без плати). Додатково на платі: зміни період блимання
на 100 мс і виводь ще й значення `HAL_GetTick()`; потім закоментуй `SysTick_Handler` і подивись,
що станеться (і поверни назад).

| № | Що зробити | Складність |
|---|---|---|
| 1 | Прочитати значення ключа з рядка `platformio.ini` | ★★ |
| 2 | Порахувати SYSCLK з PLL (M, N, P) з перевіркою обмежень F446 | ★★ |
| 3 | Скільки байтів за секунду передає UART | ★ |
| 4 | Скільки часу займе передача рядка (стільки «висить» `HAL_UART_Transmit`) | ★★ |
| 5 | Перетворити `HAL_GetTick()` у «гг:хх:сс» | ★★★ |

## Перевір себе

1. Що станеться, якщо забути `SysTick_Handler`?
<details><summary>Відповідь</summary>Лічильник HAL не збільшується: `HAL_GetTick()` завжди 0, а `HAL_Delay()` чекає вічно. Переривання SysTick при цьому потрапить у `Default_Handler` (нескінченний цикл) — плата «зависне» вже на першій затримці.</details>

2. Навіщо проєкту власний `stm32f4xx_hal_conf.h`, якщо PlatformIO може підставити шаблон?
<details><summary>Відповідь</summary>Шаблон розрахований на іншу плату (HSE 25 МГц) і вмикає всі модулі. Власний файл точно описує нашу плату і потрібні модулі, і проєкт збирається однаково на будь-якому комп'ютері.</details>

3. Яку частоту отримує TIM2, якщо HCLK = 84 МГц, а APB1 ділить на 2?
<details><summary>Відповідь</summary>84 МГц: шина APB1 працює на 42 МГц, але якщо подільник APB не 1, таймери на ній отримують подвоєну частоту.</details>

4. Чому `printf` на МК працює взагалі, адже екрана немає?
<details><summary>Відповідь</summary>newlib форматує рядок і викликає `_write()`; ми визначили `_write()`, яка відправляє байти в USART2, а ST-LINK передає їх на ПК як COM-порт.</details>

5. Скільки часу займе `printf` рядка зі 100 символів на 115200 бод?
<details><summary>Відповідь</summary>100 * 10 біт / 115200 ≈ 8.7 мс, і весь цей час `HAL_UART_Transmit` блокує програму. Тому в польотному коді не друкують зайвого.</details>

## Коротко

- PlatformIO = компілятор + HAL (STM32CubeF4) + програматор + монітор; `framework = stm32cube`.
- Кожен HAL-проєкт: `include/stm32f4xx_hal_conf.h`, `HAL_Init()`, `SystemClock_Config()`, `SysTick_Handler()` з `HAL_IncTick()`.
- Тактування курсу: HSI 16 МГц → PLL → 84 МГц; APB1 42 МГц (таймери 84), APB2 84 МГц.
- `printf` → `_write()` → `HAL_UART_Transmit(&huart2, ...)`; не забудь `setvbuf` без буфера.
- STM32CubeMX/CubeIDE — альтернатива з генерацією коду; наш основний шлях — PlatformIO.
