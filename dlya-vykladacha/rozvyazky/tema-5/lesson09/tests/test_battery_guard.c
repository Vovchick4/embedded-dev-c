// Урок 9. Тести сторожа батареї без плати: напругу дає fake-функція (вказівник на функцію),
// світлодіод — fake_hal.c (підміна при лінкуванні). Вправа 3: заміни TODO-тести.
// РОЗВ'ЯЗОК для викладача
#include "battery_guard.h"
#include "fake_hal.h"
#include "unity.h"

// --- fake АЦП: тест кладе сюди напругу, battery_guard її "вимірює" ---
static uint16_t g_fake_mv = 0;

static uint16_t fake_read_mv(void)
{
    return g_fake_mv;
}

static BatteryGuard guard;

void setUp(void)
{
    fake_hal_reset();
    g_fake_mv = 12600;  // повна 3S
    battery_guard_init(&guard, fake_read_mv, 3);
}

void tearDown(void)
{
}

// Готовий: повна батарея — OK, світлодіод не чіпали.
static void test_full_battery_is_ok(void)
{
    TEST_ASSERT_EQUAL_INT(BATTERY_OK, battery_guard_update(&guard));
    TEST_ASSERT_EQUAL_INT(0, g_fake_led_calls);
}

// Готовий: три виміри поспіль 10.20 В (3.40 В/банку) — LOW і світлодіод увімкнено.
static void test_three_low_samples_give_low(void)
{
    g_fake_mv = 10200;
    battery_guard_update(&guard);
    battery_guard_update(&guard);
    TEST_ASSERT_EQUAL_INT(BATTERY_LOW, battery_guard_update(&guard));
    TEST_ASSERT_TRUE(g_fake_led_on);
}

// Вправа 3а (★). Два низькі виміри — ще OK, світлодіод не викликали (короткі просідання ігноруємо).
static void test_two_low_samples_are_ignored(void)
{
    g_fake_mv = 10200;
    TEST_ASSERT_EQUAL_INT(BATTERY_OK, battery_guard_update(&guard));
    TEST_ASSERT_EQUAL_INT(BATTERY_OK, battery_guard_update(&guard));
    TEST_ASSERT_EQUAL_INT(0, g_fake_led_calls);
}

// Вправа 3б (★★). Просідання переривається: низький, низький, нормальний, низький, низький — ще OK
// (лічильник почався заново). Ще один низький — LOW.
static void test_recovered_sample_restarts_counting(void)
{
    const uint16_t samples[] = {10200, 10200, 12000, 10200, 10200};
    for (int i = 0; i < 5; i++) {
        g_fake_mv = samples[i];
        TEST_ASSERT_EQUAL_INT(BATTERY_OK, battery_guard_update(&guard));
    }
    g_fake_mv = 10200;
    TEST_ASSERT_EQUAL_INT(BATTERY_LOW, battery_guard_update(&guard));
}

// Вправа 3в (★★). Межі: рівно 3500 мВ/банку (10500 для 3S) — ще OK; 3499 (10497) — LOW;
// рівно 3300 (9900) — LOW, а не CRITICAL; 3299 (9897) — CRITICAL. Кожна межа — 3 виміри поспіль
// на НОВОМУ сторожі (battery_guard_init перед кожною перевіркою).
static void test_thresholds_are_exact(void)
{
    const struct {
        uint16_t mv;
        BatteryState expected;
    } cases[] = {{10500, BATTERY_OK}, {10497, BATTERY_LOW}, {9900, BATTERY_LOW}, {9897, BATTERY_CRITICAL}};
    for (int c = 0; c < 4; c++) {
        battery_guard_init(&guard, fake_read_mv, 3);
        g_fake_mv = cases[c].mv;
        BatteryState state = BATTERY_OK;
        for (int i = 0; i < BATTERY_CONFIRM_SAMPLES; i++) {
            state = battery_guard_update(&guard);
        }
        TEST_ASSERT_EQUAL_INT_MESSAGE(cases[c].expected, state, "threshold");
    }
}

// Вправа 3г (★★). LOW не повертається в OK, навіть якщо напруга знову висока (батарея під
// навантаженням "відскакує" — довіряти цьому не можна). А з LOW у CRITICAL — переходить.
static void test_state_never_improves(void)
{
    g_fake_mv = 10200;
    for (int i = 0; i < 3; i++) {
        battery_guard_update(&guard);
    }
    g_fake_mv = 12600;
    for (int i = 0; i < 5; i++) {
        TEST_ASSERT_EQUAL_INT(BATTERY_LOW, battery_guard_update(&guard));
    }
    g_fake_mv = 9600;
    battery_guard_update(&guard);
    battery_guard_update(&guard);
    TEST_ASSERT_EQUAL_INT(BATTERY_CRITICAL, battery_guard_update(&guard));
}

// Вправа 3д (★★★). Помилка конфігурації: cells = 0 або читач NULL -> одразу CRITICAL і світлодіод,
// без ділення на нуль і без виклику через NULL.
static void test_bad_config_is_critical(void)
{
    battery_guard_init(&guard, fake_read_mv, 0);
    TEST_ASSERT_EQUAL_INT(BATTERY_CRITICAL, battery_guard_update(&guard));
    TEST_ASSERT_TRUE(g_fake_led_on);
    fake_hal_reset();
    battery_guard_init(&guard, NULL, 3);
    TEST_ASSERT_EQUAL_INT(BATTERY_CRITICAL, battery_guard_update(&guard));
    TEST_ASSERT_EQUAL_INT(1, g_fake_led_calls);
}

int main(void)
{
    UNITY_BEGIN();
    RUN_TEST(test_full_battery_is_ok);
    RUN_TEST(test_three_low_samples_give_low);
    RUN_TEST(test_two_low_samples_are_ignored);
    RUN_TEST(test_recovered_sample_restarts_counting);
    RUN_TEST(test_thresholds_are_exact);
    RUN_TEST(test_state_never_improves);
    RUN_TEST(test_bad_config_is_critical);
    return UNITY_END();
}
