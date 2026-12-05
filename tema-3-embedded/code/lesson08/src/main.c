/*
 * Урок 8. Ті самі LED і кнопка, але через регістри STM32F446 (імена з CMSIS: RCC, GPIOA, GPIOC),
 * без HAL_GPIO_*. LD2 = PA5 (вихід), B1 = PC13 (вхід, натиснута = LOW).
 * Відпущена кнопка — LD2 блимає повільно (1 Гц), затиснута — швидко (5 Гц).
 * На старті міряємо лічильником тактів DWT, скільки коштує перемикання піна через HAL і через регістр.
 * board_init() (тактування і printf) лишається на HAL — нас цікавить саме GPIO.
 */
#include "board.h"

#include <stdbool.h>
#include <stdio.h>

#define LED_BIT     5U      /* PA5 */
#define BUTTON_BIT  13U     /* PC13 */

static void led_on(void)
{
    GPIOA->BSRR = (1UL << LED_BIT);           /* молодші 16 бітів BSRR: «встановити» пін */
}

static void led_off(void)
{
    GPIOA->BSRR = (1UL << (LED_BIT + 16U));   /* старші 16 бітів BSRR: «скинути» пін */
}

static bool led_is_on(void)
{
    return (GPIOA->ODR & (1UL << LED_BIT)) != 0U;
}

static bool button_pressed(void)
{
    return (GPIOC->IDR & (1UL << BUTTON_BIT)) == 0U;   /* активний LOW */
}

static void gpio_init_registers(void)
{
    /* 1) Тактування портів A і C (те саме робить __HAL_RCC_GPIOA_CLK_ENABLE()) */
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN | RCC_AHB1ENR_GPIOCEN;
    volatile uint32_t read_back = RCC->AHB1ENR;   /* коротка пауза, поки такт дійде до порту */
    (void)read_back;

    /* 2) PA5 — вихід: поле MODER5 (біти 11:10) = 01 */
    GPIOA->MODER &= ~(3UL << (LED_BIT * 2U));     /* спочатку скинути обидва біти поля */
    GPIOA->MODER |= (1UL << (LED_BIT * 2U));      /* потім встановити 01 */
    GPIOA->OTYPER &= ~(1UL << LED_BIT);           /* push-pull (0) */
    GPIOA->OSPEEDR &= ~(3UL << (LED_BIT * 2U));   /* низька швидкість фронтів (00) */

    /* 3) PC13 — вхід: MODER13 (біти 27:26) = 00, без внутрішньої підтяжки (на платі є зовнішня) */
    GPIOC->MODER &= ~(3UL << (BUTTON_BIT * 2U));
    GPIOC->PUPDR &= ~(3UL << (BUTTON_BIT * 2U));
}

/* Лічильник тактів ядра DWT->CYCCNT (є в Cortex-M3/M4/M7) */
static void cycle_counter_init(void)
{
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CYCCNT = 0;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;
}

static void benchmark(void)
{
    const uint32_t n = 1000U;
    uint32_t start = DWT->CYCCNT;
    for (uint32_t i = 0; i < n; i++) {
        HAL_GPIO_TogglePin(GPIOA, GPIO_PIN_5);
    }
    uint32_t hal_cycles = DWT->CYCCNT - start;

    start = DWT->CYCCNT;
    for (uint32_t i = 0; i < n; i++) {
        GPIOA->ODR ^= (1UL << LED_BIT);
    }
    uint32_t reg_cycles = DWT->CYCCNT - start;

    printf("1000 перемикань: HAL_GPIO_TogglePin = %lu тактів, GPIOA->ODR ^= = %lu тактів\n",
           (unsigned long)hal_cycles, (unsigned long)reg_cycles);
}

int main(void)
{
    board_init();
    gpio_init_registers();
    cycle_counter_init();

    printf("Урок 8: регістри\n");
    /* молодші 8 бітів AHB1ENR — тактування портів GPIOA..GPIOH (біт 0 = A, біт 2 = C) */
    printf("RCC->AHB1ENR & 0xFF = 0x%02lX\n", (unsigned long)(RCC->AHB1ENR & 0xFFU));
    printf("GPIOA->MODER = 0x%08lX\n", (unsigned long)GPIOA->MODER);
    printf("GPIOC->MODER = 0x%08lX\n", (unsigned long)GPIOC->MODER);
    benchmark();

    uint32_t last_toggle = HAL_GetTick();
    bool last_pressed = false;
    for (;;) {
        bool pressed = button_pressed();
        uint32_t half_period = pressed ? 100U : 500U;
        if (HAL_GetTick() - last_toggle >= half_period) {
            last_toggle = HAL_GetTick();
            if (led_is_on()) {
                led_off();
            } else {
                led_on();
            }
        }
        if (pressed != last_pressed) {
            last_pressed = pressed;
            printf("%s, GPIOC->IDR = 0x%04lX\n", pressed ? "Натиснуто" : "Відпущено",
                   (unsigned long)(GPIOC->IDR & 0xFFFFU));
        }
    }
}
