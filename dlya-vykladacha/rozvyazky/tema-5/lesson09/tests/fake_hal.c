// Урок 9. Підробка (fake) HAL для тестів на ПК: замість справжнього світлодіода просто запам'ятовуємо,
// що просили зробити. CMake лінкує цей файл замість src/hal_stm32.c — код battery_guard.c не змінюється.
#include "fake_hal.h"

bool g_fake_led_on = false;
int g_fake_led_calls = 0;

void hal_led_set(bool on)
{
    g_fake_led_on = on;
    g_fake_led_calls++;
}

void fake_hal_reset(void)
{
    g_fake_led_on = false;
    g_fake_led_calls = 0;
}
