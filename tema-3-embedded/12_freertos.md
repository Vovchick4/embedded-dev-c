# Урок 12. Основи RTOS (FreeRTOS): задачі, черги, пріоритети

> Тема 3 · аудиторія 4 год · самостійно 6 год

## Що вивчимо

- Чим RTOS відрізняється від суперциклу і як планувальник перемикає задачі.
- Як підключити FreeRTOS-Kernel до PlatformIO-проєкту `stm32cube`: порт `GCC/ARM_CM4F`, `heap_4.c`,
  `FreeRTOSConfig.h`, обробники SVC/PendSV/SysTick.
- Конфлікт за SysTick між HAL і FreeRTOS і правильне рішення: годинник HAL — на TIM6.
- `xTaskCreate`, `vTaskDelay`, `vTaskDelayUntil`, пріоритети, розмір стека, `uxTaskGetStackHighWaterMark`.
- Черги (`xQueueCreate`, `xQueueSend`, `xQueueReceive`), семафор з переривання, м'ютекс для `printf`.
- Альтернатива: CMSIS-RTOS v2 через STM32CubeMX.

## Навіщо це дрону / embedded-розробнику

ArduPilot на STM32 працює поверх ChibiOS — це RTOS: окремі потоки для IMU (кілька кГц), головного
циклу, телеметрії, логування на SD-карту, кожен зі своїм пріоритетом. PX4 працює на NuttX, сотні
комерційних пристроїв — на FreeRTOS. Розуміння задач, пріоритетів і черг — обов'язкова база для
вакансії embedded-розробника, а помилки на кшталт «задача з'їла весь стек» чи «низькопріоритетна
задача голодує» — класика налагодження.

## Теорія

### Суперцикл проти RTOS

У [уроці 7](07_pereryvannya.md) ми писали неблокуючий головний цикл: кожна «задача» перевіряє
`HAL_GetTick()`. Це **суперцикл** (super loop). Він простий, але: якщо одна частина працює довго
(обчислення на 20 мс), решта чекає; немає пріоритетів; кожну задачу доводиться писати як скінченний
автомат, не можна просто сказати «зачекай».

RTOS дозволяє писати кожну задачу як окрему маленьку програму з власним `for (;;)`, а **планувальник**
(scheduler) сам перемикає процесор між ними.

```
 Час →     0     1     2     3     4     5   мс
 sensor   [██]        [██]        [██]          пріоритет 3: прокидається, працює, засинає
 telem         [████]      [██]        [███]    пріоритет 2: працює, коли sensor спить
 blink                         [█]              пріоритет 1
 idle                                     [...] нікому не треба процесор
```

### Задачі

Задача (task) — функція `void f(void *arg)` з нескінченним циклом і власним **стеком**:

```c
static void blink_task(void *arg)
{
    (void)arg;
    for (;;) {                                /* задача ніколи не виходить з функції */
        HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
        vTaskDelay(pdMS_TO_TICKS(250));       /* заснути на 250 мс, віддати процесор іншим */
    }
}

xTaskCreate(blink_task,   /* функція задачі */
            "blink",      /* ім'я (для налагодження) */
            128,          /* розмір стека в СЛОВАХ: 128 * 4 = 512 байтів */
            NULL,         /* аргумент, що прийде в arg */
            1,            /* пріоритет: більше число — важливіша задача */
            &handle);     /* куди записати дескриптор (можна NULL) */
vTaskStartScheduler();    /* запуск — керування сюди більше не повернеться */
```

| Функція | Що робить |
|---|---|
| `vTaskDelay(тіки)` | заснути на заданий час (від «зараз») |
| `vTaskDelayUntil(&last_wake, тіки)` | заснути до моменту last_wake + період — рівний період без дрейфу |
| `pdMS_TO_TICKS(ms)` | мілісекунди → тіки (у нас `configTICK_RATE_HZ = 1000`, 1 тік = 1 мс) |
| `xTaskGetTickCount()` | поточний час у тіках |

