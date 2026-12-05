#include "ring_buffer.h"

void ring_buffer_init(RingBuffer *rb)
{
    rb->head = 0;
    rb->tail = 0;
    rb->count = 0;
}

bool ring_buffer_push(RingBuffer *rb, uint8_t byte)
{
    if (rb->count == RING_BUFFER_CAPACITY) {
        return false;
    }
    rb->data[rb->head] = byte;
    rb->head = (rb->head + 1) % RING_BUFFER_CAPACITY;
    rb->count++;
    return true;
}

bool ring_buffer_pop(RingBuffer *rb, uint8_t *byte)
{
    if (rb->count == 0) {
        return false;
    }
    *byte = rb->data[rb->tail];
    rb->tail = (rb->tail + 1) % RING_BUFFER_CAPACITY;
    rb->count--;
    return true;
}

size_t ring_buffer_count(const RingBuffer *rb)
{
    return rb->count;
}

bool ring_buffer_is_empty(const RingBuffer *rb)
{
    return rb->count == 0;
}

bool ring_buffer_is_full(const RingBuffer *rb)
{
    return rb->count == RING_BUFFER_CAPACITY;
}
