/*
 * Урок 9. UART-міст: усе, що приходить з GPS (USART1, 9600), пересилаємо в монітор (USART2, 115200),
 * а те, що набираєш у моніторі, — у USART1. Так видно «сирі» NMEA-рядки GPS.
 * Як використати: тимчасово заміни src/main.c цим файлом.
 * Схема GPS NEO-M8N: VCC -> 3V3 (або 5V, якщо модуль має стабілізатор — дивись маркування),
 *   GND -> GND, TX модуля -> D2 (PA10 = USART1_RX), RX модуля -> D8 (PA9 = USART1_TX).
 *   TX одного пристрою — завжди на RX іншого!
 */
#include "board.h"

#include <stdio.h>

static UART_HandleTypeDef huart1;

static void usart1_init(uint32_t baud)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_USART1_CLK_ENABLE();

    gpio.Pin = GPIO_PIN_9 | GPIO_PIN_10;      /* PA9 = TX (D8), PA10 = RX (D2) */
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_PULLUP;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF7_USART1;
    HAL_GPIO_Init(GPIOA, &gpio);

    huart1.Instance = USART1;
    huart1.Init.BaudRate = baud;
    huart1.Init.WordLength = UART_WORDLENGTH_8B;
    huart1.Init.StopBits = UART_STOPBITS_1;
    huart1.Init.Parity = UART_PARITY_NONE;
    huart1.Init.Mode = UART_MODE_TX_RX;
    huart1.Init.HwFlowCtl = UART_HWCONTROL_NONE;
    huart1.Init.OverSampling = UART_OVERSAMPLING_16;
    if (HAL_UART_Init(&huart1) != HAL_OK) {
        Error_Handler();
    }
}

int main(void)
{
    board_init();
    usart1_init(9600);   /* NEO-M8N за замовчуванням: 9600 бод, 8N1 */
    printf("UART-міст: GPS (USART1 9600) <-> монітор (USART2 115200)\n");

    for (;;) {
        uint8_t b;
        /* Опитування без очікування (таймаут 0). На 9600 бод байт приходить раз на ~1 мс —
           цикл встигає. Для надійного прийому на високих швидкостях — переривання (урок 10). */
        if (HAL_UART_Receive(&huart1, &b, 1, 0) == HAL_OK) {
            HAL_UART_Transmit(&huart2, &b, 1, 10);
        }
        if (HAL_UART_Receive(&huart2, &b, 1, 0) == HAL_OK) {
            HAL_UART_Transmit(&huart1, &b, 1, 10);
        }
    }
}
