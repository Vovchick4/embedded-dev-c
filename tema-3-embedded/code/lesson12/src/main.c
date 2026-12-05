/*
 * Урок 12. FreeRTOS: чотири задачі на Nucleo-F446RE.
 *   sensor    (пріоритет 3) — кожні 20 мс міряє потенціометр A0 (PA0) і кладе відлік у чергу;
 *   telemetry (пріоритет 2) — забирає відліки з черги, усереднює по 10 і друкує 5 разів на секунду;
 *   button    (пріоритет 4) — спить на семафорі, який «дає» переривання кнопки B1;
 *   blink     (пріоритет 1) — блимає LD2 (2 Гц).
 * printf з кількох задач захищаємо м'ютексом, інакше рядки перемішаються.
 */
#include "board.h"

#include "FreeRTOS.h"
#include "queue.h"
#include "semphr.h"
#include "task.h"

#include <stdarg.h>
#include <stdio.h>

typedef struct {
    uint32_t tick_ms;     /* коли виміряно */
    uint16_t raw;         /* відлік АЦП 0..4095 */
} Sample;

static ADC_HandleTypeDef hadc1;
static QueueHandle_t g_sample_queue;
static SemaphoreHandle_t g_button_sem;
static SemaphoreHandle_t g_print_mutex;
static TaskHandle_t g_tasks[4];

/* printf під м'ютексом: лише одна задача друкує в кожен момент */
static void log_printf(const char *fmt, ...)
{
    va_list ap;
    xSemaphoreTake(g_print_mutex, portMAX_DELAY);
    va_start(ap, fmt);
    vprintf(fmt, ap);
    va_end(ap);
    xSemaphoreGive(g_print_mutex);
}

static void adc_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    ADC_ChannelConfTypeDef ch = {0};

    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_ADC1_CLK_ENABLE();
    gpio.Pin = GPIO_PIN_0;
    gpio.Mode = GPIO_MODE_ANALOG;
    HAL_GPIO_Init(GPIOA, &gpio);

    hadc1.Instance = ADC1;
    hadc1.Init.ClockPrescaler = ADC_CLOCK_SYNC_PCLK_DIV4;
    hadc1.Init.Resolution = ADC_RESOLUTION_12B;
    hadc1.Init.ScanConvMode = DISABLE;
    hadc1.Init.ContinuousConvMode = DISABLE;
    hadc1.Init.ExternalTrigConvEdge = ADC_EXTERNALTRIGCONVEDGE_NONE;
    hadc1.Init.ExternalTrigConv = ADC_SOFTWARE_START;
    hadc1.Init.DataAlign = ADC_DATAALIGN_RIGHT;
    hadc1.Init.NbrOfConversion = 1;
    hadc1.Init.EOCSelection = ADC_EOC_SINGLE_CONV;
    if (HAL_ADC_Init(&hadc1) != HAL_OK) {
        Error_Handler();
    }
    ch.Channel = ADC_CHANNEL_0;
    ch.Rank = 1;
    ch.SamplingTime = ADC_SAMPLETIME_480CYCLES;
    if (HAL_ADC_ConfigChannel(&hadc1, &ch) != HAL_OK) {
        Error_Handler();
    }
}

static void gpio_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_GPIOC_CLK_ENABLE();

    gpio.Pin = LED_PIN;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    HAL_GPIO_Init(LED_PORT, &gpio);

    gpio.Pin = BTN_PIN;
    gpio.Mode = GPIO_MODE_IT_FALLING;
    gpio.Pull = GPIO_NOPULL;
    HAL_GPIO_Init(BTN_PORT, &gpio);
    /* Пріоритет 6 >= configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY (5): можна викликати ...FromISR */
    HAL_NVIC_SetPriority(EXTI15_10_IRQn, 6, 0);
    HAL_NVIC_EnableIRQ(EXTI15_10_IRQn);
}

void EXTI15_10_IRQHandler(void)
{
    HAL_GPIO_EXTI_IRQHandler(BTN_PIN);
}

void HAL_GPIO_EXTI_Callback(uint16_t GPIO_Pin)
{
    if (GPIO_Pin == BTN_PIN && g_button_sem != NULL) {
        BaseType_t woken = pdFALSE;
        xSemaphoreGiveFromISR(g_button_sem, &woken);   /* у перериванні — лише ...FromISR! */
        portYIELD_FROM_ISR(woken);   /* якщо прокинулась важливіша задача — перемкнутись одразу */
    }
}

/* ---------- Задачі: нескінченний цикл, ніколи не виходять з функції ---------- */