**`vTaskDelay` — це не `HAL_Delay`.** `HAL_Delay` крутить процесор вхолосту, а `vTaskDelay` переводить
задачу в стан «чекає», і процесор отримує інша задача.

### Стан задачі і планувальник

```
         xTaskCreate
              │
              ▼          найвищий пріоритет серед готових
         ┌─────────┐ ─────────────────────────────►  ┌─────────┐
         │ Готова  │                                 │ Працює  │
         │ (Ready) │ ◄────────────────────────────── │(Running)│
         └─────────┘   прокинулась важливіша задача  └─────────┘
              ▲                                          │ vTaskDelay, xQueueReceive
              │      минув час / прийшли дані            ▼ (немає даних)
              └──────────────────────────────────── ┌─────────┐
                                                    │ Чекає   │
                                                    │(Blocked)│
                                                    └─────────┘
```

Правило FreeRTOS: **завжди працює готова задача з найвищим пріоритетом.** Якщо прокинулась важливіша —
вона негайно **витісняє** поточну (preemption). Задачі з однаковим пріоритетом ділять процесор по черзі
кожен тік. Якщо всі сплять — працює службова задача idle. Задача з високим пріоритетом, яка **ніколи
не спить**, повністю заблокує менш пріоритетні — «голодування» (starvation, вправа 5).

### Як FreeRTOS перемикає задачі на Cortex-M

Порт FreeRTOS для Cortex-M4F використовує три системні переривання ядра:

| Переривання | Для чого |
|---|---|
| **SysTick** | тік ядра 1 кГц: рахує час, будить задачі після `vTaskDelay` |
| **PendSV** | власне перемикання контексту (зберегти регістри однієї задачі, відновити іншої) |
| **SVC** | запуск першої задачі |

Їхні обробники є в `port.c` під іменами `xPortSysTickHandler`, `xPortPendSVHandler`, `vPortSVCHandler`.
Таблиця векторів чекає імена `SysTick_Handler`, `PendSV_Handler`, `SVC_Handler`, тому у
`FreeRTOSConfig.h` ми їх «перейменовуємо»:

```c
#define vPortSVCHandler     SVC_Handler
#define xPortPendSVHandler  PendSV_Handler
#define xPortSysTickHandler SysTick_Handler
```

### Конфлікт за SysTick і рішення: HAL на TIM6

Біда: HAL теж хоче SysTick — для `HAL_GetTick()`/`HAL_Delay()` (урок 3, `SysTick_Handler` → `HAL_IncTick`).
Два власники одного таймера — і або `multiple definition of SysTick_Handler` при лінкуванні, або хтось
лишиться без тіку. Варіанти:

1. **Віддати SysTick FreeRTOS, а HAL перевести на базовий таймер TIM6.** HAL оголошує `HAL_InitTick()`
   як слабку функцію; ми пишемо свою, яка запускає TIM6 з перериванням кожну 1 мс, а в
   `HAL_TIM_PeriodElapsedCallback` викликаємо `HAL_IncTick()`. Так робить STM32CubeMX, коли в проєкті
   є FreeRTOS (і навіть попереджає, якщо лишити HAL на SysTick).
2. Спільний SysTick: обробник викликає і `HAL_IncTick()`, і `xPortSysTickHandler()` (останній — лише
   після старту планувальника), або `HAL_IncTick()` з хука `vApplicationTickHook`. Працює, але
   `HAL_GetTick()` до старту планувальника і всередині критичних секцій ядра поводиться дивно.

Ми обираємо **варіант 1** — він чистий і стандартний: у кожного свій таймер. Реалізація —
`src/hal_timebase_tim6.c` (на основі шаблону HAL `stm32f4xx_hal_timebase_tim_template.c`), а
`board.c` за прапорцем `-DBOARD_USE_FREERTOS` просто не визначає свій `SysTick_Handler`.
HAL викликає `HAL_InitTick()` з `HAL_Init()` і ще раз з `HAL_RCC_ClockConfig()` — наша версія щоразу
перераховує подільник TIM6 під поточну частоту.

