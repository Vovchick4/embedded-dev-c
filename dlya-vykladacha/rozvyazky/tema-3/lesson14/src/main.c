/*
 * Урок 14. Міні-проєкт: телеметрійний модуль. Nucleo-F446RE + MPU-6050 + BMP280 + GPS NEO-M8N.
 * Датчики -> фільтр (ковзне середнє) -> пакет (CSV або бінарний з CRC8) -> USART1 -> CP2102 -> ПК.
 *
 * Схема:
 *   MPU-6050, BMP280: VCC -> 3V3, GND -> GND, SDA -> D14 (PB9), SCL -> D15 (PB8)
 *   GPS NEO-M8N (UART4, 9600): GPS TX -> A1 (PA1), GPS RX -> A0 (PA0), VCC -> 3V3, GND -> GND
 *   CP2102 (USART1, 115200): CP2102 RXD <- D8 (PA9, TX Nucleo), CP2102 TXD -> D2 (PA10), GND -> GND
 *   USART2 (USB через ST-LINK) — службовий лог раз на секунду (printf).
 * Код неблокуючий: жодного HAL_Delay у головному циклі. Watchdog ~2 с.
 *
 * Спершу виконай TODO в src/telemetry.c і перевір їх на ПК (pc_test/), потім ший плату.
 */
#include "board.h"
#include "bmp280.h"
#include "links.h"
#include "mpu6050.h"
#include "nmea.h"
#include "telemetry.h"

#include <math.h>
#include <stdbool.h>
#include <stdio.h>

/* ---------- Налаштування ---------- */
#define USE_BINARY           0        /* 0 — текст CSV (видно в будь-якому терміналі), 1 — бінарний пакет */
#define TELEMETRY_BAUD       115200U
#define GPS_BAUD             9600U
#define IMU_PERIOD_MS        10U      /* 100 Гц */
#define BARO_PERIOD_MS       50U      /* 20 Гц */
#define TELEMETRY_PERIOD_MS  100U     /* 10 Гц */
#define STATUS_PERIOD_MS     1000U
#define REINIT_PERIOD_MS     2000U
#define RAD_TO_DEG           57.2957795f

typedef struct {
    uint32_t period_ms;
    uint32_t last_ms;
} Every;

static bool every_due(Every *e, uint32_t now)
{
    if (now - e->last_ms >= e->period_ms) {
        e->last_ms = now;
        return true;
    }
    return false;
}

/* ---------- Стан модуля ---------- */
typedef struct {
    bool imu_ok;
    bool baro_ok;
    bool have_p0;
    float p0_pa;                 /* тиск у точці старту — «нуль» висоти */
    float roll_deg, pitch_deg, alt_m;
    MovingAverage roll_avg, pitch_avg, alt_avg;
    Bmp280 bmp;
    GpsFix gps;
    NmeaLine nmea;
    uint16_t seq;
    uint32_t last_reinit_ms;
} Module;

static IWDG_HandleTypeDef hiwdg;

/* float -> ціле з округленням і обмеженням (щоб 400.00° не «перекинулось» в int16) */
static int16_t to_centi16(float value)
{
    float c = value * 100.0f;
    if (c > 32767.0f) {
        c = 32767.0f;
    }
    if (c < -32768.0f) {
        c = -32768.0f;
    }
    return (int16_t)(c >= 0.0f ? c + 0.5f : c - 0.5f);
}

static int32_t round_i32(float value)
{
    return (int32_t)(value >= 0.0f ? value + 0.5f : value - 0.5f);
}

static bool pressure_plausible(float pa)
{
    return pa > 30000.0f && pa < 110000.0f;   /* NaN сюди теж не пройде */
}

static void init_sensors(Module *m)
{
    m->last_reinit_ms = HAL_GetTick();
    if (!m->imu_ok || !m->baro_ok) {
        i2c1_recover();
    }
    if (!m->imu_ok) {
        m->imu_ok = (mpu6050_init(&hi2c1, NULL) == HAL_OK);
        ma_reset(&m->roll_avg);
        ma_reset(&m->pitch_avg);
    }
    if (!m->baro_ok) {
        m->baro_ok = (bmp280_init(&m->bmp, &hi2c1, BMP280_ADDR_LOW) == HAL_OK);
        ma_reset(&m->alt_avg);
    }
}

static void read_imu(Module *m)
{
    Mpu6050Raw r;
    if (mpu6050_read(&hi2c1, &r) != HAL_OK) {
        m->imu_ok = false;
        return;
    }
    float ax = r.ax / MPU6050_ACCEL_LSB_PER_G;
    float ay = r.ay / MPU6050_ACCEL_LSB_PER_G;
    float az = r.az / MPU6050_ACCEL_LSB_PER_G;
    float g = sqrtf(ax * ax + ay * ay + az * az);
    if (!(g > 0.1f && g < 4.0f)) {      /* нулі або сміття з шини — датчик відвалився */
        m->imu_ok = false;
        return;
    }
    m->roll_deg = ma_add(&m->roll_avg, atan2f(ay, az) * RAD_TO_DEG);
    m->pitch_deg = ma_add(&m->pitch_avg, atan2f(-ax, sqrtf(ay * ay + az * az)) * RAD_TO_DEG);
}

static void read_baro(Module *m)
{
    int32_t t;
    uint32_t p_q8;
    if (bmp280_read(&m->bmp, &t, &p_q8) != HAL_OK) {
        m->baro_ok = false;
        return;
    }
    float p = (float)p_q8 / 256.0f;
    if (!pressure_plausible(p)) {
        m->baro_ok = false;
        return;
    }
    if (!m->have_p0) {
        /* «нуль» висоти — тиск при ПЕРШОМУ вдалому вимірюванні; після відновлення датчика
           опору не змінюємо, інакше висота «стрибне» в 0 */
        m->p0_pa = p;
        m->have_p0 = true;
    }
    m->alt_m = ma_add(&m->alt_avg, 44330.0f * (1.0f - powf(p / m->p0_pa, 1.0f / 5.255f)));
}

