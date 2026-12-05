/* Урок 4. Змінні, типи даних, переповнення.
   Збірка: gcc -std=c11 -Wall -Wextra example.c -o example -lm && ./example */
#include <inttypes.h>
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>

#define MAX_ALTITUDE_M 120        /* константа препроцесора: просто заміна тексту */

int main(void)
{
    const int motor_count = 4;    /* const: змінити не можна */
    double altitude = 35.7;       /* висота, м */
    float pack_voltage = 15.4f;   /* напруга батареї, В */
    bool gps_fix = true;          /* є GPS fix? */
    char mode = 'L';              /* режим: L = Loiter */

    printf("=== Змінні ===\n");
    printf("Моторів: %d, висота: %.1f м, ліміт: %d м\n", motor_count, altitude, MAX_ALTITUDE_M);
    printf("Напруга: %.2f В, GPS: %d, режим: %c\n", pack_voltage, gps_fix, mode);

    printf("=== Розміри типів (sizeof, байти) ===\n");
    printf("char=%zu int16_t=%zu int=%zu long long=%zu\n",
           sizeof(char), sizeof(int16_t), sizeof(int), sizeof(long long));
    printf("float=%zu double=%zu bool=%zu\n", sizeof(float), sizeof(double), sizeof(bool));

    printf("=== Діапазони ===\n");
    printf("uint8_t:  0 .. %u\n", (unsigned)UINT8_MAX);
    printf("int16_t:  %d .. %d\n", INT16_MIN, INT16_MAX);
    printf("uint32_t: 0 .. %" PRIu32 "\n", UINT32_MAX);

    printf("=== Переповнення лічильника uint8_t ===\n");
    uint8_t packet_counter = 254;
    for (int i = 0; i < 3; i++) {
        printf("пакет №%u\n", (unsigned)packet_counter);
        packet_counter++;          /* після 255 знову 0 */
    }

    printf("=== Ділення ===\n");
    int total_mah = 5000;
    int minutes = 3;
    printf("5000 / 3 = %d (цілі: остача відкидається)\n", total_mah / minutes);
    printf("5000 %% 3 = %d (остача)\n", total_mah % minutes);
    printf("5000.0 / 3 = %.3f\n", (double)total_mah / minutes);

    printf("=== Точність дробових ===\n");
    float f = 0.1f;
    double d = 0.1;
    printf("float 0.1  = %.20f\n", f);
    printf("double 0.1 = %.20f\n", d);
    printf("0.1 + 0.2 == 0.3? %s\n", (0.1 + 0.2 == 0.3) ? "так" : "ні");

    printf("=== Перетворення типів ===\n");
    double speed = 12.9;
    int speed_int = (int)speed;   /* дробова частина відкидається, не округлюється */
    printf("(int)12.9 = %d\n", speed_int);
    int16_t raw = (int16_t)40000; /* не влазить у int16_t */
    printf("(int16_t)40000 = %d\n", raw);
    return 0;
}
