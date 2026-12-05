/* Прошивка пульта оператора (уроки 2–6). STM32 HAL, мова C.
 *
 * Пульт «розмовляє» з комп'ютером текстовими рядками через USB (USART2 -> ST-LINK, 115200).
 *
 * Пульт -> комп'ютер:
 *   HELLO PULT v1        пульт увімкнувся
 *   ALT 25               бажана висота з потенціометра, м (раз на секунду + коли змінилась)
 *   BTN TAKEOFF          натиснули кнопку ЗЛІТ
 *   BTN LAND             натиснули кнопку ПОСАДКА
 *   BTN RTL              натиснули кнопку ДОДОМУ
 *
 * Комп'ютер -> пульт:
 *   TLM 24.9 81 1 Guided     висота (м), заряд (%), armed (0/1), режим польоту
 *   MSG Takeoff...           коротке повідомлення для нижнього рядка дисплея
 *
 * Головне правило прошивки: у while(1) НЕМАЄ HAL_Delay(). Кожна частина перевіряє
 * «чи вже час?» через HAL_GetTick() і одразу повертає керування. Тому пульт
 * одночасно читає кнопки, слухає комп'ютер, блимає і оновлює дисплей.
 *
 * Уся «розумна» логіка (дребезг, згладжування, розбір рядків) — у pult_logic.c:
 * вона не знає про залізо і перевіряється на комп'ютері (test_pc/).
 */
#include <stdio.h>

#include "board.h"
#include "pult_logic.h"
#include "ssd1306.h"
#include "stm32f4xx_hal.h"

#define ALT_PERIOD_MS 1000u        /* як часто слати ALT, навіть без змін («пульс») */
#define POT_PERIOD_MS 10u          /* як часто міряти потенціометр */
#define DISPLAY_PERIOD_MS 200u     /* як часто перемальовувати дисплей */

/* Що слати комп'ютеру для кожної кнопки — у порядку ButtonId. */
static const char *const BUTTON_NAME[BTN_COUNT] = {"TAKEOFF", "LAND", "RTL"};

static Debouncer buttons[BTN_COUNT];
static KnobFilter knob;
static LineAssembler line;
static DroneView drone;

static void update_display(int target_alt_m, uint32_t now)
{
    char text[32];
    ssd1306_clear();

    /* Великими літерами — бажана висота з ручки */
    snprintf(text, sizeof(text), "SET %dm", target_alt_m);
    ssd1306_text(0, 0, text, 2);

    if (!link_ok(&drone, now)) {
        ssd1306_text(0, 22, "!! NO LINK !!", 1);
        ssd1306_text(0, 32, "check USB / bridge", 1);
    } else {
        char alt[12];
        format_tenths(alt, sizeof(alt), drone.alt_m);     /* printf("%f") тут не працює */
        snprintf(text, sizeof(text), "ALT %s m  BAT %d%%", alt, drone.battery);
        ssd1306_text(0, 22, text, 1);
        snprintf(text, sizeof(text), "%s %s", drone.armed ? "ARMED " : "disarm", drone.mode);
        ssd1306_text(0, 32, text, 1);
    }

    ssd1306_text(0, 56, drone.message, 1);
    ssd1306_flush(&board_display);
}

int main(void)
{
    HAL_Init();                    /* SysTick 1 мс, Flash, пріоритети переривань */
    board_init();                  /* піни, АЦП, SPI, UART */
    ssd1306_init(&board_display);

    for (int i = 0; i < BTN_COUNT; i++) {
        debounce_init(&buttons[i]);
    }
    knob_init(&knob, board_read_pot());
    line_init(&line);
    drone_view_init(&drone);

    board_uart_line("HELLO PULT v1");

    int target_alt_m = knob_update(&knob, board_read_pot());
    int last_sent_alt = -1;
    uint32_t last_alt_ms = 0;
    uint32_t last_pot_ms = 0;
    uint32_t last_display_ms = 0;

    while (1) {
        uint32_t now = HAL_GetTick();

        /* (а) кнопки */
        for (int i = 0; i < BTN_COUNT; i++) {
            if (debounce_update(&buttons[i], board_button_raw((ButtonId)i), now)) {
                board_uart_write("BTN ");
                board_uart_line(BUTTON_NAME[i]);
            }
        }

        /* (б) бажана висота: міряємо раз на 10 мс (ковзне середнє з 8 = останні 80 мс);
         * шлемо, коли змінилась, і просто раз на секунду — це «пульс» пульта. */
        if (now - last_pot_ms >= POT_PERIOD_MS) {
            last_pot_ms = now;
            target_alt_m = knob_update(&knob, board_read_pot());
        }
        if (target_alt_m != last_sent_alt || now - last_alt_ms >= ALT_PERIOD_MS) {
            char text[16];
            snprintf(text, sizeof(text), "ALT %d", target_alt_m);
            board_uart_line(text);
            last_sent_alt = target_alt_m;
            last_alt_ms = now;
        }

        /* (в) що каже комп'ютер: забираємо все, що переривання поклало в кільцевий буфер */
        char c;
        while (board_uart_getc(&c)) {
            if (line_feed(&line, c)) {
                pult_handle_line(&drone, line.buf, now);
            }
        }

        /* (г) показати */
        board_led_green(green_led_on(&drone, now));
        board_led_red(red_led_on(&drone, now));
        if (now - last_display_ms >= DISPLAY_PERIOD_MS) {
            last_display_ms = now;
            update_display(target_alt_m, now);
        }
    }
}