### Підключення FreeRTOS до PlatformIO (stm32cube)

PlatformIO не кладе FreeRTOS у `framework = stm32cube` автоматично, тому додаємо ядро як локальну
бібліотеку проєкту:

```bash
cd tema-3-embedded/code/lesson12
git clone --depth 1 --branch V11.1.0 https://github.com/FreeRTOS/FreeRTOS-Kernel.git lib/FreeRTOS-Kernel
cp freertos_library.json lib/FreeRTOS-Kernel/library.json
```

`library.json` каже PlatformIO, які файли ядра збирати: `tasks.c`, `queue.c`, `list.c`, `timers.c`,
порт `portable/GCC/ARM_CM4F/port.c` (Cortex-M4 з FPU, компілятор GCC) і менеджер пам'яті
`portable/MemMang/heap_4.c`. У `platformio.ini`:

```ini
build_flags =
    -DBOARD_USE_FREERTOS
    -Ilib/FreeRTOS-Kernel/include
    -Ilib/FreeRTOS-Kernel/portable/GCC/ARM_CM4F
```

Файл `include/FreeRTOSConfig.h` (у проєкті) — налаштування ядра:

| Параметр | Значення | Що означає |
|---|---|---|
| `configCPU_CLOCK_HZ` | `SystemCoreClock` | частота ядра (84 МГц) для налаштування SysTick |
| `configTICK_RATE_HZ` | 1000 | тік 1 мс |
| `configMAX_PRIORITIES` | 5 | пріоритети 0 (idle) … 4 |
| `configMINIMAL_STACK_SIZE` | 128 | стек задачі idle, слів |
| `configTOTAL_HEAP_SIZE` | 16 КБ | купа FreeRTOS: стеки і TCB задач, черги, семафори |
| `configCHECK_FOR_STACK_OVERFLOW` | 2 | перевіряти стеки задач → `vApplicationStackOverflowHook` |
| `configUSE_MALLOC_FAILED_HOOK` | 1 | не вистачило купи → `vApplicationMallocFailedHook` |
| `configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY` | 5 | переривання з пріоритетом 5..15 можуть викликати `...FromISR` |

**heap_4** — менеджер купи FreeRTOS: статичний масив `ucHeap[configTOTAL_HEAP_SIZE]` у `.bss`, з якого
`xTaskCreate` і `xQueueCreate` беруть пам'ять. Він уміє звільняти й об'єднувати сусідні вільні блоки.
Це не суперечить [уроку 11](11_pamyat.md): усе виділяється один раз при старті, до запуску планувальника.

### Розмір стека задачі

Кожна задача має **власний** стек, і переповнити його легко: `printf` з newlib-nano сам по собі
з'їдає кілька сотень байтів. У прикладі: blink — 128 слів, sensor — 256, telemetry і button (друкують) — 384.
Скільки реально використано, каже `uxTaskGetStackHighWaterMark(handle)` — мінімум **вільного** стека
за весь час роботи, у словах (той самий метод фарбування, що в уроці 11). Тримай запас 20–30 %.

### Черги: передати дані між задачами

Глобальна змінна, яку пишуть і читають дві задачі, — джерело гонок. FreeRTOS дає **чергу** — FIFO
фіксованого розміру, яка ще й будить задачу, коли приходять дані:

```c
typedef struct { uint32_t tick_ms; uint16_t raw; } Sample;
QueueHandle_t q = xQueueCreate(16, sizeof(Sample));      /* 16 елементів, копіюються за значенням */

/* виробник (sensor_task): */
Sample s = {HAL_GetTick(), raw};
if (xQueueSend(q, &s, 0) != pdPASS) { /* черга повна — споживач не встигає */ }

/* споживач (telemetry_task): */
Sample s;
if (xQueueReceive(q, &s, pdMS_TO_TICKS(100)) == pdPASS) { /* обробити */ }  /* спить до 100 мс */
```

### Переривання → задача: семафор

У перериванні не можна чекати і не можна викликати звичайні функції ядра — лише варіанти `...FromISR`:

