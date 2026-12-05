// Урок 4. Вправи: MAC-таблиця, тег 802.1Q, access- і trunk-порти.
// Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
// РОЗВ'ЯЗОК для викладача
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

// Допоміжна (готова): чи однакові два масиви байтів.
static bool bytes_equal(const uint8_t *a, size_t a_len, const uint8_t *b, size_t b_len)
{
    return a_len == b_len && (a_len == 0 || memcmp(a, b, a_len) == 0);
}

#define MAC_TABLE_SIZE 16

// Вправа 1 (★). MAC-таблиця без VLAN: mac_table_learn запам'ятовує, за яким портом живе mac
// (новий порт перезаписує старий — пристрій переїхав; таблиця повна — новий MAC не додається),
// mac_table_lookup повертає порт або -1.
typedef struct {
    char mac[MAC_TABLE_SIZE][18];
    int port[MAC_TABLE_SIZE];
    int count;
} MacTable;

void mac_table_init(MacTable *t)
{
    t->count = 0;
}

void mac_table_learn(MacTable *t, const char *mac, int port)
{
    for (int i = 0; i < t->count; i++) {
        if (strcmp(t->mac[i], mac) == 0) {
            t->port[i] = port;
            return;
        }
    }
    if (t->count < MAC_TABLE_SIZE) {
        snprintf(t->mac[t->count], sizeof(t->mac[0]), "%s", mac);
        t->port[t->count] = port;
        t->count++;
    }
}

int mac_table_lookup(const MacTable *t, const char *mac)
{
    for (int i = 0; i < t->count; i++) {
        if (strcmp(t->mac[i], mac) == 0) {
            return t->port[i];
        }
    }
    return -1;
}

// Вправа 2 (★★). Рішення комутатора (один VLAN). Порти — ports (n_ports штук, за зростанням).
// Кадр прийшов на in_port. Спершу вивчи src. Далі: dst == "ff:ff:ff:ff:ff:ff" або невідомий ->
// усі порти, крім in_port (у порядку зростання); відомий -> тільки його порт; якщо він == in_port ->
// нікуди (відкинути). Порти записати в out, повернути їх кількість.
int forward(MacTable *table, const int ports[], int n_ports, int in_port, const char *src, const char *dst,
            int out[])
{
    mac_table_learn(table, src, in_port);
    int known = mac_table_lookup(table, dst);
    if (strcmp(dst, "ff:ff:ff:ff:ff:ff") != 0 && known != -1) {
        if (known == in_port) {
            return 0;
        }
        out[0] = known;
        return 1;
    }
    int count = 0;
    for (int i = 0; i < n_ports; i++) {
        if (ports[i] != in_port) {
            out[count++] = ports[i];
        }
    }
    return count;
}

// Вправа 3 (★★). Тег 802.1Q стоїть після двох MAC (байти 12..15):
//   байти 12-13 = 0x81 0x00 (TPID), байти 14-15 = TCI: PCP (3 біти пріоритету) | DEI (1) | VID (12 біт).
// Якщо тег є: tagged = true, vid, pcp. Якщо ні (або кадр коротший за 16 байтів): tagged = false.
typedef struct {
    bool tagged;
    unsigned vid;
    unsigned pcp;
} VlanTag;

VlanTag parse_vlan_tag(const uint8_t *frame, size_t len)
{
    VlanTag t = {false, 0, 0};
    if (len < 16 || frame[12] != 0x81 || frame[13] != 0x00) {
        return t;
    }
    unsigned tci = ((unsigned)frame[14] << 8) | frame[15];
    t.tagged = true;
    t.pcp = tci >> 13;
    t.vid = tci & 0x0FFFu;
    return t;
}

