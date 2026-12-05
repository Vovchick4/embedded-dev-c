/*
 * Урок 11. Де що лежить у пам'яті STM32F446RE (Flash 512 КБ @ 0x08000000, RAM 128 КБ @ 0x20000000).
 * Друкуємо адреси змінних різних видів, розміри секцій з лінкер-скрипта, міряємо глибину стека
 * методом «фарбування» і показуємо власний _sbrk, який не дає купі залізти в стек.
 */
#include "board.h"

#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* Символи, які визначає лінкер-скрипт (є і в CubeMX-, і в PlatformIO-скриптах для STM32).
   Це не змінні, а лише АДРЕСИ, тому оголошуємо їх масивами невідомого розміру. */
extern uint8_t _sidata[];  /* звідки в Flash копіювати початкові значення .data */
extern uint8_t _sdata[];   /* початок .data у RAM */
extern uint8_t _edata[];   /* кінець .data */
extern uint8_t _sbss[];    /* початок .bss */
extern uint8_t _ebss[];    /* кінець .bss */
extern uint8_t _estack[];  /* вершина стека = кінець RAM (0x20020000) */
extern uint8_t end[];      /* перший вільний байт після .bss — тут починається купа */

#define STACK_PAINT   0xA5U
#define STACK_RESERVE 2048U        /* скільки байтів під стек ми не віддаємо купі */

/* Таблиця з const — лишається у Flash і не займає RAM */
static const uint16_t g_sine_table[8] = {0, 1253, 2317, 3027, 3276, 3027, 2317, 1253};
/* Ініціалізована глобальна — секція .data (значення копіюється з Flash у RAM при старті) */
static uint32_t g_boot_count = 42;
/* Неініціалізована глобальна — секція .bss (обнуляється при старті) */
static uint8_t g_log_buffer[1024];

/* ---- Власний _sbrk: malloc просить у нього пам'ять для купи ---- */
static uint8_t *s_heap_end = NULL;

void *_sbrk(ptrdiff_t increment)
{
    uintptr_t stack_limit = (uintptr_t)_estack - STACK_RESERVE;
    if (s_heap_end == NULL) {
        s_heap_end = end;
    }
    uint8_t *prev = s_heap_end;
    if ((uintptr_t)s_heap_end + (uintptr_t)increment > stack_limit) {
        errno = ENOMEM;              /* купа вперлась у зарезервований стек — відмовляємо */
        return (void *)-1;
    }
    s_heap_end += increment;
    return prev;
}

/* ---- Вимірювання стека «фарбуванням» ---- */
static uint32_t read_sp(void)
{
    return __get_MSP();             /* поточний вказівник стека */
}

static void stack_paint(void)
{
    /* Фарбуємо вільну RAM між купою і поточним стеком (з запасом 64 байти під себе) */
    uintptr_t from = (uintptr_t)((s_heap_end != NULL) ? s_heap_end : end);
    uintptr_t to = read_sp() - 64U;
    for (uintptr_t a = from; a < to; a++) {
        *(volatile uint8_t *)a = STACK_PAINT;
    }
}

static uint32_t stack_used_max(void)
{
    /* Шукаємо знизу вгору перший «зафарбований» байт, який перезаписав стек */
    uintptr_t a = (uintptr_t)((s_heap_end != NULL) ? s_heap_end : end);
    while (a < (uintptr_t)_estack && *(volatile uint8_t *)a == STACK_PAINT) {
        a++;
    }
    return (uint32_t)((uintptr_t)_estack - a);
}

/* Рекурсія з локальним масивом — щоб стек «поглибшав» */
static uint32_t deep_function(uint32_t depth)
{
    volatile uint8_t local[64];
    for (uint32_t i = 0; i < sizeof local; i++) {
        local[i] = (uint8_t)(i + depth);
    }
    if (depth == 0U) {
        return local[1];
    }
    return deep_function(depth - 1U) + local[0];
}

int main(void)
{
    board_init();
    HAL_Delay(300);
    uint32_t local_var = 7;   /* локальна — на стеку */

    printf("Урок 11: пам'ять\n");
    printf("const таблиця      %p  (Flash)\n", (const void *)g_sine_table);
    printf("main() (код)       %p  (Flash)\n", (void *)(uintptr_t)&main);
    printf(".data g_boot_count %p = %lu\n", (void *)&g_boot_count, (unsigned long)g_boot_count);
    printf(".bss  g_log_buffer %p\n", (void *)g_log_buffer);
    printf("стек  local_var    %p = %lu\n", (void *)&local_var, (unsigned long)local_var);
    printf(".data %lu байт, .bss %lu байт, купа починається з %p, вершина стека %p\n",
           (unsigned long)((uintptr_t)_edata - (uintptr_t)_sdata),
           (unsigned long)((uintptr_t)_ebss - (uintptr_t)_sbss),
           (void *)end, (void *)_estack);
    printf("Початкові значення .data лежать у Flash за адресою %p\n", (void *)_sidata);

    /* malloc працює через наш _sbrk. Беремо 1 КБ, потім намагаємось узяти забагато. */
    uint8_t *small = malloc(1024);
    printf("malloc(1024)   -> %p\n", (void *)small);
    uint8_t *huge = malloc(200U * 1024U);   /* більше, ніж уся RAM */
    printf("malloc(200 КБ) -> %p (NULL = пам'яті немає, і програма має це обробити)\n", (void *)huge);
    free(small);

    stack_paint();
    uint32_t r = deep_function(20);   /* 21 виклик x (64 байти + службові) */
    printf("Результат %lu; максимальна глибина стека: %lu байт\n",
           (unsigned long)r, (unsigned long)stack_used_max());

    memset(g_log_buffer, 0, sizeof g_log_buffer);
    g_boot_count++;
    for (;;) {
        HAL_Delay(1000);
    }
}
