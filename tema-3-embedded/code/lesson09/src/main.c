/*
 * Урок 9. I2C-сканер: шукає всі пристрої на шині I2C1 (D14 = PB9 = SDA, D15 = PB8 = SCL).
 * Підключи один або кілька модулів: VCC -> 3V3, GND -> GND, SDA -> D14, SCL -> D15.
 */
#include "board.h"

#include <stdio.h>

static I2C_HandleTypeDef hi2c1;

static const char *device_name(uint8_t addr)
{
    switch (addr) {
    case 0x0D: return "QMC5883L (магнітометр)";
    case 0x1E: return "HMC5883L (магнітометр)";
    case 0x3C: return "SSD1306 (дисплей)";
    case 0x3D: return "SSD1306 (дисплей, адреса 2)";
    case 0x42: return "u-blox GPS (DDC/I2C)";
    case 0x68: return "MPU-6050 (IMU)";
    case 0x69: return "MPU-6050 (IMU, AD0=1)";
    case 0x76: return "BMP280 (барометр, SDO=GND)";
    case 0x77: return "BMP280 (барометр, SDO=VCC)";
    default:   return "невідомий";
    }
}

static void i2c1_init(void)
{
    GPIO_InitTypeDef gpio = {0};

    __HAL_RCC_GPIOB_CLK_ENABLE();
    __HAL_RCC_I2C1_CLK_ENABLE();

    /* PB8 = SCL, PB9 = SDA: альтернативна функція AF4, ВІДКРИТИЙ СТІК (open-drain) */
    gpio.Pin = GPIO_PIN_8 | GPIO_PIN_9;
    gpio.Mode = GPIO_MODE_AF_OD;
    gpio.Pull = GPIO_PULLUP;          /* слабка внутрішня підтяжка; на модулях зазвичай є свої 4.7–10 кОм */
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF4_I2C1;
    HAL_GPIO_Init(GPIOB, &gpio);

    hi2c1.Instance = I2C1;
    hi2c1.Init.ClockSpeed = 100000;   /* 100 кГц — стандартна швидкість, найнадійніша на макетці */
    hi2c1.Init.DutyCycle = I2C_DUTYCYCLE_2;
    hi2c1.Init.OwnAddress1 = 0;
    hi2c1.Init.AddressingMode = I2C_ADDRESSINGMODE_7BIT;
    hi2c1.Init.DualAddressMode = I2C_DUALADDRESS_DISABLE;
    hi2c1.Init.GeneralCallMode = I2C_GENERALCALL_DISABLE;
    hi2c1.Init.NoStretchMode = I2C_NOSTRETCH_DISABLE;
    if (HAL_I2C_Init(&hi2c1) != HAL_OK) {
        Error_Handler();
    }
}

static void scan_bus(void)
{
    printf("Сканую I2C...\n");
    int found = 0;
    for (uint8_t addr = 1; addr < 127; addr++) {
        /* HAL чекає адресу, ЗСУНУТУ на 1 біт вліво (8-бітний формат): 0x68 -> 0xD0 */
        if (HAL_I2C_IsDeviceReady(&hi2c1, (uint16_t)(addr << 1), 2, 5) == HAL_OK) {
            printf("  0x%02X  %s\n", addr, device_name(addr));
            found++;
        }
    }
    printf("Знайдено пристроїв: %d\n", found);
    if (found == 0) {
        printf("Перевір живлення 3V3, GND, SDA/SCL (не переплутані?)\n");
    }
}

int main(void)
{
    board_init();
    i2c1_init();
    HAL_Delay(500);
    printf("Урок 9: I2C-сканер\n");

    uint32_t last_scan = HAL_GetTick() - 5000U;
    for (;;) {
        if (HAL_GetTick() - last_scan >= 5000U) {
            last_scan = HAL_GetTick();
            scan_bus();
        }
    }
}
