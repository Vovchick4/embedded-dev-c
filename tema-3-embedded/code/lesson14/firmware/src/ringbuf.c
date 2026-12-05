#include "ringbuf.h"

void ringbuf_init(RingBuf *rb)
{
    rb->head = 0;
    rb->tail = 0;
    rb->dropped = 0;
}

bool ringbuf_push(RingBuf *rb, uint8_t byte)
{
    uint32_t next = (rb->head + 1U) & RINGBUF_MASK;
    if (next == rb->tail) {          /* повний: новий байт відкидаємо і рахуємо втрату */
        rb->dropped++;
        return false;
    }
    rb->data[rb->head] = byte;
    rb->head = next;                 /* індекс оновлюємо ПІСЛЯ запису даних */
    return true;
}

bool ringbuf_pop(RingBuf *rb, uint8_t *byte)
{
    if (rb->tail == rb->head) {      /* порожній */
        return false;
    }
    *byte = rb->data[rb->tail];
    rb->tail = (rb->tail + 1U) & RINGBUF_MASK;
    return true;
}
