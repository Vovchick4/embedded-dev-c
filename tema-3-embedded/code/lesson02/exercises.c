/*
 * Тема 3, урок 2. Вправи: такт процесора, пам'ять, розпіновка Nucleo-F446RE.
 * Плата не потрібна: це логіка embedded-коду, яку перевіряємо на ПК.
 * Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises -lm && ./exercises
 * Заміни заглушки з TODO на код, поки не побачиш «Усе зроблено!».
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

static bool near(double a, double b, double eps)
{
    return fabs(a - b) <= eps;
}

/* Вправа 1 (★): тривалість одного такту в наносекундах.
   1 секунда = 1 000 000 000 нс. Такт = 1e9 / частота_Гц. Якщо частота <= 0 — поверни 0. */
static double cycle_ns(double freq_hz)
{
    /* TODO */
    (void)freq_hz;
    return -1.0;
}

/* Вправа 2 (★): скільки тактів процесор робить за period_ms мілісекунд.
   Увага: хвилина на 180 МГц — 10.8 мільярда, у 32 біти не влазить, тому результат uint64_t. */
static uint64_t cycles_in(uint64_t freq_hz, uint32_t period_ms)
{
    /* TODO */
    (void)freq_hz;
    (void)period_ms;
    return 0;
}

/* Вправа 3 (★★): відсоток використаної пам'яті (як у звіті PlatformIO), 0..100+.
   used і total — у байтах. Якщо total == 0 — поверни 0. */
static double usage_percent(uint32_t used, uint32_t total)
{
    /* TODO */
    (void)used;
    (void)total;
    return -1.0;
}

/* Вправа 4 (★★): чи влізе прошивка в мікроконтролер.
   Flash і RAM задані в кілобайтах (1 КБ = 1024 байти). Поверни true, якщо
   flash_used <= flash_kb * 1024 І ram_used <= ram_kb * 1024. */
static bool firmware_fits(uint32_t flash_used, uint32_t ram_used, uint32_t flash_kb, uint32_t ram_kb)
{
    /* TODO */
    (void)flash_used;
    (void)ram_used;
    (void)flash_kb;
    (void)ram_kb;
    return false;
}

/* Вправа 5 (★★★): Arduino-назва піна Nucleo-F446RE -> справжній пін STM32 (рядок).
   D2=PA10 D3=PB3 D4=PB5 D5=PB4 D6=PB10 D7=PA8 D8=PA9 D9=PC7
   D10=PB6 D11=PA7 D12=PA6 D13=PA5 D14=PB9 D15=PB8 A0=PA0 A1=PA1 A2=PA4 A3=PB0 A4=PC1 A5=PC0.
   D0 і D1 зайняті ST-LINK (USART2) — для них, як і для невідомих назв, поверни "?".
   Підказка: два масиви однакової довжини (назви і піни) + strcmp у циклі. */
static const char *nucleo_pin(const char *arduino_name)
{
    /* TODO */
    (void)arduino_name;
    return "";
}

/* Вправа 6 (★★): у HAL пін задається ДВОМА речами: портом (GPIOA, GPIOB...) і маскою
   GPIO_PIN_n = 1 << n (GPIO_PIN_5 = 0x0020). Розбери рядок "PA5" / "PC13":
   *port = буква порту ('A'..'H'), *mask = 1 << номер. Номер 0..15.
   Поверни false (і нічого не записуй), якщо формат неправильний: не 'P', буква поза A..H,
   немає цифр, номер > 15 або після цифр щось є. */
static bool hal_pin(const char *name, char *port, uint16_t *mask)
{
    /* TODO */
    (void)name;
    (void)port;
    (void)mask;
    return false;
}

int main(void)
{
    check(near(cycle_ns(84e6), 11.905, 1e-3), "1: такт на 84 МГц (наша частота) ~ 11.9 нс");
    check(near(cycle_ns(180e6), 5.5556, 1e-3), "1: такт на 180 МГц (максимум F446) ~ 5.56 нс");
    check(cycle_ns(0) == 0.0, "1: частота 0 -> 0");

    check(cycles_in(84000000ULL, 1) == 84000ULL, "2: 84 МГц за 1 мс = 84 000 тактів");
    check(cycles_in(16000000ULL, 1000) == 16000000ULL, "2: 16 МГц за 1 с");
    check(cycles_in(180000000ULL, 60000) == 10800000000ULL, "2: хвилина на 180 МГц (не влазить у 32 біти!)");

    check(near(usage_percent(26214, 524288), 5.0, 0.01), "3: 26214 з 512 КБ Flash ~ 5%");
    check(near(usage_percent(2048, 2048), 100.0, 1e-9), "3: Arduino Uno: 2 КБ з 2 КБ = 100%");
    check(usage_percent(10, 0) == 0.0, "3: total 0 -> 0");

    check(firmware_fits(30000, 3000, 512, 128), "4: маленька прошивка в F446");
    check(!firmware_fits(30000, 3000, 32, 2), "4: та сама прошивка в Arduino Uno — RAM не вистачить");
    check(firmware_fits(512U * 1024U, 128U * 1024U, 512, 128), "4: рівно впритул — влазить");
    check(!firmware_fits(512U * 1024U + 1U, 0, 512, 128), "4: на 1 байт більше Flash — ні");

    check(strcmp(nucleo_pin("D13"), "PA5") == 0, "5: D13 = PA5 (світлодіод LD2)");
    check(strcmp(nucleo_pin("D14"), "PB9") == 0, "5: D14 = PB9 (I2C SDA)");
    check(strcmp(nucleo_pin("A0"), "PA0") == 0, "5: A0 = PA0");
    check(strcmp(nucleo_pin("D2"), "PA10") == 0, "5: D2 = PA10");
    check(strcmp(nucleo_pin("D0"), "?") == 0, "5: D0 — зайнятий ST-LINK, '?'");
    check(strcmp(nucleo_pin("X7"), "?") == 0, "5: невідома назва -> '?'");

    char port = '-';
    uint16_t mask = 0;
    check(hal_pin("PA5", &port, &mask) && port == 'A' && mask == 0x0020, "6: PA5 -> GPIOA, GPIO_PIN_5 = 0x0020");
    check(hal_pin("PC13", &port, &mask) && port == 'C' && mask == 0x2000, "6: PC13 -> GPIOC, 0x2000 (кнопка B1)");
    check(hal_pin("PB0", &port, &mask) && port == 'B' && mask == 0x0001, "6: PB0 -> 0x0001");
    port = '-';
    check(!hal_pin("PA16", &port, &mask) && port == '-', "6: PA16 — такого піна немає");
    check(!hal_pin("D13", &port, &mask), "6: Arduino-назва — не формат STM32");
    check(!hal_pin("PZ1", &port, &mask) && !hal_pin("PA", &port, &mask) && !hal_pin("PA5x", &port, &mask),
          "6: інші помилки формату");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
