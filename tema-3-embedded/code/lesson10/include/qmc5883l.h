/*
 * qmc5883l.h — мінімальний драйвер магнітометра QMC5883L (QST) через HAL I2C.
 * Увага: на модулях «GY-271» стоїть або HMC5883L (адреса 0x1E), або QMC5883L (0x0D) — регістри різні!
 */
#ifndef QMC5883L_H
#define QMC5883L_H

#include "stm32f4xx_hal.h"

#define QMC5883L_ADDR        0x0DU
#define QMC5883L_REG_DATA    0x00U   /* 6 байтів: X LSB, X MSB, Y LSB, Y MSB, Z LSB, Z MSB */
#define QMC5883L_REG_STATUS  0x06U   /* біт 0 = DRDY (нові дані готові) */
#define QMC5883L_REG_CTRL1   0x09U   /* OSR | RNG | ODR | MODE */
#define QMC5883L_REG_SETRST  0x0BU   /* рекомендовано записати 0x01 */
#define QMC5883L_REG_CHIP_ID 0x0DU   /* 0xFF */

typedef struct {
    int16_t x, y, z;
} Qmc5883lRaw;

HAL_StatusTypeDef qmc5883l_init(I2C_HandleTypeDef *hi2c);
HAL_StatusTypeDef qmc5883l_read(I2C_HandleTypeDef *hi2c, Qmc5883lRaw *out);

#endif /* QMC5883L_H */
