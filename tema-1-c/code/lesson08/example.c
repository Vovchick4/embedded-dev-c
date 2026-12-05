/* Урок 8. Масиви і рядки: банки батареї, маршрут, рядок телеметрії.
   Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define CELL_COUNT 4

/* Масив у функцію передається як адреса першого елемента, тому розмір - окремим параметром */
double average(const double values[], size_t count)
{
    if (count == 0) {
        return 0.0;
    }
    double sum = 0.0;
    for (size_t i = 0; i < count; i++) {
        sum += values[i];
    }
    return sum / count;
}

int main(void)
{
    printf("=== Масив ===\n");
    double cells[CELL_COUNT] = {4.12, 4.08, 3.71, 4.10};
    for (size_t i = 0; i < CELL_COUNT; i++) {
        printf("банка %zu: %.2f В\n", i + 1, cells[i]);
    }
    printf("середня: %.3f В\n", average(cells, CELL_COUNT));
    printf("sizeof(cells) = %zu байт, елементів: %zu\n", sizeof(cells), sizeof(cells) / sizeof(cells[0]));

    printf("=== Двовимірний масив: маршрут (x, y) ===\n");
    int route[3][2] = {{0, 0}, {100, 0}, {100, 50}};
    for (int i = 0; i < 3; i++) {
        printf("точка %d: x=%d y=%d\n", i, route[i][0], route[i][1]);
    }

    printf("=== Рядки ===\n");
    char callsign[16] = "SKY";             /* решта байтів заповнена '\0' */
    printf("позивний \"%s\", довжина %zu, розмір масиву %zu\n", callsign, strlen(callsign), sizeof(callsign));
    strncat(callsign, "-7", sizeof(callsign) - strlen(callsign) - 1);
    printf("після strncat: %s\n", callsign);
    printf("strcmp(\"SKY-7\") == 0? %s\n", strcmp(callsign, "SKY-7") == 0 ? "так" : "ні");

    printf("=== snprintf: збираємо рядок телеметрії ===\n");
    char line[64];
    int len = snprintf(line, sizeof(line), "ALT=%.1f;BAT=%d;GPS=%d", 120.5, 87, 1);
    printf("%s (%d символів)\n", line, len);

    char small[8];
    len = snprintf(small, sizeof(small), "%s", line);   /* line не влазить у 8 байтів */
    printf("у буфер на 8: \"%s\", а треба було %d символів\n", small, len);

    printf("=== strtol і strtod: рядок -> число ===\n");
    const char *text = "1450 мА·год";
    char *end = NULL;
    long mah = strtol(text, &end, 10);     /* end покаже, де закінчилось число */
    printf("число %ld, далі текст: \"%s\"\n", mah, end);
    double alt = strtod("35.75", NULL);
    printf("висота %.2f м\n", alt);

    printf("=== Символи рядка ===\n");
    const char *nmea = "$GPGGA";
    for (size_t i = 0; nmea[i] != '\0'; i++) {
        printf("[%zu]='%c'(%d) ", i, nmea[i], nmea[i]);
    }
    printf("\n");
    return 0;
}
