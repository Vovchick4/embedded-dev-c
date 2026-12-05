/*
 * Урок 14. Приймач телеметрії для ПК (Linux / macOS / WSL): читає послідовний порт (POSIX termios),
 * розпізнає і текстові рядки "TEL,...", і бінарні пакети, друкує дані й пише їх у CSV-файл.
 *
 * Збірка:   cmake -S . -B build && cmake --build build && ctest --test-dir build
 * Запуск:   ./build/telemetry_rx <порт> [--baud 115200] [--out telemetry.csv] [--count N]
 *   Linux / WSL:  ./build/telemetry_rx /dev/ttyUSB0
 *   macOS:        ./build/telemetry_rx /dev/cu.SLAB_USBtoUART   (або /dev/cu.usbserial-XXXX)
 * Зупинка — Ctrl+C (наприкінці друкується статистика).
 */
#define _DEFAULT_SOURCE   /* cfmakeraw() у glibc; на macOS доступна і так */

#include "protocol.h"

#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <termios.h>
#include <unistd.h>

static volatile sig_atomic_t g_stop = 0;

static void on_signal(int sig)
{
    (void)sig;
    g_stop = 1;
}

static speed_t baud_constant(long baud)
{
    switch (baud) {
    case 9600: return B9600;
    case 19200: return B19200;
    case 38400: return B38400;
    case 57600: return B57600;
    case 115200: return B115200;
    case 230400: return B230400;
    default: return 0;
    }
}

/* Відкрити порт у «сирому» режимі: без перетворень символів, без луни, 8N1 */
static int open_serial(const char *path, long baud)
{
    int fd = open(path, O_RDWR | O_NOCTTY);
    if (fd < 0) {
        fprintf(stderr, "Не можу відкрити %s: %s\n", path, strerror(errno));
        return -1;
    }
    struct termios tty;
    if (tcgetattr(fd, &tty) != 0) {
        fprintf(stderr, "tcgetattr: %s (це точно послідовний порт?)\n", strerror(errno));
        close(fd);
        return -1;
    }
    cfmakeraw(&tty);                     /* сирий режим: байти як є */
    tty.c_cflag |= (CLOCAL | CREAD);     /* ігнорувати лінії модему, дозволити читання */
    tty.c_cflag &= ~CSTOPB;              /* 1 стоп-біт */
    tty.c_cc[VMIN] = 0;                  /* read() повертається, навіть якщо даних немає... */
    tty.c_cc[VTIME] = 2;                 /* ...через 0.2 с — щоб помітити Ctrl+C */
    speed_t speed = baud_constant(baud);
    cfsetispeed(&tty, speed);
    cfsetospeed(&tty, speed);
    if (tcsetattr(fd, TCSANOW, &tty) != 0) {
        fprintf(stderr, "tcsetattr: %s\n", strerror(errno));
        close(fd);
        return -1;
    }
    tcflush(fd, TCIFLUSH);               /* викинути те, що накопичилось до запуску */
    return fd;
}

typedef struct {
    long ok;
    long bad;
    long lost;
    bool have_seq;
    unsigned last_seq;
} Stats;

static void handle_packet(const Telemetry *t, Stats *st, FILE *csv)
{
    if (st->have_seq) {
        unsigned expected = (st->last_seq + 1U) & 0xFFFFU;   /* seq — 16 біт, після 65535 іде 0 */
        if (t->seq != expected) {
            st->lost += (long)((t->seq - expected) & 0xFFFFU);
        }
    }
    st->have_seq = true;
    st->last_seq = t->seq;
    st->ok++;

    bool imu = (t->flags & 0x01U) != 0;
    bool baro = (t->flags & 0x02U) != 0;
    bool fix = (t->flags & 0x04U) != 0;
    printf("#%u t=%lu мс  крен %.2f  тангаж %.2f  висота %.2f м  GPS %s%.7f, %.7f  супутн. %u%s%s\n",
           t->seq, t->time_ms, t->roll_deg, t->pitch_deg, t->alt_m, fix ? "" : "(немає фіксу) ",
           t->lat, t->lon, t->sats, imu ? "" : "  [IMU --]", baro ? "" : "  [BARO --]");
    fprintf(csv, "%u,%lu,%.2f,%.2f,%.2f,%.7f,%.7f,%u,%d,%d,%d\n", t->seq, t->time_ms, t->roll_deg,
            t->pitch_deg, t->alt_m, t->lat, t->lon, t->sats, imu, baro, fix);
    fflush(csv);
    fflush(stdout);
}

