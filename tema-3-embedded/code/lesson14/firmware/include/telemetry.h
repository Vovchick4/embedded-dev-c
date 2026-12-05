/*
 * telemetry.h — протокол телеметрії: CRC8, ковзне середнє, бінарний пакет, текстовий CSV-рядок.
 * Модуль НЕ залежить від HAL: той самий telemetry.c збирається і в прошивку, і в тест на ПК:
 *   cd tema-3-embedded/code/lesson14/firmware
 *   gcc -std=c11 -Wall -Wextra -Iinclude pc_test/test_telemetry.c src/telemetry.c -o test_telemetry -lm
 *   ./test_telemetry
 *
 * ---------------- Формат бінарного пакета (28 байтів) ----------------
 * [0] 0xAA  [1] 0x55  [2] LEN = 24  [3..26] корисні дані  [27] CRC8 від байтів [2..26] (LEN + дані)
 * Корисні дані (little-endian — молодший байт першим, як у пам'яті STM32 і x86):
 *   зсув 0  uint16 seq        — номер пакета (за ним приймач бачить втрати)
 *   зсув 2  uint32 time_ms    — HAL_GetTick() у момент формування
 *   зсув 6  int16  roll_cdeg  — крен у сотих градуса (-150 = -1.50°)
 *   зсув 8  int16  pitch_cdeg — тангаж у сотих градуса
 *   зсув 10 int32  alt_cm     — висота від точки старту, см
 *   зсув 14 int32  lat_e7     — широта * 10^7 (50.4501° = 504501000)
 *   зсув 18 int32  lon_e7     — довгота * 10^7
 *   зсув 22 uint8  sats       — кількість супутників
 *   зсув 23 uint8  flags      — біти TEL_FLAG_*
 * Текстовий рядок: "TEL,seq,time_ms,roll_cdeg,pitch_cdeg,alt_cm,lat_e7,lon_e7,sats,flags*HH\n",
 * де HH — CRC8 (дві великі hex-цифри) від усіх символів ДО '*' (від 'T' включно).
 */
#ifndef TELEMETRY_H
#define TELEMETRY_H

#include <stddef.h>
#include <stdint.h>

#define TEL_SYNC1        0xAAU
#define TEL_SYNC2        0x55U
#define TEL_PAYLOAD_LEN  24U
#define TEL_FRAME_LEN    (2U + 1U + TEL_PAYLOAD_LEN + 1U)   /* 28 */

#define TEL_FLAG_IMU_OK  0x01U
#define TEL_FLAG_BARO_OK 0x02U
#define TEL_FLAG_GPS_FIX 0x04U

typedef struct {
    uint16_t seq;
    uint32_t time_ms;
    int16_t roll_cdeg;
    int16_t pitch_cdeg;
    int32_t alt_cm;
    int32_t lat_e7;
    int32_t lon_e7;
    uint8_t sats;
    uint8_t flags;
} TelFrame;

/* CRC-8, поліном 0x07, початкове значення 0x00 («CRC-8/SMBUS»). crc8("123456789") = 0xF4 */
uint8_t tel_crc8(const uint8_t *data, size_t len);

/* Ковзне середнє з size останніх значень (size <= MA_MAX_SIZE) */
#define MA_MAX_SIZE 16
typedef struct {
    float buf[MA_MAX_SIZE];
    int size;
    int index;
    int count;
    float sum;
} MovingAverage;

void ma_init(MovingAverage *m, int size);
void ma_reset(MovingAverage *m);
float ma_add(MovingAverage *m, float x);

/* Запис чисел у буфер little-endian */
void tel_put_u16(uint8_t *p, uint16_t v);
void tel_put_u32(uint8_t *p, uint32_t v);

/* Запакувати кадр у out (місця щонайменше TEL_FRAME_LEN). Повертає TEL_FRAME_LEN */
size_t tel_pack_frame(const TelFrame *f, uint8_t *out);
/* Текстовий рядок "TEL,...*HH\n" у out розміром size. Повертає довжину або 0, якщо не вмістилося */
size_t tel_format_csv(const TelFrame *f, char *out, size_t size);

#endif /* TELEMETRY_H */
