/*
 * Урок 9. SPI: читаємо регістр ідентифікатора BMP280 (0xD0), очікуємо 0x58.
 * Як використати: тимчасово заміни src/main.c цим файлом.
 * Потрібен 6-контактний модуль BMP280 (VCC GND SCL SDA CSB SDO). Схема (SPI1):
 *   VCC -> 3V3, GND -> GND
 *   SCL (SCK)  -> D13 (PA5)   УВАГА: це ж пін LD2 — світлодіод блиматиме під час обміну, це нормально;
 *                             LD2 як звичайний вихід у цій програмі використовувати НЕ можна.
 *   SDA (MOSI) -> D11 (PA7)
 *   SDO (MISO) -> D12 (PA6)
 *   CSB (CS)   -> D10 (PB6)   звичайний GPIO-вихід, керуємо вручну
 * Після того як CSB хоч раз опустили в LOW, BMP280 лишається в режимі SPI до вимкнення живлення.
 */
#include "board.h"

#include <stdio.h>

#define CS_PORT       GPIOB
#define CS_PIN        GPIO_PIN_6
#define REG_CHIP_ID   0xD0U

static SPI_HandleTypeDef hspi1;

static void spi1_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_GPIOB_CLK_ENABLE();
    __HAL_RCC_SPI1_CLK_ENABLE();

    /* PA5 = SCK, PA6 = MISO, PA7 = MOSI — AF5 */
    gpio.Pin = GPIO_PIN_5 | GPIO_PIN_6 | GPIO_PIN_7;
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF5_SPI1;
    HAL_GPIO_Init(GPIOA, &gpio);

    /* CS: вихід, у спокої HIGH (пристрій не вибраний) */
    HAL_GPIO_WritePin(CS_PORT, CS_PIN, GPIO_PIN_SET);
    gpio.Pin = CS_PIN;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    gpio.Alternate = 0;
    HAL_GPIO_Init(CS_PORT, &gpio);

    hspi1.Instance = SPI1;
    hspi1.Init.Mode = SPI_MODE_MASTER;
    hspi1.Init.Direction = SPI_DIRECTION_2LINES;
    hspi1.Init.DataSize = SPI_DATASIZE_8BIT;
    hspi1.Init.CLKPolarity = SPI_POLARITY_LOW;      /* режим 0: CPOL = 0 */
    hspi1.Init.CLKPhase = SPI_PHASE_1EDGE;          /*          CPHA = 0 */
    hspi1.Init.NSS = SPI_NSS_SOFT;                  /* CS керуємо самі */
    hspi1.Init.BaudRatePrescaler = SPI_BAUDRATEPRESCALER_128;  /* 84 МГц / 128 ≈ 656 кГц */
    hspi1.Init.FirstBit = SPI_FIRSTBIT_MSB;
    hspi1.Init.TIMode = SPI_TIMODE_DISABLE;
    hspi1.Init.CRCCalculation = SPI_CRCCALCULATION_DISABLE;
    hspi1.Init.CRCPolynomial = 10;
    if (HAL_SPI_Init(&hspi1) != HAL_OK) {
        Error_Handler();
    }
}

static uint8_t bmp280_read_reg(uint8_t reg)
{
    uint8_t tx[2] = {(uint8_t)(reg | 0x80U), 0x00};   /* біт 7 = 1 — «читання» у BMP280 */
    uint8_t rx[2] = {0, 0};
    HAL_GPIO_WritePin(CS_PORT, CS_PIN, GPIO_PIN_RESET);   /* вибрати пристрій */
    /* SPI — повний дуплекс: поки шлемо 2 байти, одночасно отримуємо 2 байти */
    HAL_SPI_TransmitReceive(&hspi1, tx, rx, 2, 10);
    HAL_GPIO_WritePin(CS_PORT, CS_PIN, GPIO_PIN_SET);     /* звільнити шину */
    return rx[1];   /* rx[0] прийшов, поки ми ще передавали адресу, — сміття */
}

int main(void)
{
    board_init();
    spi1_init();
    HAL_Delay(100);
    for (;;) {
        uint8_t id = bmp280_read_reg(REG_CHIP_ID);
        printf("BMP280 chip id = 0x%02X %s\n", id, id == 0x58U ? "(OK)" : "(очікували 0x58)");
        HAL_Delay(1000);
    }
}
