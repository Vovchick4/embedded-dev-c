/*
 * Урок 10. Чотири датчики дрона на власних драйверах (без бібліотек Arduino):
 *   кути з акселерометра MPU-6050, висота з тиску BMP280, курс з магнітометра QMC5883L, GPS NEO-M8N.
 * I2C1 (D14 = SDA, D15 = SCL, живлення 3V3): MPU-6050 (0x68), BMP280 (0x76), QMC5883L (0x0D).
 * GPS на USART1: GPS TX -> D2 (PA10), GPS RX -> D8 (PA9), 9600 бод.
 * Якщо якогось датчика немає — програма працює далі і пише «немає».
 */
#include "board.h"
#include "bmp280.h"
#include "mpu6050.h"
#include "nmea.h"
#include "qmc5883l.h"
#include "sensors_bus.h"

#include <math.h>
#include <stdbool.h>
#include <stdio.h>

#define RAD_TO_DEG           57.2957795f
#define MAG_DECLINATION_DEG  8.0f     /* магнітне схилення для центру України ~ +8° (схід) */

static float altitude_m(float p_pa, float p0_pa)
{
    /* Барометрична формула (міжнародна стандартна атмосфера) */
    return 44330.0f * (1.0f - powf(p_pa / p0_pa, 1.0f / 5.255f));
}

int main(void)
{
    board_init();
    i2c1_init();
    gps_uart_init(9600);
    HAL_Delay(500);
    printf("Урок 10: датчики\n");

    uint8_t who = 0;
    bool has_mpu = (mpu6050_init(&hi2c1, &who) == HAL_OK);
    printf("MPU-6050: %s (WHO_AM_I = 0x%02X)\n", has_mpu ? "є" : "немає", who);

    Bmp280 bmp;
    bool has_bmp = (bmp280_init(&bmp, &hi2c1, BMP280_ADDR_LOW) == HAL_OK);
    float p0 = 101325.0f;
    if (has_bmp) {
        HAL_Delay(100);                     /* перші вимірювання після старту */
        float sum = 0.0f;
        for (int i = 0; i < 10; i++) {      /* середнє з 10 — тиск у точці старту («нуль» висоти) */
            int32_t t;
            uint32_t p;
            bmp280_read(&bmp, &t, &p);
            sum += (float)p / 256.0f;
            HAL_Delay(50);
        }
        p0 = sum / 10.0f;
    }
    printf("BMP280: %s\n", has_bmp ? "є" : "немає");

    bool has_mag = (qmc5883l_init(&hi2c1) == HAL_OK);
    printf("QMC5883L: %s\n", has_mag ? "є" : "немає");

    GpsFix fix = {0};
    NmeaLine line;
    nmea_line_init(&line);
    uint32_t nmea_ok = 0;
    uint32_t nmea_bad = 0;
    uint32_t last_print = HAL_GetTick();

    for (;;) {
        /* 1) Розбираємо все, що GPS накидав у кільцевий буфер */
        uint8_t b;
        while (ringbuf_pop(&g_gps_rx, &b)) {
            if (nmea_line_feed(&line, (char)b)) {
                if (nmea_parse(line.buf, &fix)) {
                    nmea_ok++;
                } else if (!nmea_checksum_ok(line.buf)) {
                    nmea_bad++;
                }
            }
        }

        /* 2) П'ять разів на секунду опитуємо датчики і друкуємо */
        if (HAL_GetTick() - last_print < 200U) {
            continue;
        }
        last_print = HAL_GetTick();

        if (has_mpu) {
            Mpu6050Raw r;
            if (mpu6050_read(&hi2c1, &r) == HAL_OK) {
                float ax = r.ax / MPU6050_ACCEL_LSB_PER_G;
                float ay = r.ay / MPU6050_ACCEL_LSB_PER_G;
                float az = r.az / MPU6050_ACCEL_LSB_PER_G;
                float roll = atan2f(ay, az) * RAD_TO_DEG;
                float pitch = atan2f(-ax, sqrtf(ay * ay + az * az)) * RAD_TO_DEG;
                printf("IMU крен %6.1f тангаж %6.1f gz %6.1f °/с | ", (double)roll, (double)pitch,
                       (double)(r.gz / MPU6050_GYRO_LSB_PER_DPS));
            } else {
                printf("IMU помилка I2C | ");
            }
        }
        if (has_bmp) {
            int32_t t;
            uint32_t p;
            if (bmp280_read(&bmp, &t, &p) == HAL_OK) {
                printf("BARO %.2f °C %.0f Па h=%.2f м | ", (double)(t / 100.0f),
                       (double)(p / 256.0f), (double)altitude_m(p / 256.0f, p0));
            }
        }
        if (has_mag) {
            Qmc5883lRaw m;
            if (qmc5883l_read(&hi2c1, &m) == HAL_OK) {
                float heading = atan2f((float)m.y, (float)m.x) * RAD_TO_DEG + MAG_DECLINATION_DEG;
                if (heading < 0.0f) {
                    heading += 360.0f;
                }
                if (heading >= 360.0f) {
                    heading -= 360.0f;
                }
                printf("MAG курс %5.1f° | ", (double)heading);
            }
        }
        if (fix.rmc_valid) {
            printf("GPS %02u:%02u:%02u %ld %ld супутн. %u h=%ld см\n", fix.hour, fix.minute, fix.second,
                   (long)fix.lat_e7, (long)fix.lon_e7, fix.sats, (long)fix.alt_cm);
        } else {
            printf("GPS немає фіксу (NMEA ok %lu, погана сума %lu, втрачено байтів %lu)\n",
                   (unsigned long)nmea_ok, (unsigned long)nmea_bad, (unsigned long)g_gps_rx.dropped);
        }
    }
}
