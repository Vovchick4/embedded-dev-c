/* main.c - основна програма: монітор батареї і кадр телеметрії. */
#include <stdio.h>

#include "battery.h"
#include "telemetry.h"

int main(void)
{
    const int CELLS = 4;  /* батарея 4S */
    const double voltages[] = {16.8, 15.4, 14.6, 14.0, 13.2};
    const size_t count = sizeof(voltages) / sizeof(voltages[0]);

    printf("Монітор батареї 4S\n");
    for (size_t i = 0; i < count; i++) {
        int percent = battery_percent(voltages[i], CELLS);
        printf("  %.1f В -> %d%% [%s]\n", voltages[i], percent, battery_status(percent));
    }

    TelemetryFrame frame = {120.5, battery_percent(15.4, CELLS), true};
    char line[64];
    format_frame(&frame, line, sizeof(line));
    printf("Кадр телеметрії: \"%s\"\n", line);
    printf("Контрольна сума: %u\n", (unsigned)checksum(line));
    return 0;
}
