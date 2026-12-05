// Урок 9. Тести CRC-8. Вправа 1: заміни TODO-тести справжніми перевірками.
// РОЗВ'ЯЗОК для викладача
#include <string.h>

#include "crc8.h"
#include "unity.h"

void setUp(void)
{
}

void tearDown(void)
{
}

// Готовий: еталонне значення ("check value") з опису алгоритму CRC-8/SMBUS.
static void test_check_value_123456789(void)
{
    const char *text = "123456789";
    TEST_ASSERT_EQUAL_HEX8(0xF4, crc8((const uint8_t *)text, strlen(text)));
}

// Вправа 1а (★). Порожні дані (len = 0) -> 0x00. Граничний випадок: функція не має читати data.
static void test_empty_data_gives_zero(void)
{
    TEST_ASSERT_EQUAL_HEX8(0x00, crc8(NULL, 0));
}

// Вправа 1б (★). Один байт 0x01 -> 0x07 (сам поліном).
static void test_single_byte(void)
{
    const uint8_t one = 0x01;
    TEST_ASSERT_EQUAL_HEX8(0x07, crc8(&one, 1));
}

// Вправа 1в (★★). CRC ловить перешкоду: зміни в пакеті телеметрії БУДЬ-ЯКИЙ один біт (перебери всі
// біти всіх байтів у циклі) — CRC має щоразу відрізнятися від початкової.
static void test_detects_any_single_bit_flip(void)
{
    uint8_t frame[25] = {24, 0x02, 0x01, 0x40, 0xE2, 0x01, 0x00, 0x6A, 0xFF, 0xE6, 0x00, 0xD2, 0x04,
                         0x00, 0x00, 0x08, 0x13, 0x12, 0x1E, 0x50, 0x80, 0x31, 0x12, 0x0C, 0x07};
    const uint8_t original = crc8(frame, sizeof(frame));
    for (size_t i = 0; i < sizeof(frame); i++) {
        for (int bit = 0; bit < 8; bit++) {
            frame[i] ^= (uint8_t)(1u << bit);
            TEST_ASSERT_NOT_EQUAL(original, crc8(frame, sizeof(frame)));
            frame[i] ^= (uint8_t)(1u << bit);  // повернути як було
        }
    }
}

int main(void)
{
    UNITY_BEGIN();
    RUN_TEST(test_check_value_123456789);
    RUN_TEST(test_empty_data_gives_zero);
    RUN_TEST(test_single_byte);
    RUN_TEST(test_detects_any_single_bit_flip);
    return UNITY_END();
}
