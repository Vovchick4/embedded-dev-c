/*
 * board.h — спільна «обв'язка» плати Nucleo-F446RE для уроків 4–14.
 * Те, що в уроці 3 ми писали в main.c вручну, тут зібрано в один модуль:
 * тактування 84 МГц, системний тік 1 мс, консоль USART2 (printf) і Error_Handler.
 */
#ifndef BOARD_H
#define BOARD_H

#include "stm32f4xx_hal.h"

/* Вбудований світлодіод LD2 і кнопка B1 на Nucleo-F446RE */
#define LED_PORT  GPIOA
#define LED_PIN   GPIO_PIN_5     /* LD2 = PA5 (Arduino D13), HIGH = світиться */
#define BTN_PORT  GPIOC
#define BTN_PIN   GPIO_PIN_13    /* B1 = PC13, натиснута = LOW (є зовнішній підтягувальний резистор) */

#define CONSOLE_BAUD 115200U

extern UART_HandleTypeDef huart2;   /* USART2 = віртуальний COM-порт через ST-LINK */

/* HAL_Init + SystemClock_Config + консоль. Викликати першим рядком main(). */
void board_init(void);

/* HSI 16 МГц -> PLL -> SYSCLK 84 МГц; APB1 42 МГц, APB2 84 МГц; таймери 84 МГц */
void SystemClock_Config(void);

/* USART2 на PA2 (TX) / PA3 (RX), 115200 8N1; після цього працює printf */
void board_console_init(void);

/* Фатальна помилка: вимикаємо переривання і швидко блимаємо LD2 назавжди */
void Error_Handler(void);

#endif /* BOARD_H */
