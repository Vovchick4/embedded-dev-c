/*
 * Урок 5. Тест безколекторного мотора через ESC — ТІЛЬКИ НА ГРУПОВОМУ СТЕНДІ З ВИКЛАДАЧЕМ.
 * ПЕРЕД УВІМКНЕННЯМ: пропелер ЗНЯТО, мотор прикручений до стенда, LiPo у вогнетривкому мішку,
 * поруч вогнегасник/пісок, ніхто не тримає руки біля мотора.
 *
 * Як використати: тимчасово заміни src/main.c цим файлом (старий збережи як main.c.bak).
 * Схема: сигнальний дріт ESC (білий/жовтий) -> D6 (PB10 = TIM2_CH3); чорний/коричневий -> GND Nucleo.
 * ЧЕРВОНИЙ дріт BEC (5 В) з ESC до Nucleo НЕ підключай, якщо Nucleo живиться від USB.
 *
 * Команди в Serial Monitor (115200):
 *   a     — «арм»: дозволити мотор (тільки якщо газ на мінімумі)
 *   + / - — газ +/- 25 мкс (не більше THROTTLE_LIMIT_US)
 *   0 або пробіл, або кнопка B1 — НЕГАЙНА зупинка (1000 мкс) і дізарм
 */
#include "board.h"

#include <stdbool.h>
#include <stdio.h>

#define THROTTLE_MIN_US    1000      /* мотор стоїть */
#define THROTTLE_LIMIT_US  1300      /* навчальна межа: ~30 % газу, більше на столі не треба */
#define STEP_US            25

static TIM_HandleTypeDef htim2;
static int g_throttle_us = THROTTLE_MIN_US;
static bool g_armed = false;

static void esc_pwm_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    TIM_OC_InitTypeDef oc = {0};

    __HAL_RCC_GPIOB_CLK_ENABLE();
    __HAL_RCC_GPIOC_CLK_ENABLE();
    __HAL_RCC_TIM2_CLK_ENABLE();

    gpio.Pin = GPIO_PIN_10;                /* PB10 = D6 */
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_PULLDOWN;             /* поки таймер не запущено — на лінії LOW */
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    gpio.Alternate = GPIO_AF1_TIM2;
    HAL_GPIO_Init(GPIOB, &gpio);

    gpio.Pin = BTN_PIN;                    /* B1 — аварійна зупинка */
    gpio.Mode = GPIO_MODE_INPUT;
    gpio.Pull = GPIO_NOPULL;
    gpio.Alternate = 0;
    HAL_GPIO_Init(BTN_PORT, &gpio);

    /* 1 тік = 1 мкс, період 20 мс = 50 Гц — як у сервоприводу */
    htim2.Instance = TIM2;
    htim2.Init.Prescaler = 84U - 1U;
    htim2.Init.CounterMode = TIM_COUNTERMODE_UP;
    htim2.Init.Period = 20000U - 1U;
    htim2.Init.ClockDivision = TIM_CLOCKDIVISION_DIV1;
    htim2.Init.AutoReloadPreload = TIM_AUTORELOAD_PRELOAD_ENABLE;
    if (HAL_TIM_PWM_Init(&htim2) != HAL_OK) {
        Error_Handler();
    }
    oc.OCMode = TIM_OCMODE_PWM1;
    oc.Pulse = THROTTLE_MIN_US;            /* ESC має бачити мінімум одразу після ввімкнення */
    oc.OCPolarity = TIM_OCPOLARITY_HIGH;
    oc.OCFastMode = TIM_OCFAST_DISABLE;
    if (HAL_TIM_PWM_ConfigChannel(&htim2, &oc, TIM_CHANNEL_3) != HAL_OK) {
        Error_Handler();
    }
    if (HAL_TIM_PWM_Start(&htim2, TIM_CHANNEL_3) != HAL_OK) {
        Error_Handler();
    }
}

static void apply_throttle(void)
{
    if (!g_armed) {
        g_throttle_us = THROTTLE_MIN_US;   /* без арму — завжди мінімум */
    }
    if (g_throttle_us < THROTTLE_MIN_US) {
        g_throttle_us = THROTTLE_MIN_US;
    }
    if (g_throttle_us > THROTTLE_LIMIT_US) {
        g_throttle_us = THROTTLE_LIMIT_US;
    }
    __HAL_TIM_SET_COMPARE(&htim2, TIM_CHANNEL_3, (uint32_t)g_throttle_us);
    printf("%s  газ, мкс: %d\n", g_armed ? "ARMED" : "DISARMED", g_throttle_us);
}

int main(void)
{
    board_init();
    esc_pwm_init();
    HAL_Delay(500);
    printf("ESC тест. Пропелер знято? Мотор закріплено? 'a' — арм, '0' — стоп.\n");

    for (;;) {
        /* Кнопка B1 — аварійна зупинка, перевіряємо на кожному проході */
        if (HAL_GPIO_ReadPin(BTN_PORT, BTN_PIN) == GPIO_PIN_RESET && g_armed) {
            g_armed = false;
            apply_throttle();
        }

        uint8_t b;
        if (HAL_UART_Receive(&huart2, &b, 1, 0) != HAL_OK) {
            continue;
        }
        char c = (char)b;
        if (c == '0' || c == ' ') {
            g_armed = false;
        } else if (c == 'a') {
            g_armed = (g_throttle_us == THROTTLE_MIN_US);
        } else if (c == '+' && g_armed) {
            g_throttle_us += STEP_US;
        } else if (c == '-' && g_armed) {
            g_throttle_us -= STEP_US;
        } else {
            continue;   /* інші символи (Enter тощо) ігноруємо */
        }
        apply_throttle();
    }
}
