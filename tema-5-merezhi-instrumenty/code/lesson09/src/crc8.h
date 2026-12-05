// CRC-8, поліном 0x07, початкове значення 0x00 (тема 3, урок 14). crc8("123456789") = 0xF4.
#ifndef CRC8_H
#define CRC8_H

#include <stddef.h>
#include <stdint.h>

uint8_t crc8(const uint8_t *data, size_t len);

#endif
