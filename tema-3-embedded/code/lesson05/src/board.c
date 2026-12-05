/*
 * board.c — спільна обв'язка Nucleo-F446RE (див. board.h).
 * Цей файл однаковий в усіх уроках 4–14.
 */
#include "board.h"

#include <stdio.h>

UART_HandleTypeDef huart2;

void SystemClock_Config(void)
{
    RCC_OscInitTypeDef osc = {0};
    RCC_ClkInitTypeDef clk = {0};

    /* Регулятор напруги ядра: Scale 3 достатньо до 120 МГц */
    __HAL_RCC_PWR_CLK_ENABLE();
    __HAL_PWR_VOLTAGESCALING_CONFIG(PWR_REGULATOR_VOLTAGE_SCALE3);

    /* HSI 16 МГц / M(8) = 2 МГц -> * N(168) = 336 МГц (VCO) -> / P(4) = 84 МГц */
    osc.OscillatorType = RCC_OSCILLATORTYPE_HSI;
    osc.HSIState = RCC_HSI_ON;
    osc.HSICalibrationValue = RCC_HSICALIBRATION_DEFAULT;
    osc.PLL.PLLState = RCC_PLL_ON;
    osc.PLL.PLLSource = RCC_PLLSOURCE_HSI;
    osc.PLL.PLLM = 8;
    osc.PLL.PLLN = 168;
    osc.PLL.PLLP = RCC_PLLP_DIV4;
    osc.PLL.PLLQ = 7;               /* 336 / 7 = 48 МГц (для USB, тут не використовуємо) */
    osc.PLL.PLLR = 2;
    if (HAL_RCC_OscConfig(&osc) != HAL_OK) {
        Error_Handler();
    }

    /* SYSCLK = PLL; AHB = 84 МГц; APB1 = 42 МГц (максимум 45); APB2 = 84 МГц */
    clk.ClockType = RCC_CLOCKTYPE_SYSCLK | RCC_CLOCKTYPE_HCLK |
                    RCC_CLOCKTYPE_PCLK1 | RCC_CLOCKTYPE_PCLK2;
    clk.SYSCLKSource = RCC_SYSCLKSOURCE_PLLCLK;
    clk.AHBCLKDivider = RCC_SYSCLK_DIV1;
    clk.APB1CLKDivider = RCC_HCLK_DIV2;
    clk.APB2CLKDivider = RCC_HCLK_DIV1;
    /* 84 МГц при 3.3 В -> 2 такти очікування Flash (wait states) */
    if (HAL_RCC_ClockConfig(&clk, FLASH_LATENCY_2) != HAL_OK) {
        Error_Handler();
    }
}

void board_console_init(void)
{
    GPIO_InitTypeDef gpio = {0};

    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_USART2_CLK_ENABLE();

    /* PA2 = USART2_TX, PA3 = USART2_RX, альтернативна функція AF7 */
    gpio.Pin = GPIO_PIN_2 | GPIO_PIN_3;
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_PULLUP;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF7_USART2;
    HAL_GPIO_Init(GPIOA, &gpio);

    huart2.Instance = USART2;
    huart2.Init.BaudRate = CONSOLE_BAUD;
    huart2.Init.WordLength = UART_WORDLENGTH_8B;
    huart2.Init.StopBits = UART_STOPBITS_1;
    huart2.Init.Parity = UART_PARITY_NONE;
    huart2.Init.Mode = UART_MODE_TX_RX;
    huart2.Init.HwFlowCtl = UART_HWCONTROL_NONE;
    huart2.Init.OverSampling = UART_OVERSAMPLING_16;
    if (HAL_UART_Init(&huart2) != HAL_OK) {
        Error_Handler();
    }

    /* Без буфера: кожен printf одразу йде в UART (інакше newlib чекатиме заповнення буфера) */
    setvbuf(stdout, NULL, _IONBF, 0);
}

void board_init(void)
{
    HAL_Init();             /* Flash-кеші, пріоритети NVIC, SysTick 1 мс від HSI */
    SystemClock_Config();   /* 84 МГц; HAL сам переналаштує SysTick під нову частоту */
    board_console_init();
}

/*
 * printf -> _write -> USART2. newlib викликає _write(), коли треба вивести символи.
 * '\n' перетворюємо на "\r\n", щоб термінал переводив рядок і повертав каретку.
 */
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

void Error_Handler(void)
{
    __disable_irq();
    __HAL_RCC_GPIOA_CLK_ENABLE();
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = LED_PIN;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    HAL_GPIO_Init(LED_PORT, &gpio);
    for (;;) {
        HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
        for (volatile uint32_t i = 0; i < 400000U; i++) {
            /* груба затримка без SysTick (переривання вимкнені) */
        }
    }
}

#ifndef BOARD_USE_FREERTOS
/*
 * Переривання SysTick кожну 1 мс: збільшує лічильник HAL (HAL_GetTick, HAL_Delay).
 * У framework = stm32cube НІХТО не напише цей обробник за тебе — без нього HAL_Delay зависне.
 * У уроці 12 SysTick забирає FreeRTOS, а HAL отримує тік від TIM6 (BOARD_USE_FREERTOS).
 */
void SysTick_Handler(void)
{
    HAL_IncTick();
}
#endif

/* Апаратна помилка (неправильний вказівник, переповнення стека...): зупиняємось із сигналом LED */
void HardFault_Handler(void)
{
    Error_Handler();
}
