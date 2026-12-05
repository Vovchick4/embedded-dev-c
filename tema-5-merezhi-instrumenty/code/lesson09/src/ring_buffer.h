// Кільцевий буфер байтів фіксованого розміру (тема 2, урок 4): сюди обробник переривання UART
// складає прийняті байти, а основний цикл їх забирає. Без malloc — як і належить прошивці.
#ifndef RING_BUFFER_H
#define RING_BUFFER_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

#define RING_BUFFER_CAPACITY 8

typedef struct {
    uint8_t data[RING_BUFFER_CAPACITY];
    size_t head;   // куди писати наступний байт
    size_t tail;   // звідки читати наступний байт
    size_t count;  // скільки байтів зараз у буфері
} RingBuffer;

void ring_buffer_init(RingBuffer *rb);

// Додати байт. Буфер повний — false (байт НЕ записується, старі дані не затираються).
bool ring_buffer_push(RingBuffer *rb, uint8_t byte);

// Забрати найстаріший байт у *byte. Буфер порожній — false, *byte не змінюється.
bool ring_buffer_pop(RingBuffer *rb, uint8_t *byte);

size_t ring_buffer_count(const RingBuffer *rb);
bool ring_buffer_is_empty(const RingBuffer *rb);
bool ring_buffer_is_full(const RingBuffer *rb);

#endif
