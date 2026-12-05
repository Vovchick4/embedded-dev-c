/*
 * Урок 2. «Паспорт» мікроконтролера: частота, обсяг Flash, ідентифікатор і унікальний номер чипа.
 * Плата: Nucleo-F446RE. Вивід — у Serial Monitor (115200).
 * board_init() налаштовує тактування і printf; як він працює — розберемо в уроці 3.
 */
#include "board.h"

#include <stdio.h>

static void print_chip_info(void)
{
    /* SystemCoreClock — глобальна змінна CMSIS: поточна частота ядра в герцах */
    printf("Частота ядра, МГц: %lu\n", (unsigned long)(SystemCoreClock / 1000000UL));

    /* За адресою FLASHSIZE_BASE (0x1FFF7A22) завод записав обсяг Flash у КБ */
    const uint16_t flash_kb = *(const volatile uint16_t *)FLASHSIZE_BASE;
    printf("Flash, КБ: %u\n", (unsigned)flash_kb);

    /* Ідентифікатор моделі (DEV_ID) у регістрі налагоджувального блоку: 0x421 = STM32F446 */
    printf("DEV_ID: 0x%03lX\n", (unsigned long)(DBGMCU->IDCODE & 0xFFFU));

    /* 96-бітний унікальний номер чипа: три слова по 32 біти за адресою UID_BASE */
    const volatile uint32_t *uid = (const volatile uint32_t *)UID_BASE;
    printf("UID: %08lX %08lX %08lX\n",
           (unsigned long)uid[0], (unsigned long)uid[1], (unsigned long)uid[2]);
}

int main(void)
{
    board_init();

    /* LD2 (PA5) — вихід */
    __HAL_RCC_GPIOA_CLK_ENABLE();
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = LED_PIN;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(LED_PORT, &gpio);

    HAL_Delay(500);   /* даємо час відкрити монітор */
    printf("=== Nucleo-F446RE ===\n");
    print_chip_info();

    uint32_t last_report = HAL_GetTick();
    uint32_t loops = 0;
    for (;;) {
        loops++;
        /* рахуємо, скільки разів за секунду обертається головний цикл */
        if (HAL_GetTick() - last_report >= 1000U) {
            last_report = HAL_GetTick();
            printf("Проходів циклу за секунду: %lu\n", (unsigned long)loops);
            loops = 0;
            HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
        }
    }
}