```c
void HAL_GPIO_EXTI_Callback(uint16_t GPIO_Pin)
{
    BaseType_t woken = pdFALSE;
    xSemaphoreGiveFromISR(g_button_sem, &woken);   /* «подія сталася» */
    portYIELD_FROM_ISR(woken);                     /* прокинулась важливіша задача — перемкнутись одразу */
}
/* button_task: xSemaphoreTake(g_button_sem, portMAX_DELAY) — спить, поки не натиснуть B1 */
```

**Пріоритет такого переривання має бути числом ≥ `configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY` (5).**
Тому EXTI у прикладі — 6. З пріоритетом 0–4 виклик `...FromISR` зламає ядро (у нас спрацює `configASSERT`).

### М'ютекс для printf

Дві задачі одночасно в `printf` — рядки перемішаються («[telem[button] B1!etry]...»). М'ютекс —
«ключ від кімнати»: друкує лише та задача, що його взяла.

```c
xSemaphoreTake(g_print_mutex, portMAX_DELAY);
vprintf(fmt, ap);
xSemaphoreGive(g_print_mutex);
```

М'ютекс у FreeRTOS має **успадкування пріоритету**: якщо важлива задача чекає ключ, який тримає
неважлива, неважлива тимчасово отримує високий пріоритет, щоб швидше його віддати.

### Альтернатива: CMSIS-RTOS v2 через STM32CubeMX

У STM32CubeMX FreeRTOS вмикається галочкою (Middleware → FREERTOS, інтерфейс CMSIS_V2). CubeMX сам
згенерує `FreeRTOSConfig.h`, переведе HAL на TIM6 (System Core → SYS → Timebase Source) і дасть
обгортку **CMSIS-RTOS v2** — стандартний API від ARM: `osThreadNew`, `osDelay`, `osMessageQueuePut`.
Під ним — той самий FreeRTOS. Код на CMSIS-RTOS легше перенести на іншу RTOS, а «рідний» API FreeRTOS,
який ми вивчаємо, — найпоширеніший у прикладах і документації.

## Запусти приклад

Схема: потенціометр на A0 (як в уроці 6). Перед першою збіркою — крок з `git clone` вище.

```bash
cd tema-3-embedded/code/lesson12
pio run -t upload && pio device monitor
```

**Що маєш побачити:** LD2 блимає 2 рази на секунду; 5 разів на секунду — середнє значення
потенціометра; на натискання B1 — звіт про стеки й купу:

```
Урок 12: FreeRTOS V11.1.0
[telemetry] t=212 мс  POT=2047  U=1649 мВ
[telemetry] t=412 мс  POT=2049  U=1651 мВ
[button] B1! Вільний стек задач (слів): sensor=180 telemetry=230 button=262 blink=96; вільна купа FreeRTOS: 8936 байт
[telemetry] t=612 мс  POT=2048  U=1650 мВ
```

Конкретні числа стеків і купи в тебе будуть інші — головне, що жодне не близьке до нуля. (На платі
приклад під час підготовки курсу не запускався.) Експеримент: зменш стек telemetry до 96 слів —
спрацює `vApplicationStackOverflowHook`, і LD2 почне швидко блимати (`Error_Handler`).

Вправи на ПК:

```bash
gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
```

## Типові помилки

| Помилка | Що буде | Як виправити |
|---|---|---|
| HAL і FreeRTOS обидва визначають `SysTick_Handler` | `multiple definition of SysTick_Handler` | HAL на TIM6 (`hal_timebase_tim6.c`), `-DBOARD_USE_FREERTOS` |
| Забули `#define xPortPendSVHandler PendSV_Handler` (та інші) | Планувальник не перемикає задачі, плата зависає на старті | Три `#define` у `FreeRTOSConfig.h` |
| `HAL_Delay` у задачі замість `vTaskDelay` | Задача не віддає процесор, нижчі пріоритети голодують | `vTaskDelay` / `vTaskDelayUntil` |
| Задача виходить з функції (немає `for (;;)`) | `configASSERT` / HardFault | Вічний цикл; непотрібну задачу — `vTaskDelete(NULL)` |
| Замалий стек задачі з `printf` | `vApplicationStackOverflowHook`, дивні збої | 384+ слів для задач з `printf`; міряй high water mark |
| `xSemaphoreGive` (без `FromISR`) у перериванні | Пошкодження ядра, зависання | Лише `...FromISR` + `portYIELD_FROM_ISR` |
| Пріоритет переривання 0–4 з викликом `...FromISR` | `configASSERT` зупиняє програму | NVIC-пріоритет ≥ 5 |
| `configTOTAL_HEAP_SIZE` замалий | `xTaskCreate` повертає помилку, `vApplicationMallocFailedHook` | Збільш купу або зменш стеки |

