/* Мінімальний драйвер дисплея SSD1306 128x64 по SPI (STM32 HAL).
 *
 * Як це працює: у RAM мікроконтролера лежить «картинка» — масив 128 * 64 / 8 = 1024 байти,
 * по біту на піксель. Функції ssd1306_text / ssd1306_clear малюють тільки в цей масив
 * (швидко, без SPI). ssd1306_flush одним махом відправляє весь масив у дисплей (~2 мс).
 *
 * Шрифт 5x7 — власний, лише символи ASCII 32..95 (пробіл, цифри, ВЕЛИКІ латинські літери,
 * розділові знаки). Маленькі літери малюються великими. Кирилиці немає.
 */
#ifndef SSD1306_H
#define SSD1306_H

#include <stdbool.h>
#include <stdint.h>

#include "stm32f4xx_hal.h"

#define SSD1306_WIDTH 128
#define SSD1306_HEIGHT 64

/* Піни керування дисплеєм (SPI-піни SCK і MOSI налаштовує board.c). */
typedef struct {
    SPI_HandleTypeDef *spi;
    GPIO_TypeDef *dc_port;     /* DC: 0 = команда, 1 = дані */
    uint16_t dc_pin;
    GPIO_TypeDef *cs_port;     /* CS: 0 = «говоримо з тобою» */
    uint16_t cs_pin;
    GPIO_TypeDef *res_port;    /* RES: 0 = скидання */
    uint16_t res_pin;
} Ssd1306;

/* Скинути й налаштувати дисплей. SPI-дисплей нічого не відповідає, тому
 * дізнатись, чи він узагалі підключений, програма не може — лише очима. */
void ssd1306_init(const Ssd1306 *d);

void ssd1306_clear(void);

/* Написати текст з точки (x, y) у пікселях; scale = 1 (6x8 на символ) або 2 (12x16). */
void ssd1306_text(int x, int y, const char *text, int scale);

/* Відправити «картинку» з RAM у дисплей. */
void ssd1306_flush(const Ssd1306 *d);

#endif /* SSD1306_H */
