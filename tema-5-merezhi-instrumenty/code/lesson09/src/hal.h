// Тонкий шар доступу до заліза (HAL курсу). На платі ці функції реалізує hal_stm32.c через STM32 HAL,
// у тестах на ПК — tests/fake_hal.c. Логіка (battery_guard.c) знає тільки цей заголовок.
#ifndef HAL_H
#define HAL_H

#include <stdbool.h>

// Світлодіод попередження оператора.
void hal_led_set(bool on);

#endif
