// Урок 1. Вправи: права доступу, сигнали, "grep/uniq" і PATH своїми руками.
// Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
// РОЗВ'ЯЗОК для викладача
#include <stdbool.h>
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

// Вправа 1 (★). Права як у `ls -l` (9 символів) -> вісімкове число, як для chmod.
// "rwxr-x---" -> 0750 (у C число з нулем попереду — вісімкове: 0750 == 488).
// Кожна трійка: r = 4, w = 2, x = 1, '-' = 0. Якщо рядок не з 9 символів — повернути -1.
int perms_to_octal(const char *perms)
{
    if (strlen(perms) != 9) {
        return -1;
    }
    int mode = 0;
    for (int i = 0; i < 9; i++) {
        mode <<= 1;
        if (perms[i] != '-') {
            mode |= 1;
        }
    }
    return mode;
}

// Вправа 2 (★★). Навпаки: 0644 -> "rw-r--r--". Підказка: (mode >> 6) & 7 — права власника.
// Результат записати в out (мінімум 10 байтів: 9 символів + '\0').
void octal_to_perms(int mode, char out[10])
{
    const char letters[] = "rwx";
    for (int i = 0; i < 9; i++) {
        int bit = 8 - i;
        out[i] = ((mode >> bit) & 1) ? letters[i % 3] : '-';
    }
    out[9] = '\0';
}

// Вправа 3 (★). Номер сигналу за назвою (як у `kill -l`):
// SIGHUP 1, SIGINT 2, SIGKILL 9, SIGTERM 15. Інша назва -> -1.
int signal_number(const char *name)
{
    static const struct {
        const char *name;
        int number;
    } table[] = {{"SIGHUP", 1}, {"SIGINT", 2}, {"SIGKILL", 9}, {"SIGTERM", 15}};
    for (size_t i = 0; i < sizeof(table) / sizeof(table[0]); i++) {
        if (strcmp(name, table[i].name) == 0) {
            return table[i].number;
        }
    }
    return -1;
}

// Вправа 4 (★). Аналог `grep -c word`: скільки з count рядків МІСТЯТЬ слово word.
// Підказка: strstr.
int count_matches(const char *const lines[], int count, const char *word)
{
    int matches = 0;
    for (int i = 0; i < count; i++) {
        if (strstr(lines[i], word) != NULL) {
            matches++;
        }
    }
    return matches;
}

// Вправа 5 (★★). Аналог `awk '{print $N}' | sort | uniq -c`:
// для кожного рядка взяти поле номер field (з 1, розділювач — пробіли) і порахувати,
// скільки разів зустрілось кожне значення. Рядки, де полів менше, пропустити.
// Результат — у масив out (не більше max_out різних значень), повернути кількість різних значень.
// Поле довше за 31 символ обрізати до 31.
typedef struct {
    char value[32];
    int count;
} FieldCount;

int count_field(const char *const lines[], int count, int field, FieldCount out[], int max_out)
{
    int used = 0;
    for (int i = 0; i < count; i++) {
        const char *p = lines[i];
        int index = 0;
        char word[32] = "";
        bool found = false;
        while (*p != '\0') {
            while (*p == ' ') {
                p++;
            }
            if (*p == '\0') {
                break;
            }
            const char *start = p;
            while (*p != '\0' && *p != ' ') {
                p++;
            }
            index++;
            if (index == field) {
                size_t len = (size_t)(p - start);
                if (len > 31) {
                    len = 31;
                }
                memcpy(word, start, len);
                word[len] = '\0';
                found = true;
                break;
            }
        }
        if (!found) {
            continue;
        }
        int k = 0;
        while (k < used && strcmp(out[k].value, word) != 0) {
            k++;
        }
        if (k == used) {
            if (used == max_out) {
                continue;
            }
            strcpy(out[used].value, word);
            out[used].count = 0;
            used++;
        }
        out[k].count++;
    }
    return used;
}

// Допоміжна (готова): скільки разів значення value є в результаті count_field. Немає — 0.
int field_count_of(const FieldCount counts[], int n, const char *value)
{
    for (int i = 0; i < n; i++) {
        if (strcmp(counts[i].value, value) == 0) {
            return counts[i].count;
        }
    }
    return 0;
}

