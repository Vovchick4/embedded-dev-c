/*
 * links.h — зовнішні канали телеметрійного модуля:
 *   I2C1   (PB8 = SCL/D15, PB9 = SDA/D14)            — IMU і барометр;
 *   USART1 (PA9 = TX/D8, PA10 = RX/D2), 115200        — телеметрія на ПК через адаптер CP2102;
 *   UART4  (PA0 = TX/A0, PA1 = RX/A1), 9600           — GPS NEO-M8N, прийом по перериванню.
 */
#ifndef LINKS_H
#define LINKS_H

#include "stm32f4xx_hal.h"
#include "ringbuf.h"

extern I2C_HandleTypeDef hi2c1;
extern UART_HandleTypeDef huart1;   /* телеметрія */
extern UART_HandleTypeDef huart4;   /* GPS */
extern RingBuf g_gps_rx;

void links_init(uint32_t telemetry_baud, uint32_t gps_baud);
void i2c1_recover(void);            /* перезапуск I2C1 після обриву дроту */
/* Надіслати буфер у канал телеметрії. Блокує ~6 мс на 70 байтів при 115200 бод */
HAL_StatusTypeDef telemetry_send(const uint8_t *data, uint16_t len);

#endif /* LINKS_H */
