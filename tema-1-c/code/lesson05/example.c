/* Урок 5. Умови: передпольотна перевірка і режими польоту.
   Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example */
#include <stdbool.h>
#include <stdio.h>

/* Режими польоту. enum - це набір іменованих цілих констант (детально - в уроці 9) */
enum FlightMode { MODE_STABILIZE, MODE_LOITER, MODE_RTL, MODE_LAND };

int main(void)
{
    int battery = 45;         /* заряд, % */
    int satellites = 9;       /* кількість супутників GPS */
    bool armed = true;        /* мотори заармлені */
    double altitude = 132.0;  /* висота, м */

    printf("=== Батарея ===\n");
    if (battery >= 50) {
        printf("Заряд %d%%: OK\n", battery);
    } else if (battery >= 20) {
        printf("Заряд %d%%: LOW - час повертатися\n", battery);
    } else {
        printf("Заряд %d%%: CRITICAL - посадка!\n", battery);
    }

    printf("=== Готовність до зльоту ===\n");
    bool gps_ok = satellites >= 6;
    if (armed && gps_ok && battery >= 30) {
        printf("Можна злітати\n");
    } else {
        printf("Зліт заборонено\n");
    }
    if (!gps_ok || battery < 30) {
        printf("Попередження: перевір GPS і батарею\n");
    }

    printf("=== Геозона ===\n");
    const double MAX_ALT = 120.0;
    if (altitude > MAX_ALT) {
        printf("Висота %.1f м перевищує ліміт %.1f м на %.1f м\n", altitude, MAX_ALT, altitude - MAX_ALT);
    }

    printf("=== Режим (switch) ===\n");
    enum FlightMode mode = MODE_RTL;
    switch (mode) {
    case MODE_STABILIZE:
        printf("STABILIZE: ручне керування\n");
        break;
    case MODE_LOITER:
        printf("LOITER: утримання позиції\n");
        break;
    case MODE_RTL:
        printf("RTL: повернення додому\n");
        break;
    case MODE_LAND:
        printf("LAND: посадка\n");
        break;
    }

    printf("=== Тернарний оператор ===\n");
    printf("GPS: %s\n", gps_ok ? "fix" : "немає");
    return 0;
}
