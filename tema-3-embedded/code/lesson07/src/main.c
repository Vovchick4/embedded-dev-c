/*
 * Урок 7. Переривання і неблокуючий код.
 *  - Кнопка B1 (PC13) викликає переривання EXTI13 (спадний фронт: HIGH -> LOW).
 *  - Таймер TIM6 викликає переривання 10 разів на секунду — незалежно від того, чим зайнятий main.
 *  - Головний цикл одночасно блимає LD2 і раз на секунду друкує звіт. Жодного HAL_Delay у циклі!
 */
#include "board.h"

#include <stdbool.h>
#include <stdio.h>

#define ISR_DEBOUNCE_MS 50U        /* ігноруємо повторні фронти швидше за 50 мс */

static TIM_HandleTypeDef htim6;

/* Змінні, які змінює переривання, ОБОВ'ЯЗКОВО volatile */
static volatile uint32_t g_press_count = 0;
static volatile uint32_t g_last_press_ms = 0;
static volatile bool g_pressed_flag = false;
static volatile uint32_t g_timer_ticks = 0;

/* ---------- Обробники переривань (імена — з таблиці векторів startup_stm32f446xx.s) ---------- */

void EXTI15_10_IRQHandler(void)
{
    HAL_GPIO_EXTI_IRQHandler(BTN_PIN);   /* HAL скидає прапорець і викликає callback */
}

void TIM6_DAC_IRQHandler(void)
{
    HAL_TIM_IRQHandler(&htim6);
}

/* ---------- Callback-и HAL (слабкі функції, які ми перевизначаємо) ---------- */

/* Викликається з переривання: максимально коротко, ніяких printf і HAL_Delay */
void HAL_GPIO_EXTI_Callback(uint16_t GPIO_Pin)
{
    if (GPIO_Pin != BTN_PIN) {
        return;
    }
    uint32_t now = HAL_GetTick();
    if (now - g_last_press_ms >= ISR_DEBOUNCE_MS) {
        g_last_press_ms = now;
        g_press_count = g_press_count + 1U;
        g_pressed_flag = true;
    }
}

void HAL_TIM_PeriodElapsedCallback(TIM_HandleTypeDef *htim)
{
    if (htim->Instance == TIM6) {
        g_timer_ticks = g_timer_ticks + 1U;
    }
}

/* ---------- Налаштування ---------- */

static void button_exti_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOC_CLK_ENABLE();
    gpio.Pin = BTN_PIN;
    gpio.Mode = GPIO_MODE_IT_FALLING;     /* переривання по спадному фронту */
    gpio.Pull = GPIO_NOPULL;              /* на платі вже є підтяжка */
    HAL_GPIO_Init(BTN_PORT, &gpio);

    /* Лінії EXTI10..15 мають один спільний вектор EXTI15_10_IRQn */
    HAL_NVIC_SetPriority(EXTI15_10_IRQn, 5, 0);
    HAL_NVIC_EnableIRQ(EXTI15_10_IRQn);
}

static void timer6_init(void)
{
    __HAL_RCC_TIM6_CLK_ENABLE();
    /* 84 МГц / 8400 = 10 кГц; / 1000 = 10 Гц -> переривання кожні 100 мс */
    htim6.Instance = TIM6;
    htim6.Init.Prescaler = 8400U - 1U;
    htim6.Init.CounterMode = TIM_COUNTERMODE_UP;
    htim6.Init.Period = 1000U - 1U;
    htim6.Init.AutoReloadPreload = TIM_AUTORELOAD_PRELOAD_DISABLE;
    if (HAL_TIM_Base_Init(&htim6) != HAL_OK) {
        Error_Handler();
    }
    HAL_NVIC_SetPriority(TIM6_DAC_IRQn, 6, 0);
    HAL_NVIC_EnableIRQ(TIM6_DAC_IRQn);
    if (HAL_TIM_Base_Start_IT(&htim6) != HAL_OK) {
        Error_Handler();
    }
}

static void led_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOA_CLK_ENABLE();
    gpio.Pin = LED_PIN;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(LED_PORT, &gpio);
}

/* Неблокуючий «таймер»: true, коли минув period_ms від попереднього спрацювання */
typedef struct {
    uint32_t period_ms;
    uint32_t last_ms;
} Every;

static bool every_due(Every *e, uint32_t now_ms)
{
    if (now_ms - e->last_ms >= e->period_ms) {   /* коректно і при переповненні лічильника */
        e->last_ms += e->period_ms;              /* без «дрейфу» */
        return true;
    }
    return false;
}

int main(void)
{
    board_init();
    led_init();
    button_exti_init();
    timer6_init();

    printf("Урок 7: натискай B1, LD2 блимає без HAL_Delay\n");
    Every blink = {250U, HAL_GetTick()};
    Every report = {1000U, HAL_GetTick()};

    for (;;) {
        uint32_t now = HAL_GetTick();

        /* Задача 1: блимання 2 Гц */
        if (every_due(&blink, now)) {
            HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
        }

        /* Задача 2: реакція на кнопку — одразу */
        if (g_pressed_flag) {
            /* Критична секція: читаємо кілька змінних так, щоб ISR не змінив їх посередині */
            __disable_irq();
            g_pressed_flag = false;
            uint32_t count = g_press_count;
            uint32_t when = g_last_press_ms;
            __enable_irq();
            printf("Натискання #%lu о %lu мс\n", (unsigned long)count, (unsigned long)when);
        }

        /* Задача 3: звіт раз на секунду */
        if (every_due(&report, now)) {
            printf("[звіт] час, с: %lu, натискань: %lu, тіків TIM6: %lu\n",
                   (unsigned long)(now / 1000U), (unsigned long)g_press_count,
                   (unsigned long)g_timer_ticks);
        }
    }
}
