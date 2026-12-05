// Урок 9. Модульні тести кільцевого буфера на Unity — готовий зразок, з якого варто списувати.
#include "ring_buffer.h"
#include "unity.h"

static RingBuffer rb;

// Unity викликає setUp перед КОЖНИМ тестом, tearDown — після. Кожен тест починає з чистого буфера.
void setUp(void)
{
    ring_buffer_init(&rb);
}

void tearDown(void)
{
}

static void test_new_buffer_is_empty(void)
{
    TEST_ASSERT_TRUE(ring_buffer_is_empty(&rb));
    TEST_ASSERT_EQUAL_INT(0, (int)ring_buffer_count(&rb));
}

static void test_pop_from_empty_fails_and_keeps_value(void)
{
    uint8_t byte = 0x42;
    TEST_ASSERT_FALSE(ring_buffer_pop(&rb, &byte));
    TEST_ASSERT_EQUAL_HEX8(0x42, byte);  // вихідний параметр не зіпсовано
}

static void test_bytes_come_out_in_fifo_order(void)
{
    ring_buffer_push(&rb, 0xAA);
    ring_buffer_push(&rb, 0x55);
    ring_buffer_push(&rb, 0x18);
    uint8_t byte = 0;
    TEST_ASSERT_TRUE(ring_buffer_pop(&rb, &byte));
    TEST_ASSERT_EQUAL_HEX8(0xAA, byte);
    TEST_ASSERT_TRUE(ring_buffer_pop(&rb, &byte));
    TEST_ASSERT_EQUAL_HEX8(0x55, byte);
    TEST_ASSERT_EQUAL_INT(1, (int)ring_buffer_count(&rb));
}

static void test_full_buffer_rejects_new_byte(void)
{
    for (int i = 0; i < RING_BUFFER_CAPACITY; i++) {
        TEST_ASSERT_TRUE(ring_buffer_push(&rb, (uint8_t)i));
    }
    TEST_ASSERT_TRUE(ring_buffer_is_full(&rb));
    TEST_ASSERT_FALSE(ring_buffer_push(&rb, 0xFF));
    uint8_t byte = 0xEE;
    TEST_ASSERT_TRUE(ring_buffer_pop(&rb, &byte));
    TEST_ASSERT_EQUAL_HEX8(0x00, byte);  // найстаріший байт не затерто
}

// Граничний випадок: індекси head/tail проходять через кінець масиву і повертаються на початок.
static void test_wraparound_keeps_order(void)
{
    uint8_t byte = 0;
    for (int round = 0; round < 3; round++) {
        for (int i = 0; i < 5; i++) {
            ring_buffer_push(&rb, (uint8_t)(round * 10 + i));
        }
        for (int i = 0; i < 5; i++) {
            TEST_ASSERT_TRUE(ring_buffer_pop(&rb, &byte));
            TEST_ASSERT_EQUAL_UINT8(round * 10 + i, byte);
        }
    }
    TEST_ASSERT_TRUE(ring_buffer_is_empty(&rb));
}

int main(void)
{
    UNITY_BEGIN();
    RUN_TEST(test_new_buffer_is_empty);
    RUN_TEST(test_pop_from_empty_fails_and_keeps_value);
    RUN_TEST(test_bytes_come_out_in_fifo_order);
    RUN_TEST(test_full_buffer_rejects_new_byte);
    RUN_TEST(test_wraparound_keeps_order);
    return UNITY_END();
}
