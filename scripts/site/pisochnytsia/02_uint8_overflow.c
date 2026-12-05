/* Типи і переповнення uint8_t (тема 1, урок 4) */
#include <stdint.h>
#include <stdio.h>

int main(void)
{
    uint8_t packet_counter = 254;     /* 0..255 */
    for (int i = 0; i < 3; i++) {
        printf("пакет №%u\n", packet_counter);
        packet_counter++;             /* після 255 -> 0 */
    }
    printf("UINT8_MAX = %u, INT16_MAX = %d\n", UINT8_MAX, INT16_MAX);
    printf("(int16_t)40000 = %d\n", (int16_t)40000);
    printf("5000 / 3 = %d, 5000 %% 3 = %d, 5000.0 / 3 = %.3f\n", 5000 / 3, 5000 % 3, 5000.0 / 3);
    printf("sizeof: int=%zu long=%zu void*=%zu\n", sizeof(int), sizeof(long), sizeof(void *));
    return 0;
}
