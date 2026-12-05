#include "qmc5883l.h"

#define I2C_TIMEOUT_MS 10U

static HAL_StatusTypeDef write_reg(I2C_HandleTypeDef *hi2c, uint8_t reg, uint8_t value)
{
    return HAL_I2C_Mem_Write(hi2c, QMC5883L_ADDR << 1, reg, I2C_MEMADD_SIZE_8BIT, &value, 1, I2C_TIMEOUT_MS);
}

HAL_StatusTypeDef qmc5883l_init(I2C_HandleTypeDef *hi2c)
{
    HAL_StatusTypeDef st = write_reg(hi2c, QMC5883L_REG_SETRST, 0x01U);
    if (st != HAL_OK) {
        return st;
    }
    /* CTRL1: OSR = 512 (00), RNG = 8 Гс (01), ODR = 200 Гц (11), MODE = неперервний (01) -> 0x1D */
    return write_reg(hi2c, QMC5883L_REG_CTRL1, 0x1DU);
}

HAL_StatusTypeDef qmc5883l_read(I2C_HandleTypeDef *hi2c, Qmc5883lRaw *out)
{
    uint8_t d[6];
    HAL_StatusTypeDef st = HAL_I2C_Mem_Read(hi2c, QMC5883L_ADDR << 1, QMC5883L_REG_DATA,
                                            I2C_MEMADD_SIZE_8BIT, d, sizeof d, I2C_TIMEOUT_MS);
    if (st != HAL_OK) {
        return st;
    }
    /* На відміну від MPU-6050, тут МОЛОДШИЙ байт першим (little-endian) */
    out->x = (int16_t)(d[0] | (d[1] << 8));
    out->y = (int16_t)(d[2] | (d[3] << 8));
    out->z = (int16_t)(d[4] | (d[5] << 8));
    return HAL_OK;
}