static void poll_gps(Module *m)
{
    uint8_t b;
    while (ringbuf_pop(&g_gps_rx, &b)) {
        if (nmea_line_feed(&m->nmea, (char)b)) {
            nmea_parse(m->nmea.buf, &m->gps);
        }
    }
}

static TelFrame build_frame(Module *m)
{
    TelFrame f;
    bool fix = m->gps.rmc_valid;
    f.seq = m->seq++;
    f.time_ms = HAL_GetTick();
    f.roll_cdeg = m->imu_ok ? to_centi16(m->roll_deg) : 0;
    f.pitch_cdeg = m->imu_ok ? to_centi16(m->pitch_deg) : 0;
    f.alt_cm = m->baro_ok ? round_i32(m->alt_m * 100.0f) : 0;
    f.lat_e7 = fix ? m->gps.lat_e7 : 0;
    f.lon_e7 = fix ? m->gps.lon_e7 : 0;
    f.sats = m->gps.sats;
    f.flags = (uint8_t)((m->imu_ok ? TEL_FLAG_IMU_OK : 0U) | (m->baro_ok ? TEL_FLAG_BARO_OK : 0U) |
                        (fix ? TEL_FLAG_GPS_FIX : 0U));
    return f;
}

static void send_telemetry(Module *m)
{
    TelFrame f = build_frame(m);
#if USE_BINARY
    static uint8_t packet[TEL_FRAME_LEN];
    size_t n = tel_pack_frame(&f, packet);
    if (n > 0) {
        telemetry_send(packet, (uint16_t)n);
    }
#else
    static char line[96];
    size_t n = tel_format_csv(&f, line, sizeof line);
    if (n > 0) {
        telemetry_send((const uint8_t *)line, (uint16_t)n);
    }
#endif
}

static void print_status(const Module *m)
{
    printf("[%lu] IMU:%s BARO:%s GPS: sats=%u fix=%s lost=%lu | roll=%d pitch=%d alt_cm=%ld\n",
           (unsigned long)HAL_GetTick(), m->imu_ok ? "OK" : "--", m->baro_ok ? "OK" : "--",
           (unsigned)m->gps.sats, m->gps.rmc_valid ? "yes" : "no", (unsigned long)g_gps_rx.dropped,
           (int)to_centi16(m->roll_deg), (int)to_centi16(m->pitch_deg), (long)round_i32(m->alt_m * 100.0f));
    /* LD2: горить постійно — є GPS-фікс; блимає — фіксу немає */
    if (m->gps.rmc_valid) {
        HAL_GPIO_WritePin(LED_PORT, LED_PIN, GPIO_PIN_SET);
    } else {
        HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
    }
}

static void led_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOA_CLK_ENABLE();
    gpio.Pin = LED_PIN;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    HAL_GPIO_Init(LED_PORT, &gpio);
}

static void watchdog_init(void)
{
    hiwdg.Instance = IWDG;
    hiwdg.Init.Prescaler = IWDG_PRESCALER_32;   /* ~32 кГц / 32 = ~1 кГц */
    hiwdg.Init.Reload = 2000U;                  /* ~2 с */
    if (HAL_IWDG_Init(&hiwdg) != HAL_OK) {
        Error_Handler();
    }
}

int main(void)
{
    static Module m;   /* static — щоб велика структура жила в .bss, а не на стеку main */

    board_init();
    led_init();
    links_init(TELEMETRY_BAUD, GPS_BAUD);

    if (__HAL_RCC_GET_FLAG(RCC_FLAG_IWDGRST)) {
        printf("УВАГА: перезапуск через watchdog\n");
    }
    __HAL_RCC_CLEAR_RESET_FLAGS();

    ma_init(&m.roll_avg, 8);
    ma_init(&m.pitch_avg, 8);
    ma_init(&m.alt_avg, 4);
    nmea_line_init(&m.nmea);
    HAL_Delay(100);              /* датчикам — час прокинутися після подачі живлення */
    init_sensors(&m);
    printf("Телеметрія: %s, IMU %s, BARO %s\n", USE_BINARY ? "бінарний пакет" : "текст CSV",
           m.imu_ok ? "OK" : "немає", m.baro_ok ? "OK" : "немає");

    __HAL_DBGMCU_FREEZE_IWDG();
    watchdog_init();

    uint32_t t0 = HAL_GetTick();
    Every imu_timer = {IMU_PERIOD_MS, t0};
    Every baro_timer = {BARO_PERIOD_MS, t0};
    Every tel_timer = {TELEMETRY_PERIOD_MS, t0};
    Every status_timer = {STATUS_PERIOD_MS, t0};

    for (;;) {
        uint32_t now = HAL_GetTick();
        poll_gps(&m);                                 /* байти GPS уже в кільцевому буфері */
        if (m.imu_ok && every_due(&imu_timer, now)) {
            read_imu(&m);
        }
        if (m.baro_ok && every_due(&baro_timer, now)) {
            read_baro(&m);
        }
        if (every_due(&tel_timer, now)) {
            send_telemetry(&m);
        }
        if (every_due(&status_timer, now)) {
            print_status(&m);
        }
        if ((!m.imu_ok || !m.baro_ok) && now - m.last_reinit_ms >= REINIT_PERIOD_MS) {
            init_sensors(&m);                         /* пробуємо «оживити» датчик, що відвалився */
        }
        HAL_IWDG_Refresh(&hiwdg);
    }
}
