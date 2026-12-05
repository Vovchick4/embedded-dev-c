/*
 * Урок 4. GPIO: зовнішній світлодіод, кнопка з підтяжкою, усунення дребезгу.
 * Схема: D7 (PA8) -> резистор 330 Ом -> LED -> GND;  кнопка між D4 (PB5) і GND.
 * Синя кнопка B1 (PC13) на платі вмикає/вимикає LD2 (PA5).
 */
#include "board.h"

#include <stdbool.h>
#include <stdio.h>

#define EXT_LED_PORT  GPIOA
#define EXT_LED_PIN   GPIO_PIN_8     /* D7 */
#define EXT_BTN_PORT  GPIOB
#define EXT_BTN_PIN   GPIO_PIN_5     /* D4, внутрішня підтяжка до 3.3 В */
#define DEBOUNCE_MS   30U

/* Усунення дребезгу: новий стан приймаємо, лише якщо він тримається DEBOUNCE_MS */
typedef struct {
    GPIO_TypeDef *port;
    uint16_t pin;
    GPIO_PinState stable;     /* «чистий» стан після фільтра */
    GPIO_PinState last_raw;   /* останнє сире читання */
    uint32_t last_change_ms;  /* коли сире читання змінилося востаннє */
} Debouncer;

static void debouncer_init(Debouncer *d, GPIO_TypeDef *port, uint16_t pin)
{
    d->port = port;
    d->pin = pin;
    d->stable = GPIO_PIN_SET;      /* ненатиснута кнопка = HIGH */
    d->last_raw = GPIO_PIN_SET;
    d->last_change_ms = HAL_GetTick();
}

/* Повертає true рівно один раз на кожне натискання (перехід HIGH -> LOW) */
static bool debouncer_pressed(Debouncer *d, uint32_t now_ms)
{
    GPIO_PinState raw = HAL_GPIO_ReadPin(d->port, d->pin);
    if (raw != d->last_raw) {
        d->last_raw = raw;
        d->last_change_ms = now_ms;   /* контакт ще «скаче» — перезапускаємо відлік */
    }
    if (now_ms - d->last_change_ms >= DEBOUNCE_MS && raw != d->stable) {
        d->stable = raw;              /* стабільно достатньо довго — приймаємо */
        return d->stable == GPIO_PIN_RESET;
    }
    return false;
}

static void gpio_init(void)
{
    GPIO_InitTypeDef gpio = {0};

    /* 1. Увімкнути тактування портів, якими користуємось */
    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_GPIOB_CLK_ENABLE();
    __HAL_RCC_GPIOC_CLK_ENABLE();

    /* 2. Виходи: LD2 (PA5) і зовнішній LED (PA8). Спершу рівень LOW, потім режим. */
    HAL_GPIO_WritePin(GPIOA, LED_PIN | EXT_LED_PIN, GPIO_PIN_RESET);
    gpio.Pin = LED_PIN | EXT_LED_PIN;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(GPIOA, &gpio);

    /* 3. Зовнішня кнопка: вхід із внутрішньою підтяжкою до 3.3 В (як INPUT_PULLUP) */
    gpio.Pin = EXT_BTN_PIN;
    gpio.Mode = GPIO_MODE_INPUT;
    gpio.Pull = GPIO_PULLUP;
    HAL_GPIO_Init(EXT_BTN_PORT, &gpio);

    /* 4. B1: на платі вже є резистор підтяжки, внутрішній не потрібен */
    gpio.Pin = BTN_PIN;
    gpio.Mode = GPIO_MODE_INPUT;
    gpio.Pull = GPIO_NOPULL;
    HAL_GPIO_Init(BTN_PORT, &gpio);
}

int main(void)
{
    board_init();
    gpio_init();

    Debouncer ext_button;
    Debouncer user_button;
    debouncer_init(&ext_button, EXT_BTN_PORT, EXT_BTN_PIN);
    debouncer_init(&user_button, BTN_PORT, BTN_PIN);

    bool ext_led_on = false;
    uint32_t presses = 0;

    printf("Урок 4: натискай кнопки\n");

    for (;;) {
        uint32_t now = HAL_GetTick();

        if (debouncer_pressed(&ext_button, now)) {
            ext_led_on = !ext_led_on;
            HAL_GPIO_WritePin(EXT_LED_PORT, EXT_LED_PIN, ext_led_on ? GPIO_PIN_SET : GPIO_PIN_RESET);
            presses++;
            printf("Зовнішня кнопка, натискань: %lu, LED: %s\n",
                   (unsigned long)presses, ext_led_on ? "ON" : "OFF");
        }

        if (debouncer_pressed(&user_button, now)) {
            HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
            printf("Кнопка B1, LD2: %s\n",
                   HAL_GPIO_ReadPin(LED_PORT, LED_PIN) == GPIO_PIN_SET ? "ON" : "OFF");
        }
    }
}
