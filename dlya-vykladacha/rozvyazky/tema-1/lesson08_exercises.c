/* РОЗВ'ЯЗОК (для викладача). */
/* Урок 8. Вправи: масиви і рядки.
   Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises */
#include <stdbool.h>
#include <stdio.h>
#include <stdlib.h>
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

/* Вправа 1 (★★): індекс максимального елемента. Для count == 0 поверни -1.
   Якщо максимумів кілька — індекс першого. */
int index_of_max(const int values[], size_t count)
{
    if (count == 0) {
        return -1;
    }
    size_t best = 0;
    for (size_t i = 1; i < count; i++) {
        if (values[i] > values[best]) {
            best = i;
        }
    }
    return (int)best;
}

/* Вправа 2 (★): скільки банок мають напругу НИЖЧЕ за поріг threshold. */
int count_below(const double cells[], size_t count, double threshold)
{
    int n = 0;
    for (size_t i = 0; i < count; i++) {
        if (cells[i] < threshold) {
            n++;
        }
    }
    return n;
}

/* Вправа 3 (★★): скопіювати в out тільки ті показання з in, що в межах [low, high].
   Порядок зберегти. Поверни, скільки елементів записано. Масив out має місце
   щонайменше на count елементів. */
size_t filter_range(const int in[], size_t count, int low, int high, int out[])
{
    size_t written = 0;
    for (size_t i = 0; i < count; i++) {
        if (in[i] >= low && in[i] <= high) {
            out[written] = in[i];
            written++;
        }
    }
    return written;
}

/* Вправа 4 (★★): перевести рядок у ВЕЛИКІ латинські літери ('a'..'z' -> 'A'..'Z') НА МІСЦІ.
   Інші символи не змінювати. Підказка: 'a' - 'A' == 32, символи можна порівнювати: c >= 'a'.
   Рядок закінчується символом '\0'. */
void to_upper_ascii(char *text)
{
    for (size_t i = 0; text[i] != '\0'; i++) {
        if (text[i] >= 'a' && text[i] <= 'z') {
            text[i] = (char)(text[i] - ('a' - 'A'));
        }
    }
}

/* Вправа 5 (★★): скільки полів у рядку, розділених символом sep.
   count_fields("ALT=1;BAT=2;GPS=1", ';') == 3, count_fields("", ';') == 0,
   count_fields("a;;b", ';') == 3 (порожнє поле теж поле). */
int count_fields(const char *line, char sep)
{
    if (line[0] == '\0') {
        return 0;
    }
    int fields = 1;
    for (size_t i = 0; line[i] != '\0'; i++) {
        if (line[i] == sep) {
            fields++;
        }
    }
    return fields;
}

/* Вправа 6 (★★): безпечно скопіювати src у dst розміром dst_size байтів.
   Результат ЗАВЖДИ закінчується '\0'. Якщо src не влазить — скопіюй скільки влізе
   і поверни false; якщо влізло повністю — true.
   Підказка: strncpy не ставить '\0', якщо рядок не влазить, — постав його сам. */
bool safe_copy(char *dst, size_t dst_size, const char *src)
{
    if (dst_size == 0) {
        return false;
    }
    /* Можна strncpy(dst, src, dst_size - 1) + dst[dst_size - 1] = '\0';
       тут - простий цикл, щоб було видно, що відбувається. */
    size_t i = 0;
    while (src[i] != '\0' && i < dst_size - 1) {
        dst[i] = src[i];
        i++;
    }
    dst[i] = '\0';
    return src[i] == '\0';
}

/* Вправа 7 (★★★): розібрати відсоток заряду з рядка СТРОГО через strtol.
   Рядок має містити тільки ціле число 0..100 (без пробілів і зайвих символів).
   Успіх: записати в *out і повернути true. Інакше — false, *out не чіпати.
   Підказка: char *end; long v = strtol(text, &end, 10);
   end == text — цифр не було; *end != '\0' — після числа є сміття. */
bool parse_percent(const char *text, int *out)
{
    char *end = NULL;
    long v = strtol(text, &end, 10);
    if (end == text || *end != '\0') {
        return false;
    }
    if (v < 0 || v > 100) {
        return false;
    }
    *out = (int)v;
    return true;
}

int main(void)
{
    int a[] = {3, 9, 2, 9, 1};
    check(index_of_max(a, 5) == 1, "index_of_max({3,9,2,9,1}) == 1");
    int neg[] = {-5, -2, -8};
    check(index_of_max(neg, 3) == 1, "index_of_max({-5,-2,-8}) == 1");
    check(index_of_max(a, 0) == -1, "index_of_max(порожній) == -1");

    double cells[] = {4.1, 3.6, 3.75, 3.2};
    check(count_below(cells, 4, 3.7) == 2, "count_below(4 банки, 3.7) == 2");
    check(count_below(cells, 4, 3.0) == 0, "count_below(4 банки, 3.0) == 0");

    int raw[] = {5, -3, 120, 40, 999, 0};
    int out[6] = {0};
    size_t n = filter_range(raw, 6, 0, 150, out);
    check(n == 4 && out[0] == 5 && out[1] == 120 && out[2] == 40 && out[3] == 0,
          "filter_range(.., 0, 150) -> {5, 120, 40, 0}");
    check(filter_range(raw, 0, 0, 150, out) == 0, "filter_range(порожній) == 0");

    char s1[] = "gps lost, alt=35m";
    to_upper_ascii(s1);
    check(strcmp(s1, "GPS LOST, ALT=35M") == 0, "to_upper_ascii(\"gps lost, alt=35m\")");
    char s2[] = "";
    to_upper_ascii(s2);
    check(strcmp(s2, "") == 0, "to_upper_ascii(\"\")");

    check(count_fields("ALT=1;BAT=2;GPS=1", ';') == 3, "count_fields(3 поля) == 3");
    check(count_fields("", ';') == 0, "count_fields(\"\") == 0");
    check(count_fields("a;;b", ';') == 3, "count_fields(\"a;;b\") == 3");
    check(count_fields("single", ';') == 1, "count_fields(\"single\") == 1");

    char dst[6] = "";
    check(safe_copy(dst, sizeof(dst), "SKY-1") && strcmp(dst, "SKY-1") == 0, "safe_copy(\"SKY-1\" у 6 байт)");
    check(!safe_copy(dst, sizeof(dst), "SKY-1234") && strcmp(dst, "SKY-1") == 0, "safe_copy(\"SKY-1234\" у 6 байт) обрізано");

    int p = -7;
    check(parse_percent("87", &p) && p == 87, "parse_percent(\"87\") == 87");
    check(parse_percent("0", &p) && p == 0, "parse_percent(\"0\") == 0");
    p = -7;
    check(!parse_percent("", &p) && p == -7, "parse_percent(\"\") -> false");
    check(!parse_percent("8x", &p) && p == -7, "parse_percent(\"8x\") -> false");
    check(!parse_percent("101", &p) && p == -7, "parse_percent(\"101\") -> false");
    check(!parse_percent("-5", &p) && p == -7, "parse_percent(\"-5\") -> false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
