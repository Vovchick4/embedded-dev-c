/*
 * Тема 3, урок 11. Вправи: розміри буферів, бюджет RAM, глибина стека, snprintf, пул блоків, звіт arm-none-eabi-size.
 * РОЗВ'ЯЗОК ДЛЯ ВИКЛАДАЧА.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 */
#include <math.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdio.h>
#include <string.h>

static int g_failed = 0;

static void check(bool ok, const char *name)
{
    if (ok) {
        printf("[OK]   %s\n", name);
    } else {
        printf("[FAIL] %s\n", name);
        g_failed++;
    }
}

#define F446_FLASH (512L * 1024L)
#define F446_RAM   (128L * 1024L)

/* Вправа 1 (★): скільки байтів займе масив з count елементів по element_bytes байтів */
static size_t buffer_bytes(size_t count, size_t element_bytes)
{
    return count * element_bytes;
}

/* Вправа 2 (★★): бюджет RAM. total_ram — уся RAM, reserved_stack — скільки лишаємо під стек,
   alloc[0..n-1] — розміри всіх статичних буферів. Поверни, скільки байтів залишиться
   (може бути від'ємним — тоді прошивка не влізе). */
static long ram_left(long total_ram, long reserved_stack, const long *alloc, size_t n)
{
    long left = total_ram - reserved_stack;
    for (size_t i = 0; i < n; i++) {
        left -= alloc[i];
    }
    return left;
}

/* Вправа 3 (★★): на яку глибину можна рекурсивно викликати функцію, якщо кожен виклик з'їдає
   frame_bytes стека, а reserve_bytes треба лишити для переривань і решти програми.
   Глибина = (stack_bytes - reserve_bytes) / frame_bytes; якщо frame == 0 або запас >= стека — 0. */
static long max_recursion_depth(long stack_bytes, long frame_bytes, long reserve_bytes)
{
    if (frame_bytes <= 0 || reserve_bytes >= stack_bytes) {
        return 0;
    }
    return (stack_bytes - reserve_bytes) / frame_bytes;
}

/* Вправа 4 (★★): сформувати рядок "ALT,<висота з 1 знаком>,BAT,<мілівольти>" у буфер buf розміром size
   через snprintf — він НІКОЛИ не пише більше size байтів. Поверни true, якщо рядок вмістився повністю
   (snprintf повертає довжину, яку ХОТІВ записати). */
static bool format_telemetry(char *buf, size_t size, double alt_m, int bat_mv)
{
    int n = snprintf(buf, size, "ALT,%.1f,BAT,%d", alt_m, bat_mv);
    return n >= 0 && (size_t)n < size;
}

/* Вправа 5 (★★★): пул блоків фіксованого розміру — заміна malloc/free в embedded.
   Пам'ять виділена заздалегідь (масив used), фрагментації немає: усі блоки однакові.
   pool_alloc — знайти перший вільний блок, позначити зайнятим, повернути номер; немає — -1.
   pool_release(i) — звільнити блок i; false, якщо i поза межами або блок і так вільний (подвійне звільнення!).
   pool_free_count — кількість вільних блоків. */
#define POOL_BLOCKS 4
typedef struct {
    bool used[POOL_BLOCKS];
} BlockPool;

static int pool_alloc(BlockPool *p)
{
    for (int i = 0; i < POOL_BLOCKS; i++) {
        if (!p->used[i]) {
            p->used[i] = true;
            return i;
        }
    }
    return -1;
}

static bool pool_release(BlockPool *p, int index)
{
    if (index < 0 || index >= POOL_BLOCKS || !p->used[index]) {
        return false;
    }
    p->used[index] = false;
    return true;
}

static int pool_free_count(const BlockPool *p)
{
    int n = 0;
    for (int i = 0; i < POOL_BLOCKS; i++) {
        if (!p->used[i]) {
            n++;
        }
    }
    return n;
}

/* Вправа 6 (★★): розібрати рядок звіту arm-none-eabi-size, наприклад
     "  13288     116    3000   16404    4014 firmware.elf"   (text data bss dec hex ім'я)
   і порахувати: Flash = text + data (початкові значення .data теж лежать у Flash),
   RAM = data + bss (статично, без стека й купи). Поверни false, якщо не вдалося прочитати три числа.
   Підказка: sscanf(line, "%lu %lu %lu", ...) повертає кількість прочитаних чисел. */
static bool parse_size_line(const char *line, unsigned long *flash, unsigned long *ram)
{
    unsigned long text = 0;
    unsigned long data = 0;
    unsigned long bss = 0;
    if (sscanf(line, "%lu %lu %lu", &text, &data, &bss) != 3) {
        return false;
    }
    *flash = text + data;
    *ram = data + bss;
    return true;
}

int main(void)
{
    check(buffer_bytes(100, 28) == 2800, "1: 100 пакетів телеметрії по 28 байтів = 2800 байтів");
    check(buffer_bytes(0, 28) == 0, "1: 0 елементів");

    const long bufs[] = {2800, 1024, 512};
    const long uno[] = {1024, 600};
    check(ram_left(F446_RAM, 8192, bufs, 3) == 118544, "2: F446 — місця досить");
    check(ram_left(2048, 512, uno, 2) == -88, "2: Arduino Uno — не влазить (від'ємне)");
    check(ram_left(1000, 100, NULL, 0) == 900, "2: без буферів");

    check(max_recursion_depth(4096, 100, 1024) == 30, "3: 4 КБ стеку, кадр 100 байтів");
    check(max_recursion_depth(1024, 100, 2048) == 0, "3: запас більший за стек -> 0");
    check(max_recursion_depth(1024, 0, 0) == 0, "3: кадр 0 -> 0");

    char buf[32];
    check(format_telemetry(buf, sizeof buf, 123.46, 11850) && strcmp(buf, "ALT,123.5,BAT,11850") == 0,
          "4: рядок вмістився");
    char small[10];
    bool fit = format_telemetry(small, sizeof small, 123.46, 11850);
    check(!fit, "4: маленький буфер -> false");
    check(strcmp(small, "ALT,123.5") == 0, "4: snprintf обрізав, але не вийшов за межі (9 символів + '\\0')");

    BlockPool pool = {{false, false, false, false}};
    check(pool_free_count(&pool) == 4, "5: спочатку 4 вільні");
    int a = pool_alloc(&pool);
    int b = pool_alloc(&pool);
    check(a == 0 && b == 1 && pool_free_count(&pool) == 2, "5: видали блоки 0 і 1");
    check(pool_release(&pool, a) && pool_free_count(&pool) == 3, "5: звільнили 0");
    check(!pool_release(&pool, a), "5: подвійне звільнення -> false");
    check(pool_alloc(&pool) == 0, "5: звільнений блок використовується знову");
    pool_alloc(&pool);
    pool_alloc(&pool);
    check(pool_alloc(&pool) == -1 && pool_free_count(&pool) == 0, "5: пул вичерпано -> -1");
    check(!pool_release(&pool, 7) && !pool_release(&pool, -1), "5: номер поза межами -> false");

    unsigned long flash = 0;
    unsigned long ram = 0;
    check(parse_size_line("  13288     116    3000   16404    4014 firmware.elf", &flash, &ram) &&
              flash == 13404 && ram == 3116, "6: Flash = 13404, RAM = 3116");
    check(parse_size_line("22692 116 18808 41616 a290 lesson12.elf", &flash, &ram) && ram == 18924,
          "6: FreeRTOS-проєкт: купа ядра сидить у .bss");
    check(!parse_size_line("   text    data     bss     dec     hex filename", &flash, &ram),
          "6: рядок заголовка -> false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
