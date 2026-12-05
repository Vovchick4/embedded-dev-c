/* Урок 7. Функції: параметри, повернення значення, вказівники, static.
   Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example */
#include <stdbool.h>
#include <stdio.h>

/* Прототип (оголошення): компілятор дізнається про функцію до її визначення */
double cell_voltage(double pack_voltage, int cells);

/* Функція без результату: void */
void print_header(const char *title)
{
    printf("=== %s ===\n", title);
}

/* Обмежити значення діапазоном [low, high] */
int clamp_int(int value, int low, int high)
{
    if (value < low) {
        return low;
    }
    if (value > high) {
        return high;
    }
    return value;
}

/* Передача за значенням: функція отримує КОПІЮ, оригінал не зміниться */
void try_reset(int counter)
{
    counter = 0;
    printf("  всередині try_reset: counter = %d\n", counter);
}

/* Передача через вказівник: функція отримує АДРЕСУ і змінює оригінал */
void reset(int *counter)
{
    *counter = 0;
}

/* Два результати одразу: повертаємо успіх, а значення пишемо за вказівником */
bool percent_from_mah(int remaining, int capacity, int *percent_out)
{
    if (capacity <= 0) {
        return false;          /* помилка: значення за вказівником не чіпаємо */
    }
    *percent_out = remaining * 100 / capacity;
    return true;
}

/* static у функції: змінна живе між викликами і пам'ятає значення */
int next_packet_id(void)
{
    static int id = 0;         /* ініціалізується один раз, при старті програми */
    id++;
    return id;
}

int main(void)
{
    print_header("Повернення значення");
    printf("банка 4S при 16.4 В: %.2f В\n", cell_voltage(16.4, 4));
    printf("clamp_int(1800, 1000, 2000) = %d\n", clamp_int(1800, 1000, 2000));
    printf("clamp_int(2300, 1000, 2000) = %d\n", clamp_int(2300, 1000, 2000));

    print_header("Значення проти вказівника");
    int packets = 42;
    try_reset(packets);
    printf("після try_reset: packets = %d\n", packets);
    reset(&packets);           /* &packets - адреса змінної packets */
    printf("після reset(&packets): packets = %d\n", packets);

    print_header("Код повернення + вихідний параметр");
    int percent = -1;
    if (percent_from_mah(1100, 2200, &percent)) {
        printf("заряд: %d%%\n", percent);
    }
    if (!percent_from_mah(1100, 0, &percent)) {
        printf("помилка: ємність 0, percent лишився %d\n", percent);
    }

    print_header("static у функції");
    for (int i = 0; i < 3; i++) {
        printf("пакет id=%d\n", next_packet_id());
    }
    return 0;
}

/* Визначення функції, оголошеної прототипом угорі */
double cell_voltage(double pack_voltage, int cells)
{
    if (cells <= 0) {
        return 0.0;
    }
    return pack_voltage / cells;
}