## Вправи

Файл: `code/lesson12/exercises.c`. Додатково на платі: додай задачу «battery» (пріоритет 2), яка раз на
секунду міряє A1 (як в уроці 6) і через ту саму чергу або окрему шле значення в telemetry.

| № | Що зробити | Складність |
|---|---|---|
| 1 | Мілісекунди → тіки (`pdMS_TO_TICKS`) | ★ |
| 2 | Скільки RAM з'їдять стеки задач | ★ |
| 3 | Яку задачу вибере планувальник | ★★ |
| 4 | Черга на масиві (FIFO) | ★★ |
| 5 | Симуляція витісняльного планувальника | ★★★ |
| 6 | Чи можна викликати `...FromISR` з переривання з пріоритетом p | ★★ |

## Перевір себе

1. Чому не можна лишити HAL і FreeRTOS на одному SysTick «як є»?
<details><summary>Відповідь</summary>Обидва хочуть свій `SysTick_Handler`: виникає конфлікт імен при лінкуванні або один з них не отримує тік. Стандартне рішення — SysTick віддати FreeRTOS, а HAL тікати від TIM6 через власну `HAL_InitTick()`.</details>

2. Задача з пріоритетом 3 крутить `for (;;) { обчислення; }` без затримок. Що з задачами пріоритету 1?
<details><summary>Відповідь</summary>Вони ніколи не отримають процесор (голодування). Важлива задача має засинати (`vTaskDelay`, очікування черги чи семафора).</details>

3. Чим `vTaskDelayUntil` кращий за `vTaskDelay` для опитування датчика 50 Гц?
<details><summary>Відповідь</summary>`vTaskDelay(20)` рахує 20 мс від моменту виклику, тож час роботи самої задачі додається до періоду і він «пливе». `vTaskDelayUntil` будить рівно кожні 20 мс від попереднього пробудження.</details>

4. Чому в обробнику EXTI — `xSemaphoreGiveFromISR`, а не `xSemaphoreGive`?
<details><summary>Відповідь</summary>Звичайні функції можуть блокуватися і перемикати контекст, а в перериванні це заборонено. Варіант `FromISR` лише повідомляє ядро, а `portYIELD_FROM_ISR` перемикає на прокинуту задачу після виходу з переривання.</details>

5. Що повертає `uxTaskGetStackHighWaterMark` і як цим користуватися?
<details><summary>Відповідь</summary>Мінімальний вільний залишок стека задачі (у словах) за весь час роботи. Якщо він близький до нуля — стек збільшити; якщо дуже великий — можна зменшити і заощадити RAM.</details>

## Коротко

- RTOS: кожна задача — свій `for (;;)` і свій стек; працює готова задача з найвищим пріоритетом.
- Підключення до PlatformIO: FreeRTOS-Kernel у `lib/`, порт `GCC/ARM_CM4F`, `heap_4.c`, `FreeRTOSConfig.h`.
- SVC/PendSV/SysTick — FreeRTOS; годинник HAL — на TIM6 через власну `HAL_InitTick()`.
- `vTaskDelay`/`vTaskDelayUntil` віддають процесор; черги передають дані, семафор `FromISR` — події з переривань.
- Стек задач міряй `uxTaskGetStackHighWaterMark`; спільний `printf` — під м'ютексом.
