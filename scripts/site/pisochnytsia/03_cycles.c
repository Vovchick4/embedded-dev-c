/* Цикли: зворотний відлік, розряд батареї, break і continue (тема 1, урок 6) */
#include <stdio.h>

int main(void)
{
    for (int i = 3; i >= 1; i--) {
        printf("%d ", i);
    }
    printf("СТАРТ\n");

    int battery = 100;
    int minute = 0;
    while (battery > 20) {
        battery -= 15;
        minute++;
        printf("хв %d: заряд %d%%\n", minute, battery);
    }
    printf("Повернення на базу після %d хв\n", minute);

    int readings[] = {12, -1, 15, 999, 14};  /* -1 = збій, 999 = кінець даних */
    int sum = 0;
    for (int i = 0; i < 5; i++) {
        if (readings[i] == -1) continue;
        if (readings[i] == 999) break;
        sum += readings[i];
    }
    printf("сума показань: %d\n", sum);
    return 0;
}
