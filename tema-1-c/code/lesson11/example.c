/* Урок 11. Обробка помилок: коди повернення, errno, assert; навмисний баг для gdb і ASan.
   Збірка: gcc -std=c11 -Wall -Wextra -g example.c -o example && ./example
   З багом: ./example --bug */
#include <assert.h>
#include <errno.h>
#include <limits.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Коди помилок модуля: 0 = успіх, решта - конкретна причина */
typedef enum {
    ERR_OK = 0,
    ERR_EMPTY,        /* порожній рядок */
    ERR_NOT_NUMBER,   /* не число або сміття після числа */
    ERR_RANGE         /* число поза допустимими межами */
} ErrorCode;

static const char *error_text(ErrorCode code)
{
    switch (code) {
    case ERR_OK:
        return "OK";
    case ERR_EMPTY:
        return "порожній рядок";
    case ERR_NOT_NUMBER:
        return "не число";
    case ERR_RANGE:
        return "поза межами";
    }
    return "невідома помилка";
}

/* Розібрати висоту 0..10000 м. Результат - через вказівник, статус - через return. */
static ErrorCode parse_altitude(const char *text, int *out)
{
    if (text[0] == '\0') {
        return ERR_EMPTY;
    }
    char *end = NULL;
    errno = 0;                         /* strtol повідомляє про переповнення через errno */
    long value = strtol(text, &end, 10);
    if (end == text || *end != '\0') {
        return ERR_NOT_NUMBER;
    }
    if (errno == ERANGE || value < 0 || value > 10000) {
        return ERR_RANGE;
    }
    *out = (int)value;
    return ERR_OK;
}

/* assert - для умов, які при правильному коді неможливі */
static int percent_from_mah(int remaining, int capacity)
{
    assert(capacity > 0 && "ємність має бути додатною");
    return remaining * 100 / capacity;
}

/* Функція з НАВМИСНИМ багом: виходить за межі масиву */
static double average_cells_buggy(void)
{
    double cells[4] = {4.10, 4.05, 3.98, 4.02};
    double sum = 0.0;
    for (int i = 0; i <= 4; i++) {   /* БАГ: має бути i < 4 */
        sum += cells[i];
    }
    return sum / 4;
}

int main(int argc, char *argv[])
{
    if (argc > 1 && strcmp(argv[1], "--bug") == 0) {
        printf("Середня напруга: %.4f\n", average_cells_buggy());
        return 0;
    }

    printf("=== Коди повернення ===\n");
    const char *inputs[] = {"120", "12a", "", "99999", "99999999999999999999"};
    for (int i = 0; i < 5; i++) {
        int alt = 0;
        ErrorCode err = parse_altitude(inputs[i], &alt);
        if (err == ERR_OK) {
            printf("\"%s\" -> %d м\n", inputs[i], alt);
        } else {
            printf("\"%s\" -> помилка %d: %s\n", inputs[i], (int)err, error_text(err));
        }
    }

    printf("=== errno і perror ===\n");
    errno = 0;
    long big = strtol("99999999999999999999", NULL, 10);
    printf("strtol: %ld, errno=%d (%s)\n", big, errno, strerror(errno));
    FILE *f = fopen("no_such_log.csv", "r");
    if (f == NULL) {
        fflush(stdout);                /* щоб рядки stdout і stderr не переплутались */
        perror("no_such_log.csv");     /* друкує в stderr текст помилки з errno */
    } else {
        fclose(f);
    }

    printf("=== assert ===\n");
    printf("1100 з 2200 мА·год = %d%%\n", percent_from_mah(1100, 2200));
    printf("Готово\n");
    return 0;
}
