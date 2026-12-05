#include "ssd1306.h"

#include <string.h>

/* «Картинка» в RAM: 8 смуг (pages) по 8 рядків пікселів, у кожній 128 байтів-стовпчиків.
 * Біт 0 байта — верхній піксель смуги. Так влаштована пам'ять самого SSD1306. */
static uint8_t frame[SSD1306_WIDTH * SSD1306_HEIGHT / 8];

/* Шрифт 5x7: для кожного символу 5 стовпчиків, біт 0 = верхній піксель.
 * Символи з кодами 32 (' ') .. 95 ('_'). const — масив лежить у Flash, а не в RAM. */
static const uint8_t FONT5X7[64][5] = {
    {0x00, 0x00, 0x00, 0x00, 0x00}, /* ' ' */
    {0x00, 0x00, 0x5F, 0x00, 0x00}, /* '!' */
    {0x00, 0x03, 0x00, 0x03, 0x00}, /* '"' */
    {0x14, 0x7F, 0x14, 0x7F, 0x14}, /* '#' */
    {0x24, 0x2A, 0x7F, 0x2A, 0x12}, /* '$' */
    {0x23, 0x13, 0x08, 0x64, 0x62}, /* '%' */
    {0x36, 0x49, 0x55, 0x22, 0x50}, /* '&' */
    {0x00, 0x00, 0x03, 0x00, 0x00}, /* ''' */
    {0x00, 0x1C, 0x22, 0x41, 0x00}, /* '(' */
    {0x00, 0x41, 0x22, 0x1C, 0x00}, /* ')' */
    {0x14, 0x08, 0x3E, 0x08, 0x14}, /* '*' */
    {0x08, 0x08, 0x3E, 0x08, 0x08}, /* '+' */
    {0x00, 0x50, 0x30, 0x00, 0x00}, /* ',' */
    {0x08, 0x08, 0x08, 0x08, 0x08}, /* '-' */
    {0x00, 0x60, 0x60, 0x00, 0x00}, /* '.' */
    {0x20, 0x10, 0x08, 0x04, 0x02}, /* '/' */
    {0x3E, 0x51, 0x49, 0x45, 0x3E}, /* '0' */
    {0x00, 0x42, 0x7F, 0x40, 0x00}, /* '1' */
    {0x42, 0x61, 0x51, 0x49, 0x46}, /* '2' */
    {0x21, 0x41, 0x45, 0x4B, 0x31}, /* '3' */
    {0x18, 0x14, 0x12, 0x7F, 0x10}, /* '4' */
    {0x27, 0x45, 0x45, 0x45, 0x39}, /* '5' */
    {0x3C, 0x4A, 0x49, 0x49, 0x30}, /* '6' */
    {0x01, 0x71, 0x09, 0x05, 0x03}, /* '7' */
    {0x36, 0x49, 0x49, 0x49, 0x36}, /* '8' */
    {0x06, 0x49, 0x49, 0x29, 0x1E}, /* '9' */
    {0x00, 0x36, 0x36, 0x00, 0x00}, /* ':' */
    {0x00, 0x56, 0x36, 0x00, 0x00}, /* ';' */
    {0x08, 0x14, 0x22, 0x41, 0x00}, /* '<' */
    {0x14, 0x14, 0x14, 0x14, 0x14}, /* '=' */
    {0x00, 0x41, 0x22, 0x14, 0x08}, /* '>' */
    {0x02, 0x01, 0x51, 0x09, 0x06}, /* '?' */
    {0x32, 0x49, 0x79, 0x41, 0x3E}, /* '@' */
    {0x7E, 0x09, 0x09, 0x09, 0x7E}, /* 'A' */
    {0x7F, 0x49, 0x49, 0x49, 0x36}, /* 'B' */
    {0x3E, 0x41, 0x41, 0x41, 0x22}, /* 'C' */
    {0x7F, 0x41, 0x41, 0x22, 0x1C}, /* 'D' */
    {0x7F, 0x49, 0x49, 0x49, 0x41}, /* 'E' */
    {0x7F, 0x09, 0x09, 0x09, 0x01}, /* 'F' */
    {0x3E, 0x41, 0x49, 0x49, 0x7A}, /* 'G' */
    {0x7F, 0x08, 0x08, 0x08, 0x7F}, /* 'H' */
    {0x00, 0x41, 0x7F, 0x41, 0x00}, /* 'I' */
    {0x20, 0x40, 0x41, 0x3F, 0x01}, /* 'J' */
    {0x7F, 0x08, 0x14, 0x22, 0x41}, /* 'K' */
    {0x7F, 0x40, 0x40, 0x40, 0x40}, /* 'L' */
    {0x7F, 0x02, 0x0C, 0x02, 0x7F}, /* 'M' */
    {0x7F, 0x04, 0x08, 0x10, 0x7F}, /* 'N' */
    {0x3E, 0x41, 0x41, 0x41, 0x3E}, /* 'O' */
    {0x7F, 0x09, 0x09, 0x09, 0x06}, /* 'P' */
    {0x3E, 0x41, 0x51, 0x21, 0x5E}, /* 'Q' */
    {0x7F, 0x09, 0x19, 0x29, 0x46}, /* 'R' */
    {0x46, 0x49, 0x49, 0x49, 0x31}, /* 'S' */
    {0x01, 0x01, 0x7F, 0x01, 0x01}, /* 'T' */
    {0x3F, 0x40, 0x40, 0x40, 0x3F}, /* 'U' */
    {0x1F, 0x20, 0x40, 0x20, 0x1F}, /* 'V' */
    {0x3F, 0x40, 0x38, 0x40, 0x3F}, /* 'W' */
    {0x63, 0x14, 0x08, 0x14, 0x63}, /* 'X' */
    {0x03, 0x04, 0x78, 0x04, 0x03}, /* 'Y' */
    {0x61, 0x51, 0x49, 0x45, 0x43}, /* 'Z' */
    {0x00, 0x7F, 0x41, 0x41, 0x00}, /* '[' */
    {0x02, 0x04, 0x08, 0x10, 0x20}, /* '\\' */
    {0x00, 0x41, 0x41, 0x7F, 0x00}, /* ']' */
    {0x04, 0x02, 0x01, 0x02, 0x04}, /* '^' */
    {0x40, 0x40, 0x40, 0x40, 0x40}, /* '_' */
};

