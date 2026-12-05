/*
 * telemetry.c — реалізація протоколу (див. формат у telemetry.h).
 * Твоє завдання — TODO 1..4. Перевір на ПК (без плати):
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
    (void)data;
    (void)len;
    return 0;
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
    (void)m;
    (void)x;
    return 0.0f;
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
    (void)f;
    (void)out;
    return 0;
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
    (void)f;
    (void)out;
    (void)size;
    return 0;
}
