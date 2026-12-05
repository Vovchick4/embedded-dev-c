/*
 * telemetry.c — реалізація протоколу (див. формат у telemetry.h). РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Перевірка на ПК (без плати):
 *   gcc -std=c11 -Wall -Wextra -Iinclude pc_test/test_telemetry.c src/telemetry.c -o test_telemetry -lm
 *   ./test_telemetry
 */
#include "telemetry.h"

#include <stdio.h>

/* TODO 1 (★★): CRC-8, поліном 0x07, початкове значення 0x00.
   Для кожного байта: crc ^= байт; потім 8 разів: якщо старший біт crc = 1 — crc = (crc << 1) ^ 0x07,
   інакше crc = crc << 1 (тип uint8_t сам відкине зайві біти; приведення (uint8_t) — обов'язково).
   Перевірка: tel_crc8("123456789", 9) = 0xF4. */
uint8_t tel_crc8(const uint8_t *data, size_t len)
{
    uint8_t crc = 0x00;
    for (size_t i = 0; i < len; i++) {
        crc ^= data[i];
        for (int bit = 0; bit < 8; bit++) {
            if (crc & 0x80U) {
                crc = (uint8_t)((crc << 1) ^ 0x07U);
            } else {
                crc = (uint8_t)(crc << 1);
            }
        }
    }
    return crc;
}

void ma_init(MovingAverage *m, int size)
{
    if (size < 1) {
        size = 1;
    }
    if (size > MA_MAX_SIZE) {
        size = MA_MAX_SIZE;
    }
    m->size = size;
    ma_reset(m);
}

void ma_reset(MovingAverage *m)
{
    m->index = 0;
    m->count = 0;
    m->sum = 0.0f;
}

/* TODO 2 (★★): ковзне середнє на кільцевому буфері з m->size останніх значень (тема 2).
   ma_add(x) додає значення і повертає середнє з УСІХ наявних (поки їх менше size — з тих, що є).
   Підтримуй суму: відняти найстаріше, коли буфер повний, і додати нове — без циклу по буферу. */
float ma_add(MovingAverage *m, float x)
{
    if (m->count == m->size) {
        m->sum -= m->buf[m->index];     /* викидаємо найстаріше */
    } else {
        m->count++;
    }
    m->buf[m->index] = x;
    m->sum += x;
    m->index = (m->index + 1) % m->size;
    return m->sum / (float)m->count;
}

void tel_put_u16(uint8_t *p, uint16_t v)
{
    p[0] = (uint8_t)(v & 0xFFU);
    p[1] = (uint8_t)(v >> 8);
}

void tel_put_u32(uint8_t *p, uint32_t v)
{
    p[0] = (uint8_t)(v & 0xFFU);
    p[1] = (uint8_t)((v >> 8) & 0xFFU);
    p[2] = (uint8_t)((v >> 16) & 0xFFU);
    p[3] = (uint8_t)((v >> 24) & 0xFFU);
}

/* TODO 3 (★★): запакувати кадр у out за форматом з telemetry.h.
   Знакові поля пиши через приведення: tel_put_u16(p, (uint16_t)f->roll_cdeg).
   НЕ копіюй struct через memcpy: компілятор може вставити «дірки» вирівнювання між полями,
   а порядок байтів на іншій платформі може бути інший.
   Поверни кількість записаних байтів (TEL_FRAME_LEN). */
size_t tel_pack_frame(const TelFrame *f, uint8_t *out)
{
    out[0] = TEL_SYNC1;
    out[1] = TEL_SYNC2;
    out[2] = TEL_PAYLOAD_LEN;
    uint8_t *p = out + 3;
    tel_put_u16(p + 0, f->seq);
    tel_put_u32(p + 2, f->time_ms);
    tel_put_u16(p + 6, (uint16_t)f->roll_cdeg);
    tel_put_u16(p + 8, (uint16_t)f->pitch_cdeg);
    tel_put_u32(p + 10, (uint32_t)f->alt_cm);
    tel_put_u32(p + 14, (uint32_t)f->lat_e7);
    tel_put_u32(p + 18, (uint32_t)f->lon_e7);
    p[22] = f->sats;
    p[23] = f->flags;
    out[3 + TEL_PAYLOAD_LEN] = tel_crc8(out + 2, 1 + TEL_PAYLOAD_LEN);
    return TEL_FRAME_LEN;
}

/* TODO 4 (★★★): сформувати текстовий рядок "TEL,...*HH\n" у out розміром size.
   1) snprintf основної частини (без '*'). Типи на ARM і ПК різні, тому приводь явно:
      (unsigned)f->seq -> %u, (unsigned long)f->time_ms -> %lu, (int)f->roll_cdeg -> %d,
      (long)f->alt_cm -> %ld ...
   2) порахуй tel_crc8 від цієї частини, 3) допиши "*%02X\n".
   Якщо щось не вмістилося (snprintf повернув >= залишку місця) — поверни 0.
   Інакше поверни довжину рядка (без завершального '\0'). */
size_t tel_format_csv(const TelFrame *f, char *out, size_t size)
{
    int n = snprintf(out, size, "TEL,%u,%lu,%d,%d,%ld,%ld,%ld,%u,%u", (unsigned)f->seq,
                     (unsigned long)f->time_ms, (int)f->roll_cdeg, (int)f->pitch_cdeg, (long)f->alt_cm,
                     (long)f->lat_e7, (long)f->lon_e7, (unsigned)f->sats, (unsigned)f->flags);
    if (n < 0 || (size_t)n >= size) {
        return 0;
    }
    uint8_t crc = tel_crc8((const uint8_t *)out, (size_t)n);
    int m = snprintf(out + n, size - (size_t)n, "*%02X\n", (unsigned)crc);
    if (m < 0 || (size_t)m >= size - (size_t)n) {
        return 0;
    }
    return (size_t)(n + m);
}
