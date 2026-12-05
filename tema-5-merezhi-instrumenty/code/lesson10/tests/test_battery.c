// Тести монітора батареї на Unity (урок 9). Код виходу 0 — усе добре; інакше ctest (і CI) покаже червоне.
#include "battery.h"
#include "unity.h"

void setUp(void)
{
}

void tearDown(void)
{
}

static void test_percent_in_range(void)
{
    TEST_ASSERT_EQUAL_INT(100, battery_percent(12600, 3));
    TEST_ASSERT_EQUAL_INT(94, battery_percent(12450, 3));
}

static void test_percent_is_clamped(void)
{
    TEST_ASSERT_EQUAL_INT(0, battery_percent(9000, 3));
    TEST_ASSERT_EQUAL_INT(100, battery_percent(12900, 3));
}

static void test_zero_cells_gives_zero(void)
{
    TEST_ASSERT_EQUAL_INT(0, battery_percent(12000, 0));
}

static void test_voltage_has_two_decimals(void)
{
    char text[16];
    format_voltage(12050, text, sizeof(text));
    TEST_ASSERT_EQUAL_STRING("12.05 V", text);
}

static void test_low_battery_warning(void)
{
    TEST_ASSERT_TRUE(is_low_battery(battery_percent(10200, 3)));
    TEST_ASSERT_FALSE(is_low_battery(battery_percent(10500, 3)));
}

int main(void)
{
    UNITY_BEGIN();
    RUN_TEST(test_percent_in_range);
    RUN_TEST(test_percent_is_clamped);
    RUN_TEST(test_zero_cells_gives_zero);
    RUN_TEST(test_voltage_has_two_decimals);
    RUN_TEST(test_low_battery_warning);
    return UNITY_END();
}
