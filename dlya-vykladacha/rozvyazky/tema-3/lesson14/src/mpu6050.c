#include "mpu6050.h"

#define I2C_TIMEOUT_MS 10U

static HAL_StatusTypeDef write_reg(I2C_HandleTypeDef *hi2c, uint8_t reg, uint8_t value)
{
    /* HAL_I2C_Mem_Write: START, адреса+W, номер регістра, дані, STOP. Адреса — зсунута << 1 */
    return HAL_I2C_Mem_Write(hi2c, MPU6050_ADDR << 1, reg, I2C_MEMADD_SIZE_8BIT,
                             &value, 1, I2C_TIMEOUT_MS);
}

HAL_StatusTypeDef mpu6050_init(I2C_HandleTypeDef *hi2c, uint8_t *who_am_i)
{
    uint8_t id = 0;
    HAL_StatusTypeDef st = HAL_I2C_Mem_Read(hi2c, MPU6050_ADDR << 1, MPU6050_REG_WHO_AM_I,
                                            I2C_MEMADD_SIZE_8BIT, &id, 1, I2C_TIMEOUT_MS);
    if (who_am_i != NULL) {
        *who_am_i = id;
    }
    if (st != HAL_OK) {
        return st;
    }
    if (id != 0x68U) {
        return HAL_ERROR;   /* інший чип (MPU-6500 = 0x70, підробка...) — регістри можуть відрізнятися */
    }
    /* Після ввімкнення MPU-6050 «спить» (біт SLEEP = 1). Пишемо 0x01: прокинутись, такт від гіроскопа X */
    if ((st = write_reg(hi2c, MPU6050_REG_PWR_MGMT1, 0x01U)) != HAL_OK) {
        return st;
    }
    HAL_Delay(10);
    if ((st = write_reg(hi2c, MPU6050_REG_CONFIG, 0x03U)) != HAL_OK) {      /* цифровий ФНЧ ~44 Гц */
        return st;
    }
    if ((st = write_reg(hi2c, MPU6050_REG_SMPLRT, 0x09U)) != HAL_OK) {      /* 1 кГц / (1 + 9) = 100 Гц */
        return st;
    }
    if ((st = write_reg(hi2c, MPU6050_REG_GYRO_CFG, 0x00U)) != HAL_OK) {    /* ±250 °/с */
        return st;
    }
    return write_reg(hi2c, MPU6050_REG_ACCEL_CFG, 0x00U);                   /* ±2 g */
}

void mpu6050_parse(const uint8_t buf[14], Mpu6050Raw *out)
{
    /* Кожне значення — 2 байти, СТАРШИЙ першим (big-endian) */
    out->ax = (int16_t)((buf[0] << 8) | buf[1]);
    out->ay = (int16_t)((buf[2] << 8) | buf[3]);
    out->az = (int16_t)((buf[4] << 8) | buf[5]);
    out->temp = (int16_t)((buf[6] << 8) | buf[7]);
    out->gx = (int16_t)((buf[8] << 8) | buf[9]);
    out->gy = (int16_t)((buf[10] << 8) | buf[11]);
    out->gz = (int16_t)((buf[12] << 8) | buf[13]);
}

HAL_StatusTypeDef mpu6050_read(I2C_HandleTypeDef *hi2c, Mpu6050Raw *out)
{
    uint8_t buf[14];
    HAL_StatusTypeDef st = HAL_I2C_Mem_Read(hi2c, MPU6050_ADDR << 1, MPU6050_REG_ACCEL_X_H,
                                            I2C_MEMADD_SIZE_8BIT, buf, sizeof buf, I2C_TIMEOUT_MS);
    if (st == HAL_OK) {
        mpu6050_parse(buf, out);
    }
    return st;
}