// Вправа 4 (★★). Вставити тег 0x8100 + TCI після 12 байтів MAC-адрес: записати новий кадр в out
// (розмір out_size) і повернути його довжину. vid 1..4094, pcp 0..7; невірні значення, кадр коротший
// за 14 байтів або out замалий -> скопіювати кадр в out без змін (якщо вміщається) і повернути len.
size_t add_vlan_tag(const uint8_t *frame, size_t len, unsigned vid, unsigned pcp, uint8_t *out, size_t out_size)
{
    if (len < 14 || vid < 1 || vid > 4094 || pcp > 7 || len + 4 > out_size) {
        if (len <= out_size) {
            memcpy(out, frame, len);
        }
        return len;
    }
    unsigned tci = (pcp << 13) | vid;
    memcpy(out, frame, 12);
    out[12] = 0x81;
    out[13] = 0x00;
    out[14] = (uint8_t)(tci >> 8);
    out[15] = (uint8_t)(tci & 0xFF);
    memcpy(out + 16, frame + 12, len - 12);
    return len + 4;
}

// Вправа 5 (★). Прибрати тег (4 байти з 12-го), якщо він є: результат в out, повернути довжину.
// Без тегу — копія без змін. out має вміщати len байтів.
size_t strip_vlan_tag(const uint8_t *frame, size_t len, uint8_t *out)
{
    if (!parse_vlan_tag(frame, len).tagged) {
        memcpy(out, frame, len);
        return len;
    }
    memcpy(out, frame, 12);
    memcpy(out + 12, frame + 16, len - 16);
    return len - 4;
}

// Вправа 6 (★★★). Вихід кадру з порту комутатора. Кадр усередині комутатора належить VLAN vlan.
//   access-порт (trunk == false): пропускає лише свій access_vlan, кадр виходить БЕЗ тегу;
//   trunk-порт: пропускає VLAN зі списку allowed; native_vlan виходить без тегу, інші — з тегом (pcp = 0).
// Результат в out (розмір out_size), повернути довжину; кадр не пропускається -> 0.
// frame на вході — без тегу.
typedef struct {
    bool trunk;
    unsigned access_vlan;
    unsigned allowed[8];
    int allowed_count;
    unsigned native_vlan;
} PortConfig;

size_t egress(const PortConfig *port, const uint8_t *frame, size_t len, unsigned vlan, uint8_t *out,
              size_t out_size)
{
    if (len > out_size) {
        return 0;
    }
    if (!port->trunk) {
        if (vlan != port->access_vlan) {
            return 0;
        }
        memcpy(out, frame, len);
        return len;
    }
    bool allowed = false;
    for (int i = 0; i < port->allowed_count; i++) {
        if (port->allowed[i] == vlan) {
            allowed = true;
        }
    }
    if (!allowed) {
        return 0;
    }
    if (vlan == port->native_vlan) {
        memcpy(out, frame, len);
        return len;
    }
    return add_vlan_tag(frame, len, vlan, 0, out, out_size);
}

