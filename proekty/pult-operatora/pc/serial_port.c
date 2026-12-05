/* termios — стандартний інтерфейс POSIX для послідовних портів. Швидкість B115200 і деякі
 * прапорці — розширення, тому просимо їх у системи явно. */
#define _DEFAULT_SOURCE           /* Linux (glibc) */
#define _DARWIN_C_SOURCE          /* macOS */

#include "serial_port.h"

#include <errno.h>
#include <fcntl.h>
#include <string.h>
#include <termios.h>
#include <unistd.h>

bool serial_open(SerialPort *port, const char *path)
{
    memset(port, 0, sizeof(*port));
    port->fd = -1;
    /* O_NONBLOCK — read() ніколи не «зависає»: немає даних — одразу повертається.
     * O_NOCTTY — порт не стає «керуючим терміналом» програми. */
    int fd = open(path, O_RDWR | O_NOCTTY | O_NONBLOCK);
    if (fd < 0) {
        return false;
    }
    struct termios tty;
    if (tcgetattr(fd, &tty) != 0) {
        close(fd);
        return false;
    }
    /* «Сирий» режим: байти як є. Без цього термінал Linux міняв би \n на \r\n,
     * «відлунював» отримане назад і чекав Enter. */
    tty.c_iflag &= ~(tcflag_t)(IGNBRK | BRKINT | PARMRK | ISTRIP | INLCR | IGNCR | ICRNL | IXON);
    tty.c_oflag &= ~(tcflag_t)OPOST;
    tty.c_lflag &= ~(tcflag_t)(ECHO | ECHONL | ICANON | ISIG | IEXTEN);
    tty.c_cflag &= ~(tcflag_t)(CSIZE | PARENB);
    tty.c_cflag |= CS8 | CLOCAL | CREAD;    /* 8 біт, без парності; CLOCAL — не чекати модемних ліній */
    tty.c_cc[VMIN] = 1;
    tty.c_cc[VTIME] = 0;
    cfsetispeed(&tty, B115200);
    cfsetospeed(&tty, B115200);
    if (tcsetattr(fd, TCSANOW, &tty) != 0) {
        close(fd);
        return false;
    }
    tcflush(fd, TCIOFLUSH);                 /* викинути старе сміття з буферів */
    port->fd = fd;
    port->alive = true;
    return true;
}

bool serial_read_line(SerialPort *port, char *line, size_t size)
{
    /* 1. Забрати з порту все, що вже прийшло (поки є місце в pending). */
    while (port->alive && port->pending_len < sizeof(port->pending)) {
        ssize_t n = read(port->fd, port->pending + port->pending_len, sizeof(port->pending) - port->pending_len);
        if (n > 0) {
            port->pending_len += (size_t)n;
        } else if (n < 0 && (errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR)) {
            break;                          /* даних поки немає — це нормально */
        } else {
            port->alive = false;            /* 0 або справжня помилка: пристрій зник */
        }
    }

    /* 2. Чи є серед них цілий рядок? */
    char *nl = memchr(port->pending, '\n', port->pending_len);
    if (nl == NULL) {
        if (port->pending_len == sizeof(port->pending)) {
            port->pending_len = 0;          /* повний буфер без \n — сміття, викидаємо */
        }
        return false;
    }
    size_t len = (size_t)(nl - port->pending);
    size_t copy = len < size - 1 ? len : size - 1;
    memcpy(line, port->pending, copy);
    line[copy] = '\0';
    if (copy > 0 && line[copy - 1] == '\r') {
        line[copy - 1] = '\0';
    }
    /* Зсунути решту байтів на початок буфера. */
    port->pending_len -= len + 1;
    memmove(port->pending, nl + 1, port->pending_len);
    return true;
}

void serial_write_line(SerialPort *port, const char *text)
{
    if (!port->alive) {
        return;
    }
    char data[256];
    size_t len = strlen(text);
    if (len > sizeof(data) - 2) {
        len = sizeof(data) - 2;
    }
    memcpy(data, text, len);
    data[len++] = '\n';
    if (write(port->fd, data, len) < 0 && errno != EAGAIN) {
        port->alive = false;
    }
}

void serial_close(SerialPort *port)
{
    if (port->fd >= 0) {
        close(port->fd);
        port->fd = -1;
    }
    port->alive = false;
}