// Вправа 6 (★★★). Як оболонка шукає програму (`which`).
// path_var — рядок як $PATH: "/usr/local/bin:/usr/bin:/bin".
// existing — масив з n_existing повних шляхів файлів, що існують: {"/usr/bin/gcc", ...}.
// Записати в out (розмір out_size) ПЕРШИЙ шлях каталог + "/" + program, що є в existing,
// і повернути true. Немає — out = "" і false. Порожні елементи PATH (дві двокрапки підряд) пропускати.
bool find_in_path(const char *path_var, const char *const existing[], int n_existing, const char *program,
                  char *out, size_t out_size)
{
    out[0] = '\0';
    const char *p = path_var;
    while (true) {
        const char *colon = strchr(p, ':');
        size_t len = colon != NULL ? (size_t)(colon - p) : strlen(p);
        if (len > 0) {
            char candidate[256];
            int written = snprintf(candidate, sizeof(candidate), "%.*s/%s", (int)len, p, program);
            if (written > 0 && (size_t)written < sizeof(candidate)) {
                for (int i = 0; i < n_existing; i++) {
                    if (strcmp(existing[i], candidate) == 0 && (size_t)written < out_size) {
                        strcpy(out, candidate);
                        return true;
                    }
                }
            }
        }
        if (colon == NULL) {
            break;
        }
        p = colon + 1;
    }
    return false;
}

int main(void)
{
    check(perms_to_octal("rwxr-x---") == 0750, "1: rwxr-x--- == 0750");
    check(perms_to_octal("rw-r--r--") == 0644, "1: rw-r--r-- == 0644");
    check(perms_to_octal("---------") == 0, "1: --------- == 0");
    check(perms_to_octal("rwx") == -1, "1: закороткий рядок -> -1");

    char perms[10];
    octal_to_perms(0755, perms);
    check(strcmp(perms, "rwxr-xr-x") == 0, "2: 0755 -> rwxr-xr-x");
    octal_to_perms(0600, perms);
    check(strcmp(perms, "rw-------") == 0, "2: 0600 -> rw------- (приватний ключ ssh)");
    octal_to_perms(0, perms);
    check(strcmp(perms, "---------") == 0, "2: 0 -> ---------");

    check(signal_number("SIGTERM") == 15, "3: SIGTERM == 15");
    check(signal_number("SIGKILL") == 9, "3: SIGKILL == 9");
    check(signal_number("SIGINT") == 2 && signal_number("SIGHUP") == 1, "3: SIGINT == 2, SIGHUP == 1");
    check(signal_number("SIGFLY") == -1, "3: невідомий сигнал -> -1");

    const char *const log[] = {
        "10:00:21 WARN  GPS   low sats=5",
        "10:00:23 ERROR GPS   fix lost",
        "10:00:33 ERROR LINK  heartbeat timeout",
        "10:00:40 WARN  BATT  low voltage",
        "10:00:44 ERROR LINK  heartbeat timeout",
        "short",
    };
    const int log_len = (int)(sizeof(log) / sizeof(log[0]));
    check(count_matches(log, log_len, "ERROR") == 3, "4: ERROR зустрічається в 3 рядках");
    check(count_matches(log, log_len, "timeout") == 2, "4: timeout у 2 рядках");
    check(count_matches(log, 0, "ERROR") == 0, "4: порожній лог -> 0");

    FieldCount counts[8];
    int n = count_field(log, log_len, 3, counts, 8);
    check(n == 3 && field_count_of(counts, n, "GPS") == 2 && field_count_of(counts, n, "LINK") == 2 &&
              field_count_of(counts, n, "BATT") == 1,
          "5: поле 3 — GPS 2, LINK 2, BATT 1 (рядок 'short' пропущено)");
    n = count_field(log, log_len, 2, counts, 8);
    check(field_count_of(counts, n, "ERROR") == 3 && field_count_of(counts, n, "WARN") == 2,
          "5: поле 2 — ERROR 3, WARN 2");
    n = count_field(log, log_len, 1, counts, 8);
    check(field_count_of(counts, n, "short") == 1, "5: поле 1 є навіть у короткому рядку");

    const char *const files[] = {"/usr/bin/gcc", "/usr/local/bin/cmake", "/usr/bin/cmake", "/bin/ls"};
    const char *path = "/home/oleh/bin:/usr/local/bin:/usr/bin::/bin";
    char found[128];
    check(find_in_path(path, files, 4, "gcc", found, sizeof(found)) && strcmp(found, "/usr/bin/gcc") == 0,
          "6: gcc знайдено в /usr/bin");
    check(find_in_path(path, files, 4, "cmake", found, sizeof(found)) && strcmp(found, "/usr/local/bin/cmake") == 0,
          "6: перемагає ПЕРШИЙ каталог у PATH");
    check(find_in_path(path, files, 4, "ls", found, sizeof(found)) && strcmp(found, "/bin/ls") == 0,
          "6: порожній елемент PATH не заважає");
    check(!find_in_path(path, files, 4, "tcpdump", found, sizeof(found)) && found[0] == '\0',
          "6: немає -> false і порожній рядок");
    check(!find_in_path("", files, 4, "ls", found, sizeof(found)), "6: порожній PATH -> false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
