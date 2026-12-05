// Використання: ./battery_monitor <мілівольти> [банок, за замовчуванням 3]
#include <stdio.h>
#include <stdlib.h>

#include "battery.h"

int main(int argc, char *argv[])
{
    if (argc < 2) {
        fprintf(stderr, "Використання: %s <мілівольти> [банок]\n", argv[0]);
        return 2;
    }
    char *end = NULL;
    const long mv = strtol(argv[1], &end, 10);
    const int cells = argc > 2 ? (int)strtol(argv[2], NULL, 10) : 3;
    if (*end != '\0' || mv < 0 || mv > 65535) {
        fprintf(stderr, "Напруга має бути числом 0..65535 мВ\n");
        return 2;
    }
    const int percent = battery_percent((uint16_t)mv, cells);
    char text[16];
    format_voltage((uint16_t)mv, text, sizeof(text));
    printf("%s, %dS: %d%%%s\n", text, cells, percent, is_low_battery(percent) ? " LOW" : "");
    return 0;
}