int main(void)
{
    MacTable t;
    mac_table_init(&t);
    check(mac_table_lookup(&t, "02:00:00:00:00:01") == -1, "1: порожня таблиця -> -1");
    mac_table_learn(&t, "02:00:00:00:00:01", 3);
    check(mac_table_lookup(&t, "02:00:00:00:00:01") == 3, "1: вивчили порт 3");
    mac_table_learn(&t, "02:00:00:00:00:01", 5);
    check(mac_table_lookup(&t, "02:00:00:00:00:01") == 5, "1: пристрій переїхав на порт 5");

    MacTable sw;
    mac_table_init(&sw);
    const int ports[] = {1, 2, 3, 4};
    int out[4];
    int n = forward(&sw, ports, 4, 1, "aa:00:00:00:00:01", "aa:00:00:00:00:02", out);
    check(n == 3 && out[0] == 2 && out[1] == 3 && out[2] == 4, "2: невідомий адресат -> усі, крім вхідного");
    check(mac_table_lookup(&sw, "aa:00:00:00:00:01") == 1, "2: src вивчено");
    n = forward(&sw, ports, 4, 2, "aa:00:00:00:00:02", "aa:00:00:00:00:01", out);
    check(n == 1 && out[0] == 1, "2: відомий адресат -> тільки його порт");
    n = forward(&sw, ports, 4, 3, "aa:00:00:00:00:03", "ff:ff:ff:ff:ff:ff", out);
    check(n == 3 && out[0] == 1 && out[1] == 2 && out[2] == 4, "2: broadcast -> усі, крім вхідного");
    n = forward(&sw, ports, 4, 1, "aa:00:00:00:00:05", "aa:00:00:00:00:01", out);
    check(n == 0 && mac_table_lookup(&sw, "aa:00:00:00:00:05") == 1, "2: адресат за вхідним портом -> відкинути");

    const uint8_t plain[] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02, 0, 0, 0, 0, 0x01, 0x08, 0x06, 0xAB, 0xCD};
    const uint8_t tagged[] = {0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x02, 0,    0,    0,    0,    0x01,
                              0x81, 0x00, 0xA0, 0x0A, 0x08, 0x06, 0xAB, 0xCD};  // PCP 5, VID 10
    VlanTag v = parse_vlan_tag(tagged, sizeof(tagged));
    check(v.tagged && v.vid == 10 && v.pcp == 5, "3: тег VID 10, PCP 5");
    check(!parse_vlan_tag(plain, sizeof(plain)).tagged, "3: кадр без тегу");
    check(!parse_vlan_tag(tagged, 14).tagged, "3: закороткий кадр");
    const uint8_t max_vid[] = {0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0x81, 0x00, 0x1F, 0xFE};
    VlanTag m = parse_vlan_tag(max_vid, sizeof(max_vid));
    check(m.tagged && m.vid == 4094 && m.pcp == 0, "3: VID 4094 (DEI-біт не плутати з VID)");

    uint8_t buf[64];
    size_t len = add_vlan_tag(plain, sizeof(plain), 10, 5, buf, sizeof(buf));
    check(bytes_equal(buf, len, tagged, sizeof(tagged)), "4: додали тег VID 10, PCP 5");
    len = add_vlan_tag(plain, sizeof(plain), 4095, 0, buf, sizeof(buf));
    bool ok4095 = bytes_equal(buf, len, plain, sizeof(plain));
    len = add_vlan_tag(plain, sizeof(plain), 0, 0, buf, sizeof(buf));
    check(ok4095 && bytes_equal(buf, len, plain, sizeof(plain)), "4: VID 0 і 4095 недопустимі");
    len = add_vlan_tag(plain, sizeof(plain), 10, 8, buf, sizeof(buf));
    check(bytes_equal(buf, len, plain, sizeof(plain)), "4: PCP 8 недопустимий");

    len = strip_vlan_tag(tagged, sizeof(tagged), buf);
    check(bytes_equal(buf, len, plain, sizeof(plain)), "5: тег прибрано");
    len = strip_vlan_tag(plain, sizeof(plain), buf);
    check(bytes_equal(buf, len, plain, sizeof(plain)), "5: без тегу — без змін");

    PortConfig access = {false, 10, {0}, 0, 1};
    PortConfig trunk = {true, 1, {10, 20}, 2, 10};
    len = egress(&access, plain, sizeof(plain), 10, buf, sizeof(buf));
    check(bytes_equal(buf, len, plain, sizeof(plain)), "6: access VLAN 10 — кадр без тегу");
    check(egress(&access, plain, sizeof(plain), 20, buf, sizeof(buf)) == 0, "6: access VLAN 10 не пропускає VLAN 20");
    len = egress(&trunk, plain, sizeof(plain), 20, buf, sizeof(buf));
    VlanTag t20 = parse_vlan_tag(buf, len);
    check(t20.tagged && t20.vid == 20 && t20.pcp == 0, "6: trunk — VLAN 20 з тегом");
    len = egress(&trunk, plain, sizeof(plain), 10, buf, sizeof(buf));
    check(bytes_equal(buf, len, plain, sizeof(plain)), "6: trunk — native VLAN 10 без тегу");
    check(egress(&trunk, plain, sizeof(plain), 30, buf, sizeof(buf)) == 0, "6: trunk не пропускає VLAN 30");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
