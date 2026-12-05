/*
 * Тема 3, урок 8. Вправи: бітові маски регістрів GPIO: MODER, BSRR, ODR, IDR, AFR.
 * РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static int g_failed = 0;

static void check(bool ok, const char *name)
{
    if (ok) {
        printf("[OK]   %s\n", name);
    } else {
        printf("[FAIL] %s\n", name);
        g_failed++;
    }
}

/* Режими піна в полі MODER (2 біти на пін) — як GPIO_MODE_* у регістрі */
#define MODE_INPUT     0U
#define MODE_OUTPUT    1U
#define MODE_ALTERNATE 2U
#define MODE_ANALOG    3U

/* Вправа 1 (★★): записати режим mode для піна pin (0..15) у значення регістра MODER.
   Поле піна — біти [2*pin+1 : 2*pin]. Спершу скинь поле маскою ~(3 << 2*pin), потім встанови.
   Інші піни НЕ чіпай. Поверни нове значення регістра. */
static uint32_t set_moder(uint32_t moder, unsigned pin, uint32_t mode)
{
    moder &= ~(3UL << (pin * 2U));
    moder |= (mode & 3UL) << (pin * 2U);
    return moder;
}

/* Вправа 2 (★): прочитати режим піна з MODER (0..3) */
static uint32_t get_moder(uint32_t moder, unsigned pin)
{
    return (moder >> (pin * 2U)) & 3UL;
}

/* Вправа 3 (★): значення, яке треба ЗАПИСАТИ в BSRR, щоб встановити пін (HIGH) і щоб скинути (LOW).
   Молодші 16 бітів — «встановити», старші — «скинути». */
static uint32_t bsrr_set(unsigned pin)
{
    return 1UL << pin;
}

static uint32_t bsrr_reset(unsigned pin)
{
    return 1UL << (pin + 16U);
}

/* Вправа 4 (★★★): змоделювати, що зробить «залізо» з ODR після запису значення bsrr у BSRR.
   Біти reset (старші) скидають відповідні піни, біти set (молодші) — встановлюють;
   якщо для одного піна задано обидва — перемагає set (так у Reference Manual). Нулі нічого не змінюють. */
static uint16_t apply_bsrr(uint16_t odr, uint32_t bsrr)
{
    uint16_t set = (uint16_t)(bsrr & 0xFFFFU);
    uint16_t reset = (uint16_t)(bsrr >> 16);
    odr = (uint16_t)(odr & ~reset);
    odr = (uint16_t)(odr | set);
    return odr;
}

/* Вправа 5 (★★): прочитати пін з IDR: true, якщо біт pin = 1.
   І кнопка B1 (PC13, активна LOW): натиснута, якщо біт 13 у GPIOC->IDR = 0. */
static bool read_pin(uint32_t idr, unsigned pin)
{
    return (idr & (1UL << pin)) != 0U;
}

static bool user_button_pressed(uint32_t gpioc_idr)
{
    return !read_pin(gpioc_idr, 13);
}

/* Вправа 6 (★★★): номер альтернативної функції (AF0..AF15, 4 біти на пін) пишеться в AFR[0]
   для пінів 0..7 і в AFR[1] для пінів 8..15 (у CMSIS це GPIOx->AFR[0] і GPIOx->AFR[1]).
   Запиши af для pin у масив afr[2], не зачепивши інших пінів. Саме це робить HAL_GPIO_Init,
   коли ти пишеш gpio.Alternate = GPIO_AF7_USART2. */
static void set_afr(uint32_t afr[2], unsigned pin, uint32_t af)
{
    unsigned idx = pin / 8U;
    unsigned shift = (pin % 8U) * 4U;
    afr[idx] &= ~(0xFUL << shift);
    afr[idx] |= (af & 0xFUL) << shift;
}

int main(void)
{
    const uint32_t reset_a = 0xA8000000UL;   /* скидання GPIOA: PA13/PA14 (SWD) і PA15 — альтернативні */
    uint32_t m = set_moder(reset_a, 5, MODE_OUTPUT);
    check(m == 0xA8000400UL, "1: PA5 -> вихід, решта не змінилась");
    check(set_moder(m, 5, MODE_INPUT) == reset_a, "1: PA5 назад у вхід");
    check(set_moder(0xFFFFFFFFUL, 0, MODE_INPUT) == 0xFFFFFFFCUL, "1: пін 0 -> вхід, решта лишились 11");
    check(set_moder(0, 15, MODE_ANALOG) == 0xC0000000UL, "1: пін 15 -> аналог (крайні біти)");
    check(set_moder(0x00000C00UL, 5, MODE_ALTERNATE) == 0x00000800UL, "1: 11 -> 10, старе поле скинуто");

    check(get_moder(0xA8000400UL, 5) == MODE_OUTPUT, "2: PA5 вихід");
    check(get_moder(0xA8000400UL, 14) == MODE_ALTERNATE, "2: PA14 — альтернативна функція (SWD)");
    check(get_moder(0xA8000400UL, 0) == MODE_INPUT, "2: PA0 вхід");

    check(bsrr_set(5) == 0x00000020UL, "3: set PA5 = 0x20");
    check(bsrr_reset(5) == 0x00200000UL, "3: reset PA5 = 0x200000");
    check(bsrr_reset(15) == 0x80000000UL, "3: reset пін 15 — найстарший біт");

    check(apply_bsrr(0x0000, bsrr_set(5)) == 0x0020, "4: увімкнули PA5");
    check(apply_bsrr(0x0021, bsrr_reset(5)) == 0x0001, "4: вимкнули PA5, PA0 не зачепили");
    check(apply_bsrr(0x0021, 0) == 0x0021, "4: нулі нічого не змінюють");
    check(apply_bsrr(0x0000, bsrr_set(3) | bsrr_reset(3)) == 0x0008, "4: set і reset разом — перемагає set");
    check(apply_bsrr(0x00FF, bsrr_reset(0) | bsrr_reset(7) | bsrr_set(8)) == 0x017E, "4: кілька пінів одним записом");

    check(read_pin(0x2000, 13), "5: біт 13 = 1");
    check(!read_pin(0xDFFF, 13), "5: біт 13 = 0");
    check(!user_button_pressed(0x2000), "5: PC13 = 1 -> кнопка відпущена");
    check(user_button_pressed(0x0000), "5: PC13 = 0 -> натиснута");

    uint32_t afr[2] = {0, 0};
    set_afr(afr, 2, 7);
    set_afr(afr, 3, 7);
    check(afr[0] == 0x00007700UL && afr[1] == 0, "6: PA2, PA3 -> AF7 (USART2)");
    set_afr(afr, 9, 7);
    set_afr(afr, 10, 7);
    check(afr[1] == 0x00000770UL, "6: PA9, PA10 -> AF7 (USART1) — у AFR[1]");
    uint32_t full[2] = {0xFFFFFFFFUL, 0xFFFFFFFFUL};
    set_afr(full, 5, 1);
    check(full[0] == 0xFF1FFFFFUL && full[1] == 0xFFFFFFFFUL, "6: PA5 -> AF1 (TIM2_CH1), сусіди цілі");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
