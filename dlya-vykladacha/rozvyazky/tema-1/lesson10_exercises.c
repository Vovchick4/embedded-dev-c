/* РОЗВ'ЯЗОК (для викладача). */
/* Урок 10. Вправи: вказівники, купа і статична пам'ять.
   Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
   Порада: збери ще й з санітайзером, він підкаже про помилки з пам'яттю:
   gcc -std=c11 -Wall -Wextra -g -fsanitize=address,undefined exercises.c -o exercises */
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

/* Вправа 1 (★): записати value за вказівником p і повернути true.
   Якщо p == NULL — нічого не робити і повернути false. */
bool write_value(int *p, int value)
{
    if (p == NULL) {
        return false;
    }
    *p = value;
    return true;
}

/* Вправа 2 (★★): сума count елементів масиву data.
   Якщо data == NULL або count == 0 — поверни 0. */
long sum_array(const int *data, size_t count)
{
    if (data == NULL) {
        return 0;
    }
    long sum = 0;
    for (size_t i = 0; i < count; i++) {
        sum += data[i];
    }
    return sum;
}

/* Вправа 3 (★★): знайти перший елемент, що дорівнює value, і повернути ВКАЗІВНИК на нього
   (щоб через нього можна було змінити елемент). Не знайдено — NULL. */
int *find_first(int *data, size_t count, int value)
{
    for (size_t i = 0; i < count; i++) {
        if (data[i] == value) {
            return &data[i];
        }
    }
    return NULL;
}

/* Вправа 4 (★★): виділити в купі масив з count елементів int, заповнити всі значенням
   value і повернути вказівник. Звільняє пам'ять той, хто викликав (free).
   Якщо count == 0 або malloc повернув NULL — поверни NULL. */
int *make_filled(size_t count, int value)
{
    if (count == 0) {
        return NULL;
    }
    int *arr = malloc(count * sizeof(int));
    if (arr == NULL) {
        return NULL;
    }
    for (size_t i = 0; i < count; i++) {
        arr[i] = value;
    }
    return arr;
}

/* Вправа 5 (★★): зробити копію рядка в купі (malloc на strlen + 1 байт, strcpy).
   Якщо text == NULL — поверни NULL. Звільняє пам'ять той, хто викликав. */
char *copy_string(const char *text)
{
    if (text == NULL) {
        return NULL;
    }
    char *copy = malloc(strlen(text) + 1);
    if (copy == NULL) {
        return NULL;
    }
    strcpy(copy, text);
    return copy;
}

/* Динамічний масив цілих: росте через realloc */
typedef struct {
    int *data;
    size_t count;
    size_t capacity;
} IntVec;

/* Вправа 6 (★★★): додати value в кінець. Якщо місця немає — збільшити місткість
   удвічі (з 0 — до 4) через realloc. Якщо realloc повернув NULL — повернути false,
   старі дані не втратити. Успіх — true. */
bool intvec_push(IntVec *v, int value)
{
    if (v->count == v->capacity) {
        size_t new_cap = v->capacity == 0 ? 4 : v->capacity * 2;
        int *bigger = realloc(v->data, new_cap * sizeof(int));
        if (bigger == NULL) {
            return false;
        }
        v->data = bigger;
        v->capacity = new_cap;
    }
    v->data[v->count] = value;
    v->count++;
    return true;
}

/* Звільнити пам'ять і обнулити поля (готова функція). */
void intvec_free(IntVec *v)
{
    free(v->data);
    v->data = NULL;
    v->count = 0;
    v->capacity = 0;
}

/* Пул на 4 пакети телеметрії - замість malloc/free.
   Пам'ять виділена заздалегідь (масив slots), пул лише "видає" і "забирає" комірки. */
#define PACKET_POOL_SIZE 4
typedef struct {
    char payload[24];
} Packet;

typedef struct {
    Packet slots[PACKET_POOL_SIZE];
    bool used[PACKET_POOL_SIZE];
} PacketPool;

/* Вправа 7 (★★★): пул.
   pool_init - позначити всі комірки вільними.
   pool_take - знайти вільну комірку, позначити зайнятою, повернути вказівник на неї;
               якщо вільних немає — NULL.
   pool_give_back - повернути комірку в пул; якщо p == NULL або p не з цього пулу — false. */
void pool_init(PacketPool *pool)
{
    for (int i = 0; i < PACKET_POOL_SIZE; i++) {
        pool->used[i] = false;
    }
}

Packet *pool_take(PacketPool *pool)
{
    for (int i = 0; i < PACKET_POOL_SIZE; i++) {
        if (!pool->used[i]) {
            pool->used[i] = true;
            return &pool->slots[i];
        }
    }
    return NULL;
}

bool pool_give_back(PacketPool *pool, Packet *p)
{
    if (p == NULL) {
        return false;
    }
    for (int i = 0; i < PACKET_POOL_SIZE; i++) {
        if (p == &pool->slots[i]) {
            pool->used[i] = false;
            return true;
        }
    }
    return false;
}

int main(void)
{
    int x = 0;
    check(write_value(&x, 42) && x == 42, "write_value(&x, 42)");
    check(!write_value(NULL, 1), "write_value(NULL) == false");

    int rpm[] = {5200, 5150, 5300, 5250};
    check(sum_array(rpm, 4) == 20900, "sum_array(rpm, 4) == 20900");
    check(sum_array(NULL, 4) == 0 && sum_array(rpm, 0) == 0, "sum_array(NULL / 0) == 0");

    int *found = find_first(rpm, 4, 5300);
    check(found == &rpm[2], "find_first(5300) -> &rpm[2]");
    if (found != NULL) {
        *found = 5000;
    }
    check(rpm[2] == 5000, "зміна через знайдений вказівник");
    check(find_first(rpm, 4, 1) == NULL, "find_first(немає) == NULL");

    int *filled = make_filled(5, 7);
    check(filled != NULL && filled[0] == 7 && filled[4] == 7, "make_filled(5, 7)");
    free(filled);
    check(make_filled(0, 7) == NULL, "make_filled(0) == NULL");

    char *copy = copy_string("SKY-1");
    check(copy != NULL && strcmp(copy, "SKY-1") == 0, "copy_string(\"SKY-1\")");
    free(copy);
    check(copy_string(NULL) == NULL, "copy_string(NULL) == NULL");

    IntVec v = {NULL, 0, 0};
    bool all_ok = true;
    for (int i = 0; i < 10; i++) {
        all_ok = all_ok && intvec_push(&v, i * i);
    }
    check(all_ok && v.count == 10 && v.capacity == 16 && v.data[9] == 81, "intvec_push x10: count 10, capacity 16");
    intvec_free(&v);

    PacketPool pool;
    pool_init(&pool);
    Packet *taken[PACKET_POOL_SIZE];
    bool take_ok = true;
    for (int i = 0; i < PACKET_POOL_SIZE; i++) {
        taken[i] = pool_take(&pool);
        take_ok = take_ok && taken[i] != NULL;
    }
    check(take_ok && taken[0] != taken[1], "pool_take x4 - різні комірки");
    check(pool_take(&pool) == NULL, "pool_take(повний пул) == NULL");
    check(pool_give_back(&pool, taken[1]), "pool_give_back(taken[1])");
    check(pool_take(&pool) == taken[1], "pool_take після повернення видає ту саму комірку");
    Packet stranger;
    check(!pool_give_back(&pool, &stranger) && !pool_give_back(&pool, NULL), "pool_give_back(чужий / NULL) == false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
