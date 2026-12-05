/* Урок 1. Порівняння ПК і мікроконтролера STM32F446RE.
   Поки що не намагайся зрозуміти кожен рядок — просто збери й запусти.
   Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example */
#include <stdio.h>

int main(void)
{
    /* Тактова частота: скільки мільйонів "тиків" за секунду робить процесор */
    const long pc_freq_mhz = 3000;   /* типовий ноутбук: 3 ГГц = 3000 МГц */
    const long mcu_freq_mhz = 180;   /* STM32F446RE: 180 МГц */

    /* Оперативна пам'ять (RAM) у кілобайтах */
    const long pc_ram_kb = 16L * 1024 * 1024;  /* 16 ГБ */
    const long mcu_ram_kb = 128;               /* 128 КБ */

    /* Флеш-пам'ять / диск у кілобайтах */
    const long pc_disk_kb = 512L * 1024 * 1024; /* 512 ГБ SSD */
    const long mcu_flash_kb = 512;              /* 512 КБ флешу */

    printf("=== ПК проти STM32F446RE ===\n");
    printf("Частота ПК:      %ld МГц\n", pc_freq_mhz);
    printf("Частота STM32:   %ld МГц\n", mcu_freq_mhz);
    printf("ПК швидший у ~%ld разів (за частотою)\n\n", pc_freq_mhz / mcu_freq_mhz);

    printf("RAM ПК:          %ld КБ\n", pc_ram_kb);
    printf("RAM STM32:       %ld КБ\n", mcu_ram_kb);
    printf("У ПК пам'яті більше в %ld разів\n\n", pc_ram_kb / mcu_ram_kb);

    printf("Диск ПК:         %ld КБ\n", pc_disk_kb);
    printf("Флеш STM32:      %ld КБ\n\n", mcu_flash_kb);

    /* Скільки записів телеметрії по 32 байти влізе в RAM мікроконтролера? */
    const long record_bytes = 32;
    const long mcu_ram_bytes = mcu_ram_kb * 1024;
    printf("Записів телеметрії по %ld байти в RAM STM32: %ld\n",
           record_bytes, mcu_ram_bytes / record_bytes);

    /* Скільки тактів має STM32 на одну мікросекунду? */
    printf("Тактів STM32 за 1 мікросекунду: %ld\n", mcu_freq_mhz);
    return 0;
}
