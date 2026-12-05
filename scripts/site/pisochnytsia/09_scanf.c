/* Введення з клавіатури: scanf читає з поля «Вхідні дані (stdin)» */
// stdin: 4 15.4
#include <stdio.h>

int main(void)
{
    int cells;
    double voltage;
    printf("Скільки банок і яка напруга? ");
    if (scanf("%d %lf", &cells, &voltage) != 2) {
        printf("\nНе вдалося прочитати два числа\n");
        return 1;
    }
    printf("\nБанок: %d, напруга: %.2f В, на банку: %.3f В\n", cells, voltage, voltage / cells);
    return 0;
}
