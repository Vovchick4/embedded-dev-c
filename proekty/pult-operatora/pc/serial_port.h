/* Робота з послідовним портом (USB-Serial) у Linux / WSL / macOS.
 * Тобі НЕ обов'язково розбиратися в кожному рядку serial_port.c — досить знати чотири функції:
 *   serial_open(&port, "/dev/ttyACM0")       відкрити порт
 *   serial_read_line(&port, line, size)      true, якщо прийшов цілий рядок (не чекає!)
 *   serial_write_line(&port, "TLM ...")      надіслати рядок
 *   serial_close(&port)                      закрити
 */
#ifndef SERIAL_PORT_H
#define SERIAL_PORT_H

#include <stdbool.h>
#include <stddef.h>

typedef struct {
    int fd;                  /* дескриптор файлу порту; -1 = закрито */
    bool alive;              /* false — порт зник (кабель висмикнули) */
    char pending[512];       /* байти, що прийшли, але ще не склались у рядок */
    size_t pending_len;
} SerialPort;

/* Відкрити порт на 115200 бод, «сирий» режим, без блокування. false — не вдалося. */
bool serial_open(SerialPort *port, const char *path);

/* Прочитати все, що вже прийшло, і якщо є цілий рядок — покласти його в line (без \r\n)
 * і повернути true. Не чекає: немає цілого рядка — одразу false. */
bool serial_read_line(SerialPort *port, char *line, size_t size);

/* Надіслати текст і '\n'. */
void serial_write_line(SerialPort *port, const char *text);

void serial_close(SerialPort *port);

#endif /* SERIAL_PORT_H */
