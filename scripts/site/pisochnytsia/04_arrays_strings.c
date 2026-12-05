/* Масиви і рядки: банки батареї, strlen і sizeof, snprintf (тема 1, урок 8) */
#include <stdio.h>
#include <string.h>

#define CELL_COUNT 4

double average(const double values[], size_t count)
{
    double sum = 0.0;
    for (size_t i = 0; i < count; i++) {
        sum += values[i];
    }
    return count ? sum / count : 0.0;
}

int main(void)
{
    double cells[CELL_COUNT] = {4.12, 4.08, 3.71, 4.10};
    printf("середня напруга банки: %.3f В\n", average(cells, CELL_COUNT));
    printf("sizeof(cells) = %zu байт, елементів: %zu\n", sizeof(cells), sizeof(cells) / sizeof(cells[0]));

    char callsign[16] = "SKY";
    printf("\"%s\": strlen = %zu, sizeof = %zu\n", callsign, strlen(callsign), sizeof(callsign));
    strncat(callsign, "-7", sizeof(callsign) - strlen(callsign) - 1);
    printf("після strncat: %s\n", callsign);

    char line[64];
    int len = snprintf(line, sizeof(line), "ALT=%.1f;BAT=%d;GPS=%d", 120.5, 87, 1);
    printf("%s (%d символів)\n", line, len);
    return 0;
}
