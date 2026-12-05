/* Урок 2. Програма, яка читає аргументи командного рядка.
   Збірка:  gcc -std=c11 -Wall -Wextra example.c -o example
   Запуск:  ./example telemetry.csv --verbose */
#include <stdio.h>
#include <string.h>

/* argc - скільки слів у команді (разом з іменем програми)
   argv - самі ці слова: argv[0] - ім'я програми, argv[1] - перший аргумент і т.д. */
int main(int argc, char *argv[])
{
    printf("Програма запущена як: %s\n", argv[0]);
    printf("Кількість аргументів: %d\n", argc - 1);

    for (int i = 1; i < argc; i++) {
        printf("  аргумент %d: %s\n", i, argv[i]);
    }

    if (argc < 2) {
        printf("Підказка: спробуй ./example telemetry.csv --verbose\n");
        return 1;  /* код повернення 1 = "щось не так" */
    }

    const char *file_name = argv[1];
    printf("Буду читати файл телеметрії: %s\n", file_name);

    /* strcmp повертає 0, якщо рядки однакові (детально - в уроці 8) */
    if (argc >= 3 && strcmp(argv[2], "--verbose") == 0) {
        printf("Режим докладного виводу увімкнено\n");
    }
    return 0;
}
