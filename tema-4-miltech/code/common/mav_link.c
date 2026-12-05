/* mav_link.c — канал MAVLink поверх TCP-сокета або serial-порту (POSIX: Linux, macOS, WSL).
 *
 * Що тут є:
 *   - розбір адреси "tcp:HOST:PORT" / "serial:DEVICE:BAUD";
 *   - TCP-клієнт: socket() + connect() (тема 5, урок 7 — сокети детальніше);
 *   - serial: open() + termios (тема 3, урок 9 — UART);
 *   - неблокуюче очікування даних через poll() з тайм-аутом;
 *   - розбір потоку байтів у повідомлення бібліотекою MAVLink;
 *   - наш HEARTBEAT раз на секунду (інакше ArduPilot вважає, що GCS немає).
 */

/* Режим -std=c11 ховає POSIX-функції. Ці макроси їх «вмикають»:
 * _DEFAULT_SOURCE — Linux (cfmakeraw, B921600), _DARWIN_C_SOURCE — macOS. */
#define _DEFAULT_SOURCE
#define _DARWIN_C_SOURCE

#include "mav_link.h"

#include <arpa/inet.h>
#include <errno.h>
#include <fcntl.h>
#include <netdb.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/socket.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

uint64_t mav_now_ms(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (uint64_t)ts.tv_sec * 1000u + (uint64_t)(ts.tv_nsec / 1000000);
}

void mav_sleep_ms(int ms)
{
    struct timespec ts;
    ts.tv_sec = ms / 1000;
    ts.tv_nsec = (long)(ms % 1000) * 1000000L;
    nanosleep(&ts, NULL);
}

/* "tcp:127.0.0.1:5762" -> host "127.0.0.1", port 5762 */
static int open_tcp(const char *host, const char *port)
{
    struct addrinfo hints;
    struct addrinfo *res = NULL;
    memset(&hints, 0, sizeof(hints));
    hints.ai_family = AF_INET;
    hints.ai_socktype = SOCK_STREAM;

    int rc = getaddrinfo(host, port, &hints, &res);
    if (rc != 0) {
        fprintf(stderr, "Не вдалося розібрати адресу %s: %s\n", host, gai_strerror(rc));
        return -1;
    }
    int fd = socket(res->ai_family, res->ai_socktype, res->ai_protocol);
    if (fd < 0) {
        perror("socket");
        freeaddrinfo(res);
        return -1;
    }
    if (connect(fd, res->ai_addr, res->ai_addrlen) != 0) {
        fprintf(stderr, "Не вдалося підключитися до %s:%s: %s\n", host, port, strerror(errno));
        close(fd);
        freeaddrinfo(res);
        return -1;
    }
    freeaddrinfo(res);

    int one = 1;   /* відправляти маленькі пакети одразу, без накопичення (алгоритм Нейгла) */
    setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &one, sizeof(one));
    return fd;
}

static speed_t baud_to_speed(long baud)
{
    switch (baud) {
    case 9600: return B9600;
    case 19200: return B19200;
    case 38400: return B38400;
    case 57600: return B57600;
    case 115200: return B115200;
    case 230400: return B230400;
#ifdef B460800
    case 460800: return B460800;
#endif
#ifdef B921600
    case 921600: return B921600;
#endif
    default: return 0;
    }
}

