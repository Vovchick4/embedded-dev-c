/* Залізо пульта: піни, тактування, АЦП, SPI, UART. Усе, що залежить від HAL і від плати,
 * зібрано тут — main.c і test_hardware.c лише кличуть ці функції.
 *
 * Плата: STM32 Nucleo-F446RE. Підписи D0..D15, A0..A5 — це роз'єм «як в Arduino» на платі;
 * для HAL потрібні справжні імена: порт (GPIOA, GPIOB, GPIOC) і номер піна.
 *
 *   Що                  Підпис на платі   Пін STM32
 *   кнопка ЗЛІТ         D4                PB5
 *   кнопка ПОСАДКА      D5                PB4
 *   кнопка ДОДОМУ       D6                PB10
 *   зелений світлодіод  D7                PA8
 *   червоний світлодіод D3                PB3
 *   потенціометр        A0                PA0  (ADC1, канал 0)
 *   дисплей SCK (D0)    D13               PA5  (SPI1_SCK)
 *   дисплей MOSI (D1)   D11               PA7  (SPI1_MOSI)
 *   дисплей DC          D9                PC7
 *   дисплей CS          D10               PB6
 *   дисплей RES         D8                PA9
 *   USB (ST-LINK VCP)   —                 PA2 = USART2_TX, PA3 = USART2_RX
 */
#ifndef BOARD_H
#define BOARD_H

#include <stdbool.h>
#include <stdint.h>

#include "ssd1306.h"

typedef enum {
    BTN_TAKEOFF = 0,
    BTN_LAND,
    BTN_RTL,
    BTN_COUNT                       /* скільки кнопок — зручно для масивів і циклів */
} ButtonId;

/* Дисплей: SPI1 + піни DC/CS/RES (для ssd1306_init / ssd1306_flush). */
extern const Ssd1306 board_display;

/* Увімкнути тактування, налаштувати всі піни і периферію, запустити прийом UART по перериванню. */
void board_init(void);

/* Сирий стан кнопки: true = натиснута (пін замкнутий на GND). Без усунення дребезгу! */
bool board_button_raw(ButtonId id);

void board_led_green(bool on);
void board_led_red(bool on);

/* Одне вимірювання АЦП на A0: 0..4095. */
uint16_t board_read_pot(void);

/* Надіслати текст у USB (USART2, 115200). board_uart_line додає '\n' у кінці. */
void board_uart_write(const char *text);
void board_uart_line(const char *text);

/* Забрати один прийнятий символ з кільцевого буфера. false = буфер порожній. */
bool board_uart_getc(char *c);

/* Скільки байтів загубили, бо кільцевий буфер був повний (для налагодження). */
uint32_t board_uart_dropped(void);

/* Викликається з USART2_IRQHandler (stm32f4xx_it.c). */
void board_uart_irq(void);

#endif /* BOARD_H */