static void sensor_task(void *arg)
{
    (void)arg;
    TickType_t last_wake = xTaskGetTickCount();
    for (;;) {
        HAL_ADC_Start(&hadc1);
        if (HAL_ADC_PollForConversion(&hadc1, 5) == HAL_OK) {
            Sample s = {HAL_GetTick(), (uint16_t)HAL_ADC_GetValue(&hadc1)};
            if (xQueueSend(g_sample_queue, &s, 0) != pdPASS) {
                /* черга повна: споживач не встигає — відлік втрачаємо (і це видно в логах) */
                log_printf("[sensor] черга повна!\n");
            }
        }
        HAL_ADC_Stop(&hadc1);
        vTaskDelayUntil(&last_wake, pdMS_TO_TICKS(20));   /* рівно 50 Гц, без накопичення похибки */
    }
}

static void telemetry_task(void *arg)
{
    (void)arg;
    uint32_t sum = 0;
    uint32_t n = 0;
    for (;;) {
        Sample s;
        /* Чекаємо відлік до 100 мс; поки черга порожня — задача спить і не їсть процесор */
        if (xQueueReceive(g_sample_queue, &s, pdMS_TO_TICKS(100)) != pdPASS) {
            log_printf("[telemetry] немає даних від датчика\n");
            continue;
        }
        sum += s.raw;
        n++;
        if (n == 10U) {
            uint32_t avg = sum / n;
            log_printf("[telemetry] t=%lu мс  POT=%4lu  U=%lu мВ\n", (unsigned long)s.tick_ms,
                       (unsigned long)avg, (unsigned long)(avg * 3300U / 4095U));
            sum = 0;
            n = 0;
        }
    }
}

static void button_task(void *arg)
{
    (void)arg;
    static const char *const names[4] = {"sensor", "telemetry", "button", "blink"};
    for (;;) {
        if (xSemaphoreTake(g_button_sem, portMAX_DELAY) == pdTRUE) {
            log_printf("[button] B1! Вільний стек задач (слів):");
            for (int i = 0; i < 4; i++) {
                log_printf(" %s=%lu", names[i], (unsigned long)uxTaskGetStackHighWaterMark(g_tasks[i]));
            }
            log_printf("; вільна купа FreeRTOS: %lu байт\n", (unsigned long)xPortGetFreeHeapSize());
            vTaskDelay(pdMS_TO_TICKS(200));             /* грубе усунення дребезгу */
            xSemaphoreTake(g_button_sem, 0);            /* відкинути «зайві» натискання */
        }
    }
}

static void blink_task(void *arg)
{
    (void)arg;
    for (;;) {
        HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
        vTaskDelay(pdMS_TO_TICKS(250));   /* віддаємо процесор іншим задачам на 250 мс */
    }
}

/* ---------- Хуки ядра: сюди потрапляємо при серйозних помилках ---------- */

void vApplicationStackOverflowHook(TaskHandle_t task, char *name)
{
    (void)task;
    (void)name;   /* під налагоджувачем тут видно ім'я задачі, що переповнила стек */
    Error_Handler();
}

void vApplicationMallocFailedHook(void)
{
    Error_Handler();
}

int main(void)
{
    board_init();          /* HAL_Init -> наш HAL_InitTick на TIM6; 84 МГц; printf */
    gpio_init();
    adc_init();
    printf("Урок 12: FreeRTOS %s\n", tskKERNEL_VERSION_NUMBER);

    g_sample_queue = xQueueCreate(16, sizeof(Sample));   /* 16 елементів по sizeof(Sample) байтів */
    g_button_sem = xSemaphoreCreateBinary();
    g_print_mutex = xSemaphoreCreateMutex();
    if (g_sample_queue == NULL || g_button_sem == NULL || g_print_mutex == NULL) {
        Error_Handler();
    }

    /*                 функція         ім'я        стек(слова) аргумент пріоритет  handle */
    BaseType_t ok = pdPASS;
    ok &= xTaskCreate(sensor_task,    "sensor",    256,        NULL,    3,         &g_tasks[0]);
    ok &= xTaskCreate(telemetry_task, "telemetry", 384,        NULL,    2,         &g_tasks[1]);
    ok &= xTaskCreate(button_task,    "button",    384,        NULL,    4,         &g_tasks[2]);
    ok &= xTaskCreate(blink_task,     "blink",     128,        NULL,    1,         &g_tasks[3]);
    if (ok != pdPASS) {
        Error_Handler();
    }

    vTaskStartScheduler();   /* звідси керування забирає планувальник і більше не повертає */
    Error_Handler();         /* сюди потрапимо, лише якщо не вистачило купи на задачу idle */
    for (;;) {
    }
}