/* "serial:/dev/ttyAMA0:921600" -> пристрій і швидкість. Формат 8N1, без керування потоком. */
static int open_serial(const char *device, long baud)
{
    speed_t speed = baud_to_speed(baud);
    if (speed == 0) {
        fprintf(stderr, "Швидкість %ld не підтримується (57600, 115200, 921600 ...)\n", baud);
        return -1;
    }
    int fd = open(device, O_RDWR | O_NOCTTY | O_NONBLOCK);
    if (fd < 0) {
        fprintf(stderr, "Не вдалося відкрити %s: %s\n", device, strerror(errno));
        if (errno == EACCES) {
            fprintf(stderr, "Підказка: sudo usermod -a -G dialout $USER і перезайти в систему\n");
        }
        return -1;
    }
    struct termios tio;
    if (tcgetattr(fd, &tio) != 0) {
        fprintf(stderr, "%s — не serial-порт? (%s)\n", device, strerror(errno));
        close(fd);
        return -1;
    }
    cfmakeraw(&tio);                 /* «сирі» байти: без «луни» (echo), без обробки \n, 8 бітів */
    tio.c_cflag |= CLOCAL | CREAD;   /* ігнорувати лінії модема, дозволити прийом */
    tio.c_cflag &= ~(tcflag_t)CSTOPB;  /* 1 стоп-біт */
#ifdef CRTSCTS
    tio.c_cflag &= ~(tcflag_t)CRTSCTS; /* без апаратного керування потоком */
#endif
    tio.c_cc[VMIN] = 0;
    tio.c_cc[VTIME] = 0;
    cfsetispeed(&tio, speed);
    cfsetospeed(&tio, speed);
    if (tcsetattr(fd, TCSANOW, &tio) != 0) {
        fprintf(stderr, "Не вдалося налаштувати %s: %s\n", device, strerror(errno));
        close(fd);
        return -1;
    }
    tcflush(fd, TCIOFLUSH);          /* викинути старе сміття з буферів */
    return fd;
}

void mav_set_identity(MavLink *link, uint8_t sysid, uint8_t compid, uint8_t mav_type)
{
    link->sysid = sysid;
    link->compid = compid;
    link->mav_type = mav_type;
}

int mav_open(MavLink *link, const char *url)
{
    memset(link, 0, sizeof(*link));
    link->fd = -1;
    link->chan = MAVLINK_COMM_0;
    mav_set_identity(link, MAV_LINK_GCS_SYSID, MAV_LINK_GCS_COMPID, MAV_TYPE_GCS);
    link->target_sysid = 1;      /* типовий sysid автопілота; уточнимо з HEARTBEAT */
    link->target_compid = MAV_COMP_ID_AUTOPILOT1;

    if (url == NULL || url[0] == '\0') {
        url = MAV_LINK_DEFAULT_URL;
    }
    if (strlen(url) >= sizeof(link->url)) {
        fprintf(stderr, "Задовга адреса: %s\n", url);
        return -1;
    }
    strcpy(link->url, url);

    /* Розбираємо копію рядка: "схема:середина:число". Число — після ОСТАННЬОЇ ':' */
    char buf[128];
    strcpy(buf, url);
    char *first = strchr(buf, ':');
    char *last = strrchr(buf, ':');
    if (first == NULL || last == first) {
        fprintf(stderr, "Неправильна адреса '%s'. Приклади: tcp:127.0.0.1:5762, "
                        "serial:/dev/ttyAMA0:921600\n", url);
        return -1;
    }
    *first = '\0';
    *last = '\0';
    const char *scheme = buf;
    const char *middle = first + 1;
    const char *number = last + 1;

    char *end = NULL;
    long value = strtol(number, &end, 10);
    if (*number == '\0' || *end != '\0' || value <= 0) {
        fprintf(stderr, "Неправильне число в адресі '%s'\n", url);
        return -1;
    }

    if (strcmp(scheme, "tcp") == 0) {
        if (value > 65535) {
            fprintf(stderr, "Порт має бути 1..65535\n");
            return -1;
        }
        link->fd = open_tcp(middle, number);
        link->is_serial = false;
    } else if (strcmp(scheme, "serial") == 0) {
        link->fd = open_serial(middle, value);
        link->is_serial = true;
    } else {
        fprintf(stderr, "Невідома схема '%s' (є tcp і serial)\n", scheme);
        return -1;
    }
    return link->fd >= 0 ? 0 : -1;
}

