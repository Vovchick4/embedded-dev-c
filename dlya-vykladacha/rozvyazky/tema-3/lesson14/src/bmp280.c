#include "bmp280.h"

#define I2C_TIMEOUT_MS 10U

static uint16_t u16le(const uint8_t *p)
{
    return (uint16_t)(p[0] | (p[1] << 8));       /* молодший байт першим (little-endian) */
}

void bmp280_parse_calib(const uint8_t raw[24], Bmp280Calib *c)
{
    c->T1 = u16le(&raw[0]);
    c->T2 = (int16_t)u16le(&raw[2]);
    c->T3 = (int16_t)u16le(&raw[4]);
    c->P1 = u16le(&raw[6]);
    c->P2 = (int16_t)u16le(&raw[8]);
    c->P3 = (int16_t)u16le(&raw[10]);
    c->P4 = (int16_t)u16le(&raw[12]);
    c->P5 = (int16_t)u16le(&raw[14]);
    c->P6 = (int16_t)u16le(&raw[16]);
    c->P7 = (int16_t)u16le(&raw[18]);
    c->P8 = (int16_t)u16le(&raw[20]);
    c->P9 = (int16_t)u16le(&raw[22]);
}

/* Температура в сотих °C; t_fine — «тонка» температура, потрібна для тиску.
   Зсуви вліво від'ємних чисел у C — невизначена поведінка, тому замість << пишемо множення. */
int32_t bmp280_compensate_t(const Bmp280Calib *c, int32_t adc_t, int32_t *t_fine)
{
    int32_t var1 = (((adc_t >> 3) - ((int32_t)c->T1 * 2)) * (int32_t)c->T2) >> 11;
    int32_t d = (adc_t >> 4) - (int32_t)c->T1;
    int32_t var2 = (((d * d) >> 12) * (int32_t)c->T3) >> 14;
    *t_fine = var1 + var2;
    return (*t_fine * 5 + 128) >> 8;
}

/* Тиск у Па * 256 (формат Q24.8): для прикладу з даташиту 25767233 / 256 = 100653.25 Па */
uint32_t bmp280_compensate_p(const Bmp280Calib *c, int32_t adc_p, int32_t t_fine)
{
    int64_t var1 = (int64_t)t_fine - 128000;
    int64_t var2 = var1 * var1 * (int64_t)c->P6;
    var2 = var2 + var1 * (int64_t)c->P5 * 131072;              /* << 17 */
    var2 = var2 + (int64_t)c->P4 * 34359738368LL;              /* << 35 */
    var1 = ((var1 * var1 * (int64_t)c->P3) >> 8) + var1 * (int64_t)c->P2 * 4096;   /* << 12 */
    var1 = ((140737488355328LL + var1) * (int64_t)c->P1) >> 33;                     /* 1 << 47 */
    if (var1 == 0) {
        return 0;   /* захист від ділення на нуль */
    }
    int64_t p = 1048576 - adc_p;
    p = ((p * 2147483648LL - var2) * 3125) / var1;            /* << 31 */
    var1 = ((int64_t)c->P9 * (p >> 13) * (p >> 13)) >> 25;
    var2 = ((int64_t)c->P8 * p) >> 19;
    p = ((p + var1 + var2) >> 8) + (int64_t)c->P7 * 16;       /* << 4 */
    return (uint32_t)p;
}

static HAL_StatusTypeDef read_regs(Bmp280 *dev, uint8_t reg, uint8_t *buf, uint16_t len)
{
    return HAL_I2C_Mem_Read(dev->hi2c, dev->addr8, reg, I2C_MEMADD_SIZE_8BIT, buf, len, I2C_TIMEOUT_MS);
}

static HAL_StatusTypeDef write_reg(Bmp280 *dev, uint8_t reg, uint8_t value)
{
    return HAL_I2C_Mem_Write(dev->hi2c, dev->addr8, reg, I2C_MEMADD_SIZE_8BIT, &value, 1, I2C_TIMEOUT_MS);
}

HAL_StatusTypeDef bmp280_init(Bmp280 *dev, I2C_HandleTypeDef *hi2c, uint8_t addr7)
{
    dev->hi2c = hi2c;
    dev->addr8 = (uint16_t)(addr7 << 1);

    uint8_t id = 0;
    HAL_StatusTypeDef st = read_regs(dev, BMP280_REG_ID, &id, 1);
    if (st != HAL_OK) {
        return st;
    }
    if (id != BMP280_CHIP_ID) {
        return HAL_ERROR;     /* 0x60 = BME280 (схожий, але інший чип), 0x55 = BMP180 */
    }
    uint8_t raw[24];
    if ((st = read_regs(dev, BMP280_REG_CALIB, raw, sizeof raw)) != HAL_OK) {
        return st;
    }
    bmp280_parse_calib(raw, &dev->cal);
    /* config: t_sb = 0.5 мс (000), фільтр IIR x16 (100) -> 0b000'100'00 = 0x10 */
    if ((st = write_reg(dev, BMP280_REG_CONFIG, 0x10U)) != HAL_OK) {
        return st;
    }
    /* ctrl_meas: osrs_t = x2 (010), osrs_p = x16 (101), mode = normal (11) -> 0b010'101'11 = 0x57 */
    return write_reg(dev, BMP280_REG_CTRL, 0x57U);
}

HAL_StatusTypeDef bmp280_read(Bmp280 *dev, int32_t *temp_centi, uint32_t *press_q24_8)
{
    uint8_t d[6];
    HAL_StatusTypeDef st = read_regs(dev, BMP280_REG_DATA, d, sizeof d);
    if (st != HAL_OK) {
        return st;
    }
    /* 20-бітні значення: msb << 12 | lsb << 4 | xlsb >> 4 */
    int32_t adc_p = (int32_t)(((uint32_t)d[0] << 12) | ((uint32_t)d[1] << 4) | ((uint32_t)d[2] >> 4));
    int32_t adc_t = (int32_t)(((uint32_t)d[3] << 12) | ((uint32_t)d[4] << 4) | ((uint32_t)d[5] >> 4));
    int32_t t_fine = 0;
    *temp_centi = bmp280_compensate_t(&dev->cal, adc_t, &t_fine);
    *press_q24_8 = bmp280_compensate_p(&dev->cal, adc_p, t_fine);
    return HAL_OK;
}
