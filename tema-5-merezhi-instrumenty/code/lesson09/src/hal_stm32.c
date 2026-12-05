// Реалізація hal.h для Nucleo-F446RE (STM32 HAL). Збирається ТІЛЬКИ в прошивці (PlatformIO,
// framework = stm32cube); у CMakeLists.txt для тестів на ПК цього файлу немає — там fake_hal.c.
#include "hal.h"

#include "stm32f4xx_hal.h"

void hal_led_set(bool on)
{
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_5, on ? GPIO_PIN_SET : GPIO_PIN_RESET);  // LD2 на Nucleo
}