void mav_close(MavLink *link)
{
    if (link->fd >= 0) {
        close(link->fd);
        link->fd = -1;
    }
}

/* Записати всі байти (write може записати лише частину — тоді дописуємо решту). */
static int write_all(int fd, const uint8_t *data, int len)
{
    int done = 0;
    while (done < len) {
        ssize_t n = write(fd, data + done, (size_t)(len - done));
        if (n > 0) {
            done += (int)n;
        } else if (n < 0 && (errno == EAGAIN || errno == EINTR)) {
            struct pollfd p = {fd, POLLOUT, 0};
            poll(&p, 1, 100);     /* буфер порту повний — трохи чекаємо */
        } else {
            return -1;
        }
    }
    return 0;
}

int mav_send(MavLink *link, const mavlink_message_t *msg)
{
    if (link->fd < 0) {
        return -1;
    }
    uint8_t buf[MAVLINK_MAX_PACKET_LEN];
    uint16_t len = mavlink_msg_to_send_buffer(buf, msg);
    if (write_all(link->fd, buf, len) != 0) {
        return -1;
    }
    link->msgs_sent++;
    return 0;
}

void mav_heartbeat_tick(MavLink *link)
{
    uint64_t now = mav_now_ms();
    if (link->last_hb_sent_ms != 0 && now - link->last_hb_sent_ms < 1000) {
        return;
    }
    link->last_hb_sent_ms = now;
    mavlink_message_t msg;
    /* GCS / бортовий комп'ютер: автопілота в нас немає (MAV_AUTOPILOT_INVALID),
     * режимів теж (0), стан — «активний». */
    mavlink_msg_heartbeat_pack(link->sysid, link->compid, &msg, link->mav_type,
                               MAV_AUTOPILOT_INVALID, 0, 0, MAV_STATE_ACTIVE);
    mav_send(link, &msg);
}

int mav_recv(MavLink *link, mavlink_message_t *out, int timeout_ms)
{
    if (link->fd < 0) {
        return -1;
    }
    uint64_t deadline = mav_now_ms() + (uint64_t)(timeout_ms > 0 ? timeout_ms : 0);
    for (;;) {
        mav_heartbeat_tick(link);

        /* 1. Спершу доїдаємо байти, які вже лежать у буфері */
        while (link->rx_pos < link->rx_len) {
            uint8_t c = link->rx[link->rx_pos++];
            if (mavlink_parse_char(link->chan, c, out, &link->status)) {
                link->msgs_received++;
                return 1;
            }
        }

        /* 2. Буфер порожній — чекаємо нових байтів не довше, ніж лишилося часу */
        uint64_t now = mav_now_ms();
        if (now >= deadline) {
            return 0;
        }
        int wait = (int)(deadline - now);
        if (wait > 200) {
            wait = 200;          /* прокидаємось хоч раз на 200 мс, щоб слати HEARTBEAT */
        }
        struct pollfd p = {link->fd, POLLIN, 0};
        int rc = poll(&p, 1, wait);
        if (rc < 0) {
            if (errno == EINTR) {
                continue;
            }
            perror("poll");
            return -1;
        }
        if (rc == 0) {
            continue;            /* за цей шматок часу нічого не прийшло */
        }
        if (p.revents & (POLLERR | POLLNVAL)) {
            return -1;
        }
        ssize_t n = read(link->fd, link->rx, sizeof(link->rx));
        if (n > 0) {
            link->rx_len = (int)n;
            link->rx_pos = 0;
        } else if (n == 0 && !link->is_serial) {
            fprintf(stderr, "Автопілот закрив з'єднання\n");
            return -1;           /* TCP: 0 байтів = інша сторона відключилась */
        } else if (n < 0 && errno != EAGAIN && errno != EINTR) {
            fprintf(stderr, "Помилка читання: %s\n", strerror(errno));
            return -1;
        } else if (p.revents & POLLHUP) {
            return -1;
        }
    }
}
