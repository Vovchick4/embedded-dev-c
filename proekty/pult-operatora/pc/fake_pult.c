/* «Уявний» пульт — для викладача або якщо плати ще немає.
 *
 * Створює віртуальний послідовний порт (псевдотермінал, pty) і поводиться як справжній
 * пульт: раз на секунду шле ALT, а кнопки «натискаються» з клавіатури.
 *
 *   Термінал 1:  ./scripts/run_sitl.sh
 *   Термінал 2:  ./scripts/run_fake_pult.sh      -> надрукує, наприклад, /dev/pts/5
 *   Термінал 3:  ./scripts/run.sh /dev/pts/5
 *
 * Команди (набери і натисни Enter):
 *   t        кнопка ЗЛІТ
 *   l        кнопка ПОСАДКА
 *   r        кнопка ДОДОМУ
 *   a 30     ручка на 30 м
 *   s        «висмикнути кабель»: пульт замовкає (перевірка failsafe); ще раз s — повернути
 *   q        вийти
 */
#define _XOPEN_SOURCE 700         /* posix_openpt, grantpt, unlockpt, ptsname */
#define _DEFAULT_SOURCE           /* Linux: прапорці termios */
#define _DARWIN_C_SOURCE          /* macOS: те саме */

#include <errno.h>
#include <fcntl.h>
#include <poll.h>
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <termios.h>
#include <time.h>
#include <unistd.h>

static int master_fd = -1;
static bool silent = false;

static double now_s(void)
{
    struct timespec ts;
    clock_gettime(CLOCK_MONOTONIC, &ts);
    return (double)ts.tv_sec + (double)ts.tv_nsec / 1e9;
}

/* Надіслати рядок «по кабелю» (якщо кабель не «висмикнуто»). */
static void send_line(const char *text, bool show)
{
    if (silent) {
        return;
    }
    char data[64];
    int len = snprintf(data, sizeof(data), "%s\n", text);
    if (write(master_fd, data, (size_t)len) < 0 && errno != EAGAIN) {
        perror("write");
    }
    if (show) {
        printf("  -> %s\n", text);
    }
}

/* Вимкнути «луну» й обробку символів на нашому кінці pty — інакше пульт чув би сам себе. */
static void make_raw(int fd)
{
    struct termios tty;
    if (tcgetattr(fd, &tty) != 0) {
        return;
    }
    tty.c_iflag &= ~(tcflag_t)(IGNBRK | BRKINT | PARMRK | ISTRIP | INLCR | IGNCR | ICRNL | IXON);
    tty.c_oflag &= ~(tcflag_t)OPOST;
    tty.c_lflag &= ~(tcflag_t)(ECHO | ECHONL | ICANON | ISIG | IEXTEN);
    tty.c_cflag &= ~(tcflag_t)(CSIZE | PARENB);
    tty.c_cflag |= CS8;
    tcsetattr(fd, TCSANOW, &tty);
}

int main(void)
{
    setvbuf(stdout, NULL, _IOLBF, 0);

    /* Пара «master/slave»: ми пишемо й читаємо master, а міст відкриває slave як звичайний порт. */
    master_fd = posix_openpt(O_RDWR | O_NOCTTY);
    if (master_fd < 0 || grantpt(master_fd) != 0 || unlockpt(master_fd) != 0) {
        perror("posix_openpt");
        return 1;
    }
    const char *slave_name = ptsname(master_fd);
    /* Тримаємо slave відкритим самі: тоді порт не «зникає», поки міст перепідключається. */
    int slave_fd = open(slave_name, O_RDWR | O_NOCTTY);
    if (slave_fd < 0) {
        perror("open slave");
        return 1;
    }
    make_raw(slave_fd);
    fcntl(master_fd, F_SETFL, fcntl(master_fd, F_GETFL) | O_NONBLOCK);

    printf("Уявний пульт готовий. Порт: %s\n", slave_name);
    printf("Команди: t (зліт), l (посадка), r (додому), a 30 (висота), s (тиша), q (вийти)\n\n");

    int target_alt = 10;
    double last_alt_s = 0;
    char incoming[512];
    size_t incoming_len = 0;

    send_line("HELLO PULT v1", true);

    bool running = true;
    while (running) {
        struct pollfd fds[2] = {{master_fd, POLLIN, 0}, {STDIN_FILENO, POLLIN, 0}};
        poll(fds, 2, 100);

        /* Що прислав міст */
        if (fds[0].revents & POLLIN) {
            ssize_t n = read(master_fd, incoming + incoming_len, sizeof(incoming) - 1 - incoming_len);
            if (n > 0) {
                incoming_len += (size_t)n;
                incoming[incoming_len] = '\0';
                char *nl;
                while ((nl = strchr(incoming, '\n')) != NULL) {
                    *nl = '\0';
                    if (incoming[0] != '\0' && !silent) {
                        printf("  <- %s\n", incoming);
                    }
                    size_t used = (size_t)(nl - incoming) + 1;
                    memmove(incoming, nl + 1, incoming_len - used + 1);
                    incoming_len -= used;
                }
                if (incoming_len >= sizeof(incoming) - 1) {
                    incoming_len = 0;          /* сміття без \n */
                }
            }
        }

        /* Що набрали на клавіатурі */
        if (fds[1].revents & (POLLIN | POLLHUP)) {
            char cmd[64];
            if (fgets(cmd, sizeof(cmd), stdin) == NULL) {
                break;                         /* кінець вводу (Ctrl+D) — виходимо */
            }
            cmd[strcspn(cmd, "\r\n")] = '\0';
            if (strcmp(cmd, "q") == 0) {
                running = false;
            } else if (strcmp(cmd, "t") == 0) {
                send_line("BTN TAKEOFF", true);
            } else if (strcmp(cmd, "l") == 0) {
                send_line("BTN LAND", true);
            } else if (strcmp(cmd, "r") == 0) {
                send_line("BTN RTL", true);
            } else if (strncmp(cmd, "a ", 2) == 0) {
                char *end;
                long alt = strtol(cmd + 2, &end, 10);
                if (end == cmd + 2) {
                    printf("Приклад: a 30\n");
                } else {
                    target_alt = (int)(alt < 5 ? 5 : (alt > 50 ? 50 : alt));
                    char line[16];
                    snprintf(line, sizeof(line), "ALT %d", target_alt);
                    send_line(line, true);
                }
            } else if (strcmp(cmd, "s") == 0) {
                silent = !silent;
                printf(silent ? "ПУЛЬТ МОВЧИТЬ (кабель «висмикнуто»)\n" : "Пульт знову на зв'язку\n");
            } else if (cmd[0] != '\0') {
                printf("Не знаю такої команди. t / l / r / a 30 / s / q\n");
            }
        }

        /* «Пульс»: ALT раз на секунду — без друку, щоб не засмічувати екран. */
        if (now_s() - last_alt_s >= 1.0) {
            char line[16];
            snprintf(line, sizeof(line), "ALT %d", target_alt);
            send_line(line, false);
            last_alt_s = now_s();
        }
    }
    close(slave_fd);
    close(master_fd);
    return 0;
}
