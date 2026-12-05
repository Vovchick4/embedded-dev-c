/*
 * Урок 3. Перша прошивка на HAL: блимаємо LD2 і пишемо в Serial Monitor.
 * Плата: Nucleo-F446RE. Монітор: 115200 бод.
 *
 * Тут УСЕ написано в одному файлі, щоб побачити кожну деталь:
 *   1) SystemClock_Config — тактування 84 МГц;
 *   2) SysTick_Handler   — «серцебиття» HAL раз на 1 мс;
 *   3) USART2 + _write   — printf у віртуальний COM-порт ST-LINK;
 *   4) GPIO PA5          — світлодіод LD2.
 * З уроку 4 пункти 1–3 переїдуть у board.c, і main.c стане коротким.
 */
#include "stm32f4xx_hal.h"

#include <stdio.h>

static UART_HandleTypeDef huart2;   /* «ручка» (handle) — структура, що описує USART2 */
static uint32_t g_counter = 0;      /* скільки разів ми вже блимнули */

static void error_loop(void)
{
    __disable_irq();
    for (;;) {
        /* зупиняємось тут: помилка налаштування */
    }
}

/* HSI 16 МГц -> PLL -> 84 МГц (див. теорію уроку) */
static void SystemClock_Config(void)
{
    RCC_OscInitTypeDef osc = {0};
    RCC_ClkInitTypeDef clk = {0};

    __HAL_RCC_PWR_CLK_ENABLE();
    __HAL_PWR_VOLTAGESCALING_CONFIG(PWR_REGULATOR_VOLTAGE_SCALE3);

    osc.OscillatorType = RCC_OSCILLATORTYPE_HSI;
    osc.HSIState = RCC_HSI_ON;
    osc.HSICalibrationValue = RCC_HSICALIBRATION_DEFAULT;
    osc.PLL.PLLState = RCC_PLL_ON;
    osc.PLL.PLLSource = RCC_PLLSOURCE_HSI;
    osc.PLL.PLLM = 8;                 /* 16 МГц / 8   = 2 МГц   */
    osc.PLL.PLLN = 168;               /* 2 МГц * 168  = 336 МГц */
    osc.PLL.PLLP = RCC_PLLP_DIV4;     /* 336 МГц / 4  = 84 МГц  */
    osc.PLL.PLLQ = 7;
    osc.PLL.PLLR = 2;
    if (HAL_RCC_OscConfig(&osc) != HAL_OK) {
        error_loop();
    }

    clk.ClockType = RCC_CLOCKTYPE_SYSCLK | RCC_CLOCKTYPE_HCLK |
                    RCC_CLOCKTYPE_PCLK1 | RCC_CLOCKTYPE_PCLK2;
    clk.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK;
    clk.AHBCLKDivider = RCC_SYSCLK_DIV1;    /* HCLK = 84 МГц */
    clk.APB1CLKDivider = RCC_HCLK_DIV2;     /* APB1 = 42 МГц (не більше 45) */
    clk.APB2CLKDivider = RCC_HCLK_DIV1;     /* APB2 = 84 МГц */
    if (HAL_RCC_ClockConfig(&clk, FLASH_LATENCY_2) != HAL_OK) {
        error_loop();
    }
}

/* USART2: PA2 = TX, PA3 = RX — підключені до ST-LINK, на ПК це віртуальний COM-порт */
static void console_init(void)
{
    GPIO_InitTypeDef gpio = {0};

    __HAL_RCC_GPIOA_CLK_ENABLE();      /* без тактування порт «мертвий» */
    __HAL_RCC_USART2_CLK_ENABLE();

    gpio.Pin = GPIO_PIN_2 | GPIO_PIN_3;
    gpio.Mode = GPIO_MODE_AF_PP;       /* пін віддаємо периферії (альтернативна функція) */
    gpio.Pull = GPIO_PULLUP;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF7_USART2;  /* AF7 = USART2 (таблиця в даташиті) */
    HAL_GPIO_Init(GPIOA, &gpio);

    huart2.Instance = USART2;
    huart2.Init.BaudRate = 115200;
    huart2.Init.WordLength = UART_WORDLENGTH_8B;
    huart2.Init.StopBits = UART_STOPBITS_1;
    huart2.Init.Parity = UART_PARITY_NONE;
    huart2.Init.Mode = UART_MODE_TX_RX;
    huart2.Init.HwFlowCtl = UART_HWCONTROL_NONE;
    huart2.Init.OverSampling = UART_OVERSAMPLING_16;
    if (HAL_UART_Init(&huart2) != HAL_OK) {
        error_loop();
    }
    setvbuf(stdout, NULL, _IONBF, 0);  /* printf — одразу, без буферизації */
}

/* newlib викликає _write(), коли printf хоче вивести символи */
int _write(int file, char *ptr, int len)
{
    (void)file;
    for (int i = 0; i < len; i++) {
        if (ptr[i] == '\n') {
            uint8_t cr = '\r';
            HAL_UART_Transmit(&huart2, &cr, 1, HAL_MAX_DELAY);
        }
        HAL_UART_Transmit(&huart2, (uint8_t *)&ptr[i], 1, HAL_MAX_DELAY);
    }
    return len;
}

/* Переривання SysTick кожну 1 мс. БЕЗ цієї функції HAL_Delay() зависне назавжди! */
void SysTick_Handler(void)
{
    HAL_IncTick();
}

static void led_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOA_CLK_ENABLE();
    gpio.Pin = GPIO_PIN_5;               /* LD2 */
    gpio.Mode = GPIO_MODE_OUTPUT_PP;     /* вихід «тяни-штовхай» */
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(GPIOA, &gpio);
}

int main(void)
{
    HAL_Init();              /* кеші Flash, групи пріоритетів, SysTick 1 мс */
    SystemClock_Config();    /* 84 МГц */
    console_init();
    led_init();

    HAL_Delay(1000);         /* встигнути відкрити Serial Monitor */
    printf("Привіт! Nucleo-F446RE на зв'язку. SYSCLK = %lu Гц\n",
           (unsigned long)HAL_RCC_GetSysClockFreq());

    for (;;) {               /* «вічний» цикл: прошивка ніколи не завершується */
        HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_SET);    /* увімкнути LED */
        HAL_Delay(500);
        HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, GPIO_PIN_RESET);  /* вимкнути LED */
        HAL_Delay(500);

        g_counter++;
        printf("Блимання #%lu, час роботи, с: %lu\n",
               (unsigned long)g_counter, (unsigned long)(HAL_GetTick() / 1000U));
    }
}
