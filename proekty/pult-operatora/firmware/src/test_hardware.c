/* Урок 1. Перевірка заліза пульта (STM32 HAL).
 * Що робить:
 *   - двічі на секунду друкує в Serial Monitor значення потенціометра і стан кнопок;
 *   - по черзі блимає зеленим і червоним світлодіодом;
 *   - показує те саме на дисплеї.
 * Якщо все це працює — схема зібрана правильно, можна переходити до уроку 2.
 *
 * Запуск: env:test -> Upload -> Serial Monitor (115200)
 */
#include <stdio.h>

#include "board.h"
#include "ssd1306.h"
#include "stm32f4xx_hal.h"

int main(void)
{
    HAL_Init();
    board_init();          /* кнопки — вхід з підтяжкою: НАТИСНУТА кнопка = 0 на піні */
    ssd1306_init(&board_display);
    board_uart_line("TEST PULT: start");

    bool green_on = false;
    while (1) {
        unsigned pot = board_read_pot();   /* 0..4095 */
        int takeoff = board_button_raw(BTN_TAKEOFF);
        int land = board_button_raw(BTN_LAND);
        int rtl = board_button_raw(BTN_RTL);

        char text[64];
        snprintf(text, sizeof(text), "POT=%u  TAKEOFF=%d  LAND=%d  RTL=%d", pot, takeoff, land, rtl);
        board_uart_line(text);

        /* Світлодіоди по черзі. */
        green_on = !green_on;
        board_led_green(green_on);
        board_led_red(!green_on);

        /* Шрифт дисплея має лише латиницю, тому пишемо англійською. */
        ssd1306_clear();
        ssd1306_text(0, 0, "PULT TEST", 1);
        snprintf(text, sizeof(text), "POT: %u", pot);
        ssd1306_text(0, 12, text, 1);
        ssd1306_text(0, 24, takeoff ? "TAKEOFF: PRESSED" : "TAKEOFF: -", 1);
        ssd1306_text(0, 34, land ? "LAND:    PRESSED" : "LAND:    -", 1);
        ssd1306_text(0, 44, rtl ? "RTL:     PRESSED" : "RTL:     -", 1);
        ssd1306_flush(&board_display);

        /* Тут можна HAL_Delay — це тест. У справжній прошивці так робити НЕ будемо. */
        HAL_Delay(500);
    }
}
