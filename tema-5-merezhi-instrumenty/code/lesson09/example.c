// Урок 9. Найпростіший "фреймворк" модульних тестів своїми руками: макрос CHECK з файлом і рядком.
// Тестуємо кільцевий буфер з src/ring_buffer.c.
// Збірка: gcc -std=c11 -Wall -Wextra -Isrc example.c src/ring_buffer.c -o example && ./example
#include <stdbool.h>
#include <stdio.h>

#include "ring_buffer.h"

static int g_checks = 0;
static int g_failed = 0;

// Макрос, а не функція: тільки так можна підставити __FILE__, __LINE__ і текст самої умови (#cond).
#define CHECK(cond)                                                        \
    do {                                                                   \
        g_checks++;                                                        \
        if (!(cond)) {                                                     \
            printf("%s:%d: ПРОВАЛ: %s\n", __FILE__, __LINE__, #cond);      \
            g_failed++;                                                    \
        }                                                                  \
    } while (0)

static void test_new_buffer_is_empty(void)
{
    RingBuffer rb;
    ring_buffer_init(&rb);
    CHECK(ring_buffer_is_empty(&rb));
    CHECK(ring_buffer_count(&rb) == 0);
}

static void test_fifo_order(void)
{
    RingBuffer rb;
    ring_buffer_init(&rb);
    ring_buffer_push(&rb, 0xAA);
    ring_buffer_push(&rb, 0x55);
    uint8_t byte = 0;
    CHECK(ring_buffer_pop(&rb, &byte) && byte == 0xAA);
    CHECK(ring_buffer_pop(&rb, &byte) && byte == 0x55);
}

static void test_full_buffer_rejects_byte(void)
{
    RingBuffer rb;
    ring_buffer_init(&rb);
    for (int i = 0; i < RING_BUFFER_CAPACITY; i++) {
        ring_buffer_push(&rb, (uint8_t)i);
    }
    CHECK(ring_buffer_is_full(&rb));
    CHECK(!ring_buffer_push(&rb, 0xFF));
    CHECK(ring_buffer_count(&rb) == 9);  // навмисна помилка в ТЕСТІ: місткість 8, а не 9
}

int main(void)
{
    test_new_buffer_is_empty();
    test_fifo_order();
    test_full_buffer_rejects_byte();
    printf("Перевірок: %d, провалено: %d\n", g_checks, g_failed);
    return g_failed == 0 ? 0 : 1;
}
