/*
 * ringbuf.h — кільцевий буфер байтів (тема 2, урок 4) для прийому UART у перериванні.
 * Один «письменник» (переривання) і один «читач» (головний цикл): індекси змінює кожен лише свій,
 * тому блокувати переривання не треба. Розмір — степінь двійки (маска замість %).
 */
#ifndef RINGBUF_H
#define RINGBUF_H

#include <stdbool.h>
#include <stdint.h>

#define RINGBUF_SIZE 512U                      /* 2^9; при 9600 бод це ~0.5 с даних GPS */
#define RINGBUF_MASK (RINGBUF_SIZE - 1U)

typedef struct {
    uint8_t data[RINGBUF_SIZE];
    volatile uint32_t head;                    /* куди пише переривання */
    volatile uint32_t tail;                    /* звідки читає main */
    volatile uint32_t dropped;                 /* скільки байтів втрачено через переповнення */
} RingBuf;

void ringbuf_init(RingBuf *rb);
bool ringbuf_push(RingBuf *rb, uint8_t byte);  /* викликається з переривання */
bool ringbuf_pop(RingBuf *rb, uint8_t *byte);  /* викликається з main */

#endif /* RINGBUF_H */