static void usage(void)
{
    fprintf(stderr, "Використання: telemetry_rx <порт> [--baud 115200] [--out telemetry.csv] [--count N]\n"
                    "  Linux/WSL: /dev/ttyUSB0    macOS: /dev/cu.SLAB_USBtoUART\n");
}

int main(int argc, char **argv)
{
    if (argc < 2) {
        usage();
        return 2;
    }
    const char *port = argv[1];
    long baud = 115200;
    const char *out_path = "telemetry.csv";
    long max_count = 0;   /* 0 — без обмеження */
    for (int i = 2; i < argc; i++) {
        if (strcmp(argv[i], "--baud") == 0 && i + 1 < argc) {
            baud = atol(argv[++i]);
        } else if (strcmp(argv[i], "--out") == 0 && i + 1 < argc) {
            out_path = argv[++i];
        } else if (strcmp(argv[i], "--count") == 0 && i + 1 < argc) {
            max_count = atol(argv[++i]);
        } else {
            usage();
            return 2;
        }
    }
    if (baud_constant(baud) == 0) {
        fprintf(stderr, "Непідтримувана швидкість: %ld\n", baud);
        return 2;
    }

    int fd = open_serial(port, baud);
    if (fd < 0) {
        return 1;
    }
    FILE *csv = fopen(out_path, "w");
    if (csv == NULL) {
        fprintf(stderr, "Не можу створити %s: %s\n", out_path, strerror(errno));
        close(fd);
        return 1;
    }
    fprintf(csv, "seq,time_ms,roll_deg,pitch_deg,alt_m,lat,lon,sats,imu_ok,baro_ok,gps_fix\n");

    struct sigaction sa;
    memset(&sa, 0, sizeof sa);
    sa.sa_handler = on_signal;
    sigaction(SIGINT, &sa, NULL);
    sigaction(SIGTERM, &sa, NULL);

    printf("Слухаю %s на %ld бод, пишу в %s (Ctrl+C — стоп)\n", port, baud, out_path);
    fflush(stdout);

    BinaryParser binary;
    rx_binary_init(&binary);
    char line[256];
    size_t line_len = 0;
    Stats st = {0, 0, 0, false, 0};
    uint8_t buf[256];

    while (!g_stop && (max_count == 0 || st.ok < max_count)) {
        ssize_t n = read(fd, buf, sizeof buf);
        if (n < 0) {
            if (errno == EINTR) {
                continue;
            }
            fprintf(stderr, "Помилка читання: %s\n", strerror(errno));
            break;
        }
        for (ssize_t i = 0; i < n && (max_count == 0 || st.ok < max_count); i++) {
            uint8_t b = buf[i];
            Telemetry t;
            /* 1) Бінарний автомат: у тексті немає байта 0xAA, тож текст його не збиває */
            int r = rx_binary_feed(&binary, b, &t);
            if (r == 1) {
                handle_packet(&t, &st, csv);
            } else if (r == -1) {
                st.bad++;
            }
            if (r != 0) {
                line_len = 0;      /* байти бінарного пакета не мають потрапити в текстовий рядок */
                continue;
            }
            /* 2) Текстові рядки: збираємо до '\n'; надто довгі — сміття, відкидаємо */
            if (b == '\n') {
                if (line_len > 0 && line[line_len - 1] == '\r') {
                    line_len--;
                }
                line[line_len] = '\0';
                /* Рядок міг початися зі сміття (половина бінарного пакета, лог завантаження):
                   шукаємо в ньому ОСТАННЄ входження "TEL," і розбираємо звідти */
                size_t start = 0;
                for (size_t k = 0; k + 4 <= line_len; k++) {
                    if (memcmp(&line[k], "TEL,", 4) == 0) {
                        start = k;
                    }
                }
                int tr = rx_parse_text_line(line + start, &t);
                if (tr == 1) {
                    handle_packet(&t, &st, csv);
                } else if (tr == -1) {
                    st.bad++;
                }
                line_len = 0;
            } else if (line_len + 1 < sizeof line) {
                line[line_len++] = (char)b;
            } else {
                line_len = 0;
            }
        }
    }

    close(fd);
    fclose(csv);
    printf("\nСтатистика: прийнято %ld, з помилкою CRC/формату %ld, втрачено %ld\n", st.ok, st.bad, st.lost);
    return 0;
}
