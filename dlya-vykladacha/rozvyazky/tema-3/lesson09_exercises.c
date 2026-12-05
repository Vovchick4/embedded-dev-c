/*
 * Тема 3, урок 9. Вправи: адреси I2C, команди SPI, порядок байтів, кадр UART, збирач рядків, подільник SPI.
 * РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static int g_failed = 0;

static void check(bool ok, const char *name)
{
    if (ok) {
        printf("[OK]   %s\n", name);
    } else {
        printf("[FAIL] %s\n", name);
        g_failed++;
    }
}

/* Вправа 1 (★): I2C-адреса 7-бітна (0x68), але на дроті перший байт = адреса << 1 | біт R/W
   (1 = читання). Саме тому в HAL_I2C_Mem_Read передають (0x68 << 1). */
static uint8_t i2c_address_byte(uint8_t addr7, bool read)
{
    return (uint8_t)((addr7 << 1) | (read ? 1U : 0U));
}

/* Вправа 2 (★): у SPI-датчиків (BMP280, MPU-9250...) біт 7 адреси регістра означає «читання» (1)
   або «запис» (0). Сформуй перший байт команди. */
static uint8_t spi_command(uint8_t reg, bool read)
{
    return read ? (uint8_t)(reg | 0x80U) : (uint8_t)(reg & 0x7FU);
}

/* Вправа 3 (★★): MPU-6050 віддає 16-бітні значення двома байтами: спочатку старший (high),
   потім молодший (low) — «big-endian». Число знакове (int16_t). */
static int16_t from_big_endian(uint8_t high, uint8_t low)
{
    return (int16_t)((high << 8) | low);
}

/* Вправа 4 (★★): кадр UART 8N1: 1 стартовий біт (0), 8 бітів даних МОЛОДШИМ БІТОМ ВПЕРЕД,
   1 стоповий (1). Заповни bits[10] рівнями лінії по черзі — так кадр виглядає в PulseView. */
static void uart_frame(uint8_t byte, int bits[10])
{
    bits[0] = 0;
    for (int i = 0; i < 8; i++) {
        bits[1 + i] = (byte >> i) & 1;
    }
    bits[9] = 1;
}

/* Вправа 5 (★★★): збирач рядків з UART. Байти приходять по одному (з HAL_UART_RxCpltCallback).
   line_feed(a, c) додає символ у buf; '\r' ігнорує; на '\n' — рядок готовий: скопіювати його в line
   (з '\0'), очистити buf і повернути true. Якщо в buf уже max_len символів, а '\n' ще немає —
   це сміття: очистити buf, overflow = true і skipping = true — пропускати всі символи до найближчого
   '\n' (хвіст зіпсованого рядка теж сміття). На '\n' в режимі skipping — skipping = false, рядок
   не повертати. Порожній рядок (одразу '\n') — не повертати. max_len <= LINE_CAP - 1. */
#define LINE_CAP 32
typedef struct {
    size_t max_len;
    char buf[LINE_CAP];
    size_t len;
    char line[LINE_CAP];
    bool overflow;
    bool skipping;
} LineAssembler;

static bool line_feed(LineAssembler *a, char c)
{
    if (c == '\r') {
        return false;
    }
    if (a->skipping) {
        if (c == '\n') {
            a->skipping = false;
        }
        return false;
    }
    if (c == '\n') {
        if (a->len == 0) {
            return false;
        }
        memcpy(a->line, a->buf, a->len);
        a->line[a->len] = '\0';
        a->len = 0;
        return true;
    }
    if (a->len >= a->max_len) {
        a->len = 0;
        a->overflow = true;
        a->skipping = true;
        return false;
    }
    a->buf[a->len++] = c;
    return false;
}

/* Вправа 6 (★★): SPI_BAUDRATEPRESCALER у HAL — це подільник 2, 4, 8, ... 256 від частоти шини
   (SPI1 сидить на APB2 = 84 МГц). Знайди НАЙМЕНШИЙ подільник, при якому f_шини / подільник <= max_hz
   (тобто найшвидший дозволений датчиком). Якщо навіть 256 замало — поверни 0. */
static uint32_t spi_prescaler(uint32_t pclk_hz, uint32_t max_hz)
{
    for (uint32_t div = 2U; div <= 256U; div *= 2U) {
        if (pclk_hz / div <= max_hz) {
            return div;
        }
    }
    return 0;
}

int main(void)
{
    check(i2c_address_byte(0x68, false) == 0xD0, "1: MPU-6050 запис = 0xD0");
    check(i2c_address_byte(0x68, true) == 0xD1, "1: MPU-6050 читання = 0xD1");
    check(i2c_address_byte(0x76, false) == 0xEC, "1: BMP280 запис = 0xEC");

    check(spi_command(0xD0, true) == 0xD0, "2: 0xD0 вже має біт 7 — читання 0xD0");
    check(spi_command(0x75, true) == 0xF5, "2: WHO_AM_I 0x75, читання = 0xF5");
    check(spi_command(0xF4, false) == 0x74, "2: запис у 0xF4 = 0x74");

    check(from_big_endian(0x01, 0x00) == 256, "3: 0x0100 = 256");
    check(from_big_endian(0xFF, 0xFE) == -2, "3: 0xFFFE = -2");
    check(from_big_endian(0x40, 0x00) == 16384, "3: 16384 = 1 g при діапазоні ±2 g");
    check(from_big_endian(0x80, 0x00) == -32768, "3: мінімальне значення");

    int bits[10];
    const int want_a[10] = {0, 1, 0, 0, 0, 0, 0, 1, 0, 1};
    uart_frame(0x41, bits);
    check(memcmp(bits, want_a, sizeof bits) == 0, "4: 'A' = 0x41");
    const int want_0[10] = {0, 0, 0, 0, 0, 0, 0, 0, 0, 1};
    uart_frame(0x00, bits);
    check(memcmp(bits, want_0, sizeof bits) == 0, "4: 0x00");
    uart_frame(0xFF, bits);
    check(bits[0] == 0 && bits[9] == 1 && bits[5] == 1, "4: старт 0, стоп 1");

    LineAssembler a = {16, {0}, 0, {0}, false, false};
    int ready = 0;
    char last[LINE_CAP] = "";
    const char *in = "$GNGGA,1\r\n\n$GNRMC,2\r\n";
    for (const char *p = in; *p != '\0'; p++) {
        if (line_feed(&a, *p)) {
            ready++;
            strcpy(last, a.line);
        }
    }
    check(ready == 2, "5: два рядки (порожній пропущено)");
    check(strcmp(last, "$GNRMC,2") == 0, "5: без \\r і \\n");
    check(!a.overflow, "5: переповнення не було");
    LineAssembler b = {4, {0}, 0, {0}, false, false};
    int got = 0;
    for (const char *p = "123456\nok\n"; *p != '\0'; p++) {
        if (line_feed(&b, *p)) {
            got++;
            strcpy(last, b.line);
        }
    }
    check(b.overflow, "5: довгий рядок -> overflow");
    check(got == 1 && strcmp(last, "ok") == 0, "5: хвіст '56' викинуто, наступний рядок 'ok' прийнято");

    check(spi_prescaler(84000000, 10000000) == 16, "6: BMP280 до 10 МГц: 84/16 = 5.25 МГц");
    check(spi_prescaler(84000000, 1000000) == 128, "6: до 1 МГц: 84/128 = 656 кГц");
    check(spi_prescaler(84000000, 50000000) == 2, "6: швидкий датчик — мінімальний подільник 2");
    check(spi_prescaler(84000000, 100000) == 0, "6: 100 кГц недосяжно навіть з 256 -> 0");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
