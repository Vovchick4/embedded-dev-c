/*
 * Тема 3, урок 5. Вправи: частота таймера, PSC/ARR/CCR, сервопривід, безпечний газ ESC.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 * Заміни заглушки з TODO на код, поки не побачиш «Усе зроблено!».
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

/* Вправа 1 (★★): частота, яку отримують таймери STM32F4 від шини APB.
   Правило з Reference Manual: якщо подільник APB == 1, таймер отримує PCLK = HCLK;
   інакше — ПОДВОЄНУ частоту шини: 2 * HCLK / apb_div. apb_div буває 1, 2, 4, 8, 16; інше -> 0.
   Наш випадок: HCLK 84 МГц, APB1 /2 -> PCLK1 = 42 МГц, але TIM2..TIM7 отримують 84 МГц. */
static uint32_t timer_clock_hz(uint32_t hclk_hz, uint32_t apb_div)
{
    /* TODO */
    (void)hclk_hz;
    (void)apb_div;
    return 0;
}

/* Вправа 2 (★★): PSC і ARR для ШІМ з «тіком» 1 мкс (лічильник 1 МГц):
     PSC = timer_clock_hz / 1 000 000 - 1,   ARR = 1 000 000 / pwm_hz - 1.
   Поверни false (і нічого не записуй), якщо pwm_hz == 0, частота таймера не ділиться націло на 1 МГц,
   або ARR не влазить у 16 бітів (TIM3, TIM4: максимум 65535). */
static bool timer_settings(uint32_t timer_clock, uint32_t pwm_hz, uint32_t *psc, uint32_t *arr)
{
    /* TODO */
    (void)timer_clock;
    (void)pwm_hz;
    (void)psc;
    (void)arr;
    return false;
}

/* Вправа 3 (★): заповнення ШІМ у відсотках -> значення регістра порівняння CCR
   (те, що передаємо в __HAL_TIM_SET_COMPARE). CCR = (ARR + 1) * duty / 100.
   duty поза 0..100 обмеж. */
static uint32_t duty_to_ccr(int duty_percent, uint32_t arr)
{
    /* TODO */
    (void)duty_percent;
    (void)arr;
    return 12345;
}

/* Вправа 4 (★★): кут сервоприводу 0..180 -> імпульс min_us..max_us (лінійно, цілочисельно).
   Кут поза 0..180 обмеж. */
static int angle_to_us(int angle, int min_us, int max_us)
{
    /* TODO */
    (void)angle;
    (void)min_us;
    (void)max_us;
    return 0;
}

/* Вправа 5 (★★): зворотна задача — імпульс у мкс -> кут 0..180 (обмеж імпульс до min_us..max_us).
   Якщо max_us <= min_us — поверни 0. */
static int us_to_angle(int us, int min_us, int max_us)
{
    /* TODO */
    (void)us;
    (void)min_us;
    (void)max_us;
    return -1;
}

/* Вправа 6 (★★★): безпечний газ для ESC (імпульс 1000..2000 мкс):
     - якщо armed == false -> завжди 1000 (мотор стоїть), хоч би що просили;
     - відсотки поза 0..100 обмеж; 1000 + percent * 10;
     - результат не більше limit_us (навчальне обмеження стенда). */
static int throttle_to_us(int percent, bool armed, int limit_us)
{
    /* TODO */
    (void)percent;
    (void)armed;
    (void)limit_us;
    return 2000;
}

int main(void)
{
    check(timer_clock_hz(84000000, 2) == 84000000U, "1: APB1 /2 при HCLK 84 МГц -> таймери 84 МГц");
    check(timer_clock_hz(84000000, 1) == 84000000U, "1: APB2 /1 -> 84 МГц");
    check(timer_clock_hz(180000000, 4) == 90000000U, "1: 180 МГц, APB1 /4 -> 90 МГц");
    check(timer_clock_hz(84000000, 3) == 0, "1: подільника 3 не буває -> 0");

    uint32_t psc = 7;
    uint32_t arr = 7;
    check(timer_settings(84000000, 50, &psc, &arr) && psc == 83 && arr == 19999, "2: 84 МГц, сервопривід 50 Гц");
    check(timer_settings(84000000, 1000, &psc, &arr) && psc == 83 && arr == 999, "2: 84 МГц, LED 1 кГц");
    check(timer_settings(90000000, 400, &psc, &arr) && psc == 89 && arr == 2499, "2: 90 МГц, ESC 400 Гц");
    psc = 7;
    check(!timer_settings(84000000, 0, &psc, &arr) && psc == 7, "2: 0 Гц -> false, psc не змінено");
    check(!timer_settings(1500000, 50, &psc, &arr), "2: 1.5 МГц не ділиться на 1 МГц -> false");
    check(!timer_settings(84000000, 10, &psc, &arr), "2: 10 Гц -> ARR 99999 не влазить у 16 бітів");

    check(duty_to_ccr(0, 999) == 0, "3: 0% -> 0");
    check(duty_to_ccr(50, 999) == 500, "3: 50% при ARR 999 -> 500");
    check(duty_to_ccr(100, 999) == 1000, "3: 100% -> 1000 (CCR > ARR = завжди HIGH)");
    check(duty_to_ccr(150, 999) == 1000 && duty_to_ccr(-5, 999) == 0, "3: межі обмежуються");

    check(angle_to_us(0, 1000, 2000) == 1000, "4: 0 градусів -> 1000 мкс");
    check(angle_to_us(90, 1000, 2000) == 1500, "4: 90 градусів -> 1500 мкс (центр)");
    check(angle_to_us(180, 1000, 2000) == 2000, "4: 180 градусів -> 2000 мкс");
    check(angle_to_us(270, 1000, 2000) == 2000, "4: 270 обмежується до 180");
    check(angle_to_us(90, 500, 2400) == 1450, "4: SG90 з діапазоном 500..2400");

    check(us_to_angle(1500, 1000, 2000) == 90, "5: 1500 мкс -> 90");
    check(us_to_angle(900, 1000, 2000) == 0, "5: 900 мкс обмежується до 0");
    check(us_to_angle(1500, 2000, 1000) == 0, "5: неправильні межі -> 0");

    check(throttle_to_us(50, false, 1300) == 1000, "6: не заармлено -> 1000, мотор стоїть");
    check(throttle_to_us(10, true, 1300) == 1100, "6: 10% -> 1100");
    check(throttle_to_us(80, true, 1300) == 1300, "6: 80% обрізається навчальним лімітом 1300");
    check(throttle_to_us(-20, true, 2000) == 1000, "6: від'ємний газ -> 1000");
    check(throttle_to_us(100, true, 2000) == 2000, "6: 100% без ліміту -> 2000");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