static void select_chip(const Ssd1306 *d, bool on)
{
    HAL_GPIO_WritePin(d->cs_port, d->cs_pin, on ? GPIO_PIN_RESET : GPIO_PIN_SET);
}

static void send_commands(const Ssd1306 *d, const uint8_t *cmd, uint16_t len)
{
    HAL_GPIO_WritePin(d->dc_port, d->dc_pin, GPIO_PIN_RESET);   /* DC = 0: це команди */
    select_chip(d, true);
    HAL_SPI_Transmit(d->spi, (uint8_t *)cmd, len, 10);
    select_chip(d, false);
}

void ssd1306_init(const Ssd1306 *d)
{
    select_chip(d, false);
    HAL_GPIO_WritePin(d->res_port, d->res_pin, GPIO_PIN_RESET);   /* апаратне скидання */
    HAL_Delay(10);
    HAL_GPIO_WritePin(d->res_port, d->res_pin, GPIO_PIN_SET);
    HAL_Delay(10);

    /* Стандартна послідовність з документації SSD1306 для модуля 128x64 з внутрішнім
     * перетворювачем напруги (charge pump). */
    static const uint8_t INIT[] = {
        0xAE,         /* дисплей вимкнути */
        0xD5, 0x80,   /* частота тактування */
        0xA8, 0x3F,   /* 64 рядки */
        0xD3, 0x00,   /* без зсуву */
        0x40,         /* початковий рядок 0 */
        0x8D, 0x14,   /* увімкнути charge pump */
        0x20, 0x00,   /* горизонтальна адресація: байти йдуть зліва направо, смуга за смугою */
        0xA1,         /* дзеркально по горизонталі (щоб x = 0 був ліворуч) */
        0xC8,         /* дзеркально по вертикалі (щоб y = 0 був угорі) */
        0xDA, 0x12,   /* конфігурація виводів COM для 128x64 */
        0x81, 0xCF,   /* яскравість */
        0xD9, 0xF1,   /* період підзаряду */
        0xDB, 0x40,   /* рівень VCOMH */
        0xA4,         /* показувати вміст пам'яті */
        0xA6,         /* звичайний режим (не інверсія) */
        0xAF,         /* дисплей увімкнути */
    };
    send_commands(d, INIT, sizeof(INIT));
    ssd1306_clear();
    ssd1306_flush(d);
}

void ssd1306_clear(void)
{
    memset(frame, 0, sizeof(frame));
}

static void set_pixel(int x, int y)
{
    if (x < 0 || y < 0 || x >= SSD1306_WIDTH || y >= SSD1306_HEIGHT) {
        return;                                 /* за межами екрана — просто не малюємо */
    }
    frame[(y / 8) * SSD1306_WIDTH + x] |= (uint8_t)(1u << (y % 8));
}

static void draw_char(int x, int y, char c, int scale)
{
    if (c >= 'a' && c <= 'z') {
        c = (char)(c - 'a' + 'A');              /* маленьких літер у шрифті немає */
    }
    if (c < ' ' || c > '_') {
        c = '?';
    }
    const uint8_t *glyph = FONT5X7[c - ' '];
    for (int col = 0; col < 5; col++) {
        for (int row = 0; row < 7; row++) {
            if (glyph[col] & (1u << row)) {
                for (int dx = 0; dx < scale; dx++) {
                    for (int dy = 0; dy < scale; dy++) {
                        set_pixel(x + col * scale + dx, y + row * scale + dy);
                    }
                }
            }
        }
    }
}

void ssd1306_text(int x, int y, const char *text, int scale)
{
    for (const char *p = text; *p != '\0'; p++) {
        draw_char(x, y, *p, scale);
        x += 6 * scale;                         /* 5 пікселів символ + 1 проміжок */
    }
}

void ssd1306_flush(const Ssd1306 *d)
{
    static const uint8_t WINDOW[] = {
        0x21, 0, SSD1306_WIDTH - 1,             /* стовпчики 0..127 */
        0x22, 0, SSD1306_HEIGHT / 8 - 1,        /* смуги 0..7 */
    };
    send_commands(d, WINDOW, sizeof(WINDOW));
    HAL_GPIO_WritePin(d->dc_port, d->dc_pin, GPIO_PIN_SET);     /* DC = 1: далі дані */
    select_chip(d, true);
    HAL_SPI_Transmit(d->spi, frame, sizeof(frame), 50);
    select_chip(d, false);
}
