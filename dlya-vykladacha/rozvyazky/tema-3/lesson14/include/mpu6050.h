/*
 * mpu6050.h — мінімальний драйвер IMU MPU-6050 через HAL I2C (без бібліотек).
 * Регістри — з «MPU-6000/MPU-6050 Register Map and Descriptions» (InvenSense).
 */
#ifndef MPU6050_H
#define MPU6050_H

#include "stm32f4xx_hal.h"

#define MPU6050_ADDR          0x68U   /* 7-бітна адреса (AD0 = GND); 0x69, якщо AD0 = VCC */
#define MPU6050_REG_SMPLRT    0x19U
#define MPU6050_REG_CONFIG    0x1AU
#define MPU6050_REG_GYRO_CFG  0x1BU
#define MPU6050_REG_ACCEL_CFG 0x1CU
#define MPU6050_REG_ACCEL_X_H 0x3BU   /* звідси 14 байтів: accel XYZ, temp, gyro XYZ (старший байт першим) */
#define MPU6050_REG_PWR_MGMT1 0x6BU
#define MPU6050_REG_WHO_AM_I  0x75U   /* має повернути 0x68 */

#define MPU6050_ACCEL_LSB_PER_G   16384.0f   /* діапазон ±2 g */
#define MPU6050_GYRO_LSB_PER_DPS  131.0f     /* діапазон ±250 °/с */

typedef struct {
    int16_t ax, ay, az;
    int16_t temp;
    int16_t gx, gy, gz;
} Mpu6050Raw;

/* Перевірити WHO_AM_I, розбудити, налаштувати діапазони. HAL_OK — датчик готовий. */
HAL_StatusTypeDef mpu6050_init(I2C_HandleTypeDef *hi2c, uint8_t *who_am_i);
/* Прочитати 14 байтів одним запитом і розібрати */
HAL_StatusTypeDef mpu6050_read(I2C_HandleTypeDef *hi2c, Mpu6050Raw *out);
/* Чиста функція: 14 байтів big-endian -> структура (тестується на ПК) */
void mpu6050_parse(const uint8_t buf[14], Mpu6050Raw *out);

#endif /* MPU6050_H */
