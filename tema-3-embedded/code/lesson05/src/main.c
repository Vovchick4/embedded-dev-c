/*
 * Урок 5. ШІМ: плавна яскравість LD2 (TIM2_CH1, PA5) і сервопривід SG90 (TIM3_CH2, D9 = PC7).
 * Схема SG90: коричневий -> GND, червоний -> 5 В від ОКРЕМОГО джерела (або 5V Nucleo без навантаження),
 *             помаранчевий (сигнал) -> D9 (PC7). GND сервоприводу і Nucleo — спільний!
 * Команди в моніторі: число 0..180 + Enter — кут сервоприводу.
 *
 * Тактування таймерів: APB1 = 42 МГц, але подільник APB1 != 1, тому таймери APB1 отримують x2 = 84 МГц.
 */
#include "board.h"

#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>

#define TIMER_CLOCK_HZ   84000000UL
#define SERVO_MIN_US     1000U      /* імпульс для 0 градусів */
#define SERVO_MAX_US     2000U      /* імпульс для 180 градусів */
#define LED_PWM_PERIOD   1000U      /* 1000 кроків яскравості, частота 1 кГц */

static TIM_HandleTypeDef htim2;     /* LD2: 1 кГц */
static TIM_HandleTypeDef htim3;     /* сервопривід: 50 Гц */

/* Спільна частина: таймер у режимі ШІМ + один канал PWM1 */
static void pwm_timer_init(TIM_HandleTypeDef *htim, TIM_TypeDef *instance,
                           uint32_t prescaler, uint32_t period,
                           uint32_t channel, uint32_t pulse)
{
    TIM_OC_InitTypeDef oc = {0};

    htim->Instance = instance;
    htim->Init.Prescaler = prescaler;          /* f_лічильника = 84 МГц / (PSC + 1) */
    htim->Init.CounterMode = TIM_COUNTERMODE_UP;
    htim->Init.Period = period;                /* f_ШІМ = f_лічильника / (ARR + 1) */
    htim->Init.ClockDivision = TIM_CLOCKDIVISION_DIV1;
    htim->Init.AutoReloadPreload = TIM_AUTORELOAD_PRELOAD_ENABLE;
    if (HAL_TIM_PWM_Init(htim) != HAL_OK) {
        Error_Handler();
    }

    oc.OCMode = TIM_OCMODE_PWM1;               /* HIGH, поки лічильник < CCR */
    oc.Pulse = pulse;                          /* CCR — ширина імпульсу в тіках */
    oc.OCPolarity = TIM_OCPOLARITY_HIGH;
    oc.OCFastMode = TIM_OCFAST_DISABLE;
    if (HAL_TIM_PWM_ConfigChannel(htim, &oc, channel) != HAL_OK) {
        Error_Handler();
    }
    if (HAL_TIM_PWM_Start(htim, channel) != HAL_OK) {
        Error_Handler();
    }
}

static void pwm_init(void)
{
    GPIO_InitTypeDef gpio = {0};

    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_GPIOC_CLK_ENABLE();
    __HAL_RCC_TIM2_CLK_ENABLE();
    __HAL_RCC_TIM3_CLK_ENABLE();

    /* PA5 -> TIM2_CH1 (AF1): LD2 тепер керує таймер, а не HAL_GPIO_WritePin */
    gpio.Pin = GPIO_PIN_5;
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    gpio.Alternate = GPIO_AF1_TIM2;
    HAL_GPIO_Init(GPIOA, &gpio);

    /* PC7 (D9) -> TIM3_CH2 (AF2): сигнал сервоприводу */
    gpio.Pin = GPIO_PIN_7;
    gpio.Alternate = GPIO_AF2_TIM3;
    HAL_GPIO_Init(GPIOC, &gpio);

    /* TIM2: 84 МГц / 84 = 1 МГц; / 1000 = 1 кГц; CCR 0..1000 = яскравість 0..100 % */
    pwm_timer_init(&htim2, TIM2, 84U - 1U, LED_PWM_PERIOD - 1U, TIM_CHANNEL_1, 0U);

    /* TIM3: 84 МГц / 84 = 1 МГц (1 тік = 1 мкс); / 20000 = 50 Гц (20 мс); CCR = мкс імпульсу */
    pwm_timer_init(&htim3, TIM3, 84U - 1U, 20000U - 1U, TIM_CHANNEL_2, 1500U);
}

/* Кут 0..180 -> ширина імпульсу в мікросекундах (лінійно) */
static uint32_t angle_to_us(int angle)
{
    if (angle < 0) {
        angle = 0;
    }
    if (angle > 180) {
        angle = 180;
    }
    return SERVO_MIN_US + (SERVO_MAX_US - SERVO_MIN_US) * (uint32_t)angle / 180U;
}

static void servo_set_angle(int angle)
{
    uint32_t us = angle_to_us(angle);
    __HAL_TIM_SET_COMPARE(&htim3, TIM_CHANNEL_2, us);   /* новий CCR діє з наступного періоду */
    printf("Кут: %d -> імпульс, мкс: %lu\n", angle < 0 ? 0 : (angle > 180 ? 180 : angle),
           (unsigned long)us);
}

/* Неблокуюче читання одного байта з консолі: true, якщо байт був */
static bool console_getc(char *c)
{
    uint8_t b;
    if (HAL_UART_Receive(&huart2, &b, 1, 0) == HAL_OK) {   /* таймаут 0 = не чекати */
        *c = (char)b;
        return true;
    }
    return false;
}

int main(void)
{
    board_init();
    pwm_init();

    printf("Урок 5: таймер %lu Гц; введи кут 0..180 і натисни Enter\n",
           (unsigned long)TIMER_CLOCK_HZ);
    servo_set_angle(90);   /* середнє положення */

    int32_t brightness = 0;    /* 0..LED_PWM_PERIOD */
    int32_t step = 10;
    uint32_t last_fade = HAL_GetTick();
    char line[8];
    size_t len = 0;

    for (;;) {
        /* 1) Плавна зміна яскравості LD2 кожні 10 мс, без HAL_Delay */
        if (HAL_GetTick() - last_fade >= 10U) {
            last_fade = HAL_GetTick();
            brightness += step;
            if (brightness <= 0 || brightness >= (int32_t)LED_PWM_PERIOD) {
                step = -step;                         /* дійшли до краю — розвертаємось */
                brightness = brightness < 0 ? 0 : brightness;
                brightness = brightness > (int32_t)LED_PWM_PERIOD ? (int32_t)LED_PWM_PERIOD : brightness;
            }
            __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_1, (uint32_t)brightness);
        }

        /* 2) Читаємо число посимвольно до Enter */
        char c;
        while (console_getc(&c)) {
            if (c == '\r' || c == '\n') {
                if (len > 0) {
                    line[len] = '\0';
                    servo_set_angle(atoi(line));
                    len = 0;
                }
            } else if (c >= '0' && c <= '9' && len < 3) {
                line[len++] = c;
            }
        }
    }
}
