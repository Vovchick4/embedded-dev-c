/*
 * Тема 3, урок 7. Вправи: час з переповненням, неблокуючі таймери, переривання EXTI і TIM.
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

static bool near(double a, double b, double eps)
{
    return fabs(a - b) <= eps;
}

/* Вправа 1 (★): скільки мс минуло від start_ms до now_ms (значення HAL_GetTick()).
   Лічильник 32-бітний і через ~49.7 доби переповнюється (після 4294967295 іде 0).
   Беззнакове віднімання в C працює «по колу» — тому now - start правильне навіть після переповнення. */
static uint32_t elapsed_ms(uint32_t start_ms, uint32_t now_ms)
{
    return now_ms - start_ms;
}

/* Вправа 2 (★★): чи настав час (минуло щонайменше interval_ms)? НЕ пиши now >= start + interval —
   при переповненні це зламається. Використай elapsed_ms(). */
static bool is_time_up(uint32_t start_ms, uint32_t now_ms, uint32_t interval_ms)
{
    return elapsed_ms(start_ms, now_ms) >= interval_ms;
}

/* Вправа 3 (★★): неблокуючий періодичний таймер (як Every у main.c).
   every_due: якщо минуло >= period_ms від last_ms — last_ms += period_ms (без «дрейфу») і true. */
typedef struct {
    uint32_t period_ms;
    uint32_t last_ms;
} Every;

static bool every_due(Every *e, uint32_t now_ms)
{
    if (now_ms - e->last_ms >= e->period_ms) {
        e->last_ms += e->period_ms;
        return true;
    }
    return false;
}

/* Вправа 4 (★★): скільки разів спрацює таймер з періодом period_ms, якщо головний цикл
   викликається кожну 1 мс від 0 до total_ms включно (last_ms = 0 на старті). Використай Every. */
static int count_runs(uint32_t period_ms, uint32_t total_ms)
{
    Every timer = {period_ms, 0};
    int runs = 0;
    for (uint32_t t = 0; t <= total_ms; t++) {
        if (every_due(&timer, t)) {
            runs++;
        }
    }
    return runs;
}

/* Вправа 5 (★★★): логіка HAL_GPIO_EXTI_Callback з main.c — фільтр і лічильник.
   button_on_edge(b, now) викликається на кожен фронт. Подію приймаємо, лише якщо з попередньої
   ПРИЙНЯТОЇ минуло >= debounce_ms (перша подія приймається завжди — для цього є has_accepted).
   Прийнята подія: count++, last_accepted_ms = now, flag = true.
   button_take_event(b) — «головний цикл»: якщо flag — скидає його і повертає true, інакше false. */
typedef struct {
    uint32_t debounce_ms;
    uint32_t last_accepted_ms;
    bool has_accepted;
    uint32_t count;
    bool flag;
} ButtonIsr;

static void button_on_edge(ButtonIsr *b, uint32_t now_ms)
{
    if (!b->has_accepted || now_ms - b->last_accepted_ms >= b->debounce_ms) {
        b->has_accepted = true;
        b->last_accepted_ms = now_ms;
        b->count++;
        b->flag = true;
    }
}

static bool button_take_event(ButtonIsr *b)
{
    if (b->flag) {
        b->flag = false;
        return true;
    }
    return false;
}

/* Вправа 6 (★★): яке переривання NVIC обслуговує лінію EXTI для піна номер pin (0..15)?
   У STM32F4: лінії 0..4 мають окремі вектори "EXTI0_IRQn".."EXTI4_IRQn",
   5..9 — спільний "EXTI9_5_IRQn", 10..15 — спільний "EXTI15_10_IRQn". Інше -> "?".
   (Тому для B1 = PC13 ми пишемо обробник EXTI15_10_IRQHandler.) */
static const char *exti_irq_name(int pin)
{
    static const char *const low[5] = {"EXTI0_IRQn", "EXTI1_IRQn", "EXTI2_IRQn", "EXTI3_IRQn", "EXTI4_IRQn"};
    if (pin >= 0 && pin <= 4) {
        return low[pin];
    }
    if (pin >= 5 && pin <= 9) {
        return "EXTI9_5_IRQn";
    }
    if (pin >= 10 && pin <= 15) {
        return "EXTI15_10_IRQn";
    }
    return "?";
}

/* Вправа 7 (★): частота переривань таймера (HAL_TIM_PeriodElapsedCallback):
   f = f_таймера / ((PSC + 1) * (ARR + 1)), у герцах (дробове число). */
static double timer_irq_hz(uint32_t timer_clock_hz, uint32_t psc, uint32_t arr)
{
    return (double)timer_clock_hz / ((double)(psc + 1U) * (double)(arr + 1U));
}

int main(void)
{
    check(elapsed_ms(1000, 1500) == 500, "1: звичайний випадок");
    check(elapsed_ms(4294967000u, 200) == 496, "1: через переповнення HAL_GetTick()");
    check(elapsed_ms(7, 7) == 0, "1: нуль");

    check(is_time_up(0, 1000, 1000), "2: рівно інтервал");
    check(!is_time_up(0, 999, 1000), "2: ще ні");
    check(is_time_up(4294967000u, 800, 1000), "2: інтервал через переповнення — вже так");
    check(!is_time_up(4294967000u, 100, 1000), "2: через переповнення — ще ні");

    Every e = {100, 0};
    check(!every_due(&e, 50), "3: 50 мс — рано");
    check(every_due(&e, 100) && e.last_ms == 100, "3: 100 мс — так, last_ms = 100");
    check(!every_due(&e, 150), "3: 150 мс — ні");
    check(every_due(&e, 230) && e.last_ms == 200, "3: 230 мс — так, last_ms = 200 (без дрейфу)");

    check(count_runs(250, 1000) == 4, "4: 250 мс за 1 с — 4 рази");
    check(count_runs(1000, 999) == 0, "4: за 999 мс період 1 с не настав");
    check(count_runs(3, 10) == 3, "4: період 3 мс за 10 мс");

    ButtonIsr b = {50, 0, false, 0, false};
    check(!button_take_event(&b), "5: подій ще немає");
    button_on_edge(&b, 10);
    button_on_edge(&b, 12);
    button_on_edge(&b, 30);
    check(b.count == 1, "5: дребезг 10/12/30 мс — одна подія");
    check(button_take_event(&b) && !button_take_event(&b), "5: подія забирається рівно один раз");
    button_on_edge(&b, 70);
    check(b.count == 2 && button_take_event(&b), "5: через 60 мс — нова подія");
    ButtonIsr first = {50, 0, false, 0, false};
    button_on_edge(&first, 5);
    check(first.count == 1, "5: перша подія на 5 мс приймається (has_accepted)");

    check(strcmp(exti_irq_name(13), "EXTI15_10_IRQn") == 0, "6: PC13 (кнопка B1) -> EXTI15_10_IRQn");
    check(strcmp(exti_irq_name(0), "EXTI0_IRQn") == 0, "6: пін 0 -> власний вектор");
    check(strcmp(exti_irq_name(7), "EXTI9_5_IRQn") == 0, "6: пін 7 -> EXTI9_5_IRQn");
    check(strcmp(exti_irq_name(16), "?") == 0, "6: пін 16 -> ?");

    check(near(timer_irq_hz(84000000, 8399, 999), 10.0, 1e-9), "7: TIM6 з уроку: 10 Гц");
    check(near(timer_irq_hz(84000000, 83, 999), 1000.0, 1e-9), "7: 1 кГц");
    check(near(timer_irq_hz(84000000, 0, 65535), 1281.7, 0.1), "7: без подільника, ARR максимум");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
