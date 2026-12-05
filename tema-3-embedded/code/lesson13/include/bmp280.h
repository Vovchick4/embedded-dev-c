/*
 * bmp280.h — мінімальний драйвер барометра Bosch BMP280 через HAL I2C.
 * Формули компенсації — цілочисельні, з даташиту Bosch BMP280 (розділ 8.2, «64-bit» для тиску).
 */
#ifndef BMP280_H
#define BMP280_H

#include "stm32f4xx_hal.h"

#define BMP280_ADDR_LOW     0x76U    /* SDO = GND */
#define BMP280_ADDR_HIGH    0x77U    /* SDO = VCC */
#define BMP280_REG_CALIB    0x88U    /* 24 байти калібрувальних коефіцієнтів (little-endian) */
#define BMP280_REG_ID       0xD0U    /* має бути 0x58 */
#define BMP280_REG_RESET    0xE0U    /* запис 0xB6 = програмний скид */
#define BMP280_REG_CTRL     0xF4U    /* osrs_t | osrs_p | mode */
#define BMP280_REG_CONFIG   0xF5U    /* t_sb | filter */
#define BMP280_REG_DATA     0xF7U    /* 6 байтів: press msb, lsb, xlsb, temp msb, lsb, xlsb */
#define BMP280_CHIP_ID      0x58U

typedef struct {
    uint16_t T1;
    int16_t T2, T3;
    uint16_t P1;
    int16_t P2, P3, P4, P5, P6, P7, P8, P9;
} Bmp280Calib;

typedef struct {
    I2C_HandleTypeDef *hi2c;
    uint16_t addr8;          /* адреса у форматі HAL (7-бітна << 1) */
    Bmp280Calib cal;
} Bmp280;

HAL_StatusTypeDef bmp280_init(Bmp280 *dev, I2C_HandleTypeDef *hi2c, uint8_t addr7);
/* temp_centi: соті °C (2508 = 25.08 °C); press_q24_8: Па * 256 */
HAL_StatusTypeDef bmp280_read(Bmp280 *dev, int32_t *temp_centi, uint32_t *press_q24_8);

/* Чисті функції (тестуються на ПК) */
void bmp280_parse_calib(const uint8_t raw[24], Bmp280Calib *c);
int32_t bmp280_compensate_t(const Bmp280Calib *c, int32_t adc_t, int32_t *t_fine);
uint32_t bmp280_compensate_p(const Bmp280Calib *c, int32_t adc_p, int32_t t_fine);

#endif /* BMP280_H */
