/* Урок 6. Цикли: зворотний відлік, розряд батареї, пошук, сітка карти.
   Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example */
#include <stdio.h>

int main(void)
{
    printf("=== for: зворотний відлік ===\n");
    for (int i = 3; i >= 1; i--) {
        printf("%d ", i);
    }
    printf("СТАРТ\n");

    printf("=== while: розряд батареї ===\n");
    int battery = 100;
    int minute = 0;
    while (battery > 20) {
        battery -= 15;           /* те саме, що battery = battery - 15 */
        minute++;
        printf("хв %d: заряд %d%%\n", minute, battery);
    }
    printf("Повернення на базу після %d хв\n", minute);

    printf("=== do-while: спроби зв'язку ===\n");
    int attempt = 0;
    int signal = 0;              /* імітація: зв'язок з'являється на 3-й спробі */
    do {
        attempt++;
        signal = (attempt >= 3);
        printf("спроба %d: %s\n", attempt, signal ? "є зв'язок" : "немає");
    } while (!signal && attempt < 5);

    printf("=== break і continue ===\n");
    int readings[] = {12, -1, 15, 999, 14, 13};  /* -1 = збій датчика, 999 = кінець даних */
    int sum = 0;
    int count = 0;
    for (int i = 0; i < 6; i++) {
        if (readings[i] == -1) {
            continue;            /* пропустити збій, перейти до наступного */
        }
        if (readings[i] == 999) {
            break;               /* кінець даних - вийти з циклу */
        }
        sum += readings[i];
        count++;
    }
    printf("врахованих показань: %d, сума: %d\n", count, sum);

    printf("=== вкладені цикли: сітка 3x4 ===\n");
    for (int y = 0; y < 3; y++) {
        for (int x = 0; x < 4; x++) {
            printf("(%d,%d) ", x, y);
        }
        printf("\n");
    }
    return 0;
}
