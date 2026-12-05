/*
 * sensors_bus.h — налаштування шин для датчиків: I2C1 (D14/D15) і USART1 для GPS (D2/D8)
 * з прийомом по перериванню в кільцевий буфер.
 */
#ifndef SENSORS_BUS_H
#define SENSORS_BUS_H

#include "stm32f4xx_hal.h"
#include "ringbuf.h"

extern I2C_HandleTypeDef hi2c1;
extern UART_HandleTypeDef huart1;
extern RingBuf g_gps_rx;          /* сюди переривання USART1 складає байти від GPS */

void i2c1_init(void);             /* PB8 = SCL (D15), PB9 = SDA (D14), 100 кГц */
void gps_uart_init(uint32_t baud);/* PA10 = RX (D2), PA9 = TX (D8), прийом по 1 байту в перериванні */

#endif /* SENSORS_BUS_H */
