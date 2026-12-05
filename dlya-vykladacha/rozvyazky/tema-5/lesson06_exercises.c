// Урок 6. Вправи: формат pcap і пошук MAVLink-повідомлень у потоці байтів.
// Збірка: gcc -std=c11 -Wall -Wextra exercises.c -o exercises && ./exercises
// Запускай з папки code/lesson06 — вправа 6 читає файл sitl_mavlink.pcap (або передай шлях аргументом).
// РОЗВ'ЯЗОК для викладача
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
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

// Вправа 1 (★). Прочитати 32-бітне число little-endian з b[pos..pos+3].
uint32_t read_u32le(const uint8_t *b, size_t pos)
{
    return (uint32_t)b[pos] | ((uint32_t)b[pos + 1] << 8) | ((uint32_t)b[pos + 2] << 16) |
           ((uint32_t)b[pos + 3] << 24);
}

// Вправа 2 (★★). Глобальний заголовок pcap (24 байти, little-endian):
//   0  magic (0xa1b2c3d4 — час у мікросекундах, 0xa1b23c4d — у наносекундах)
//   4  version_major (2 Б), 6 version_minor (2 Б), 8 thiszone (4), 12 sigfigs (4)
//   16 snaplen (4) — максимум байтів пакета, що зберігається
//   20 linktype (4) — 1 Ethernet, 0 "NULL" (loopback на macOS), 113 "Linux cooked" (tcpdump -i any)
// Повернути false, якщо менше 24 байтів або magic невідомий.
typedef struct {
    bool nanoseconds;
    unsigned version_major;
    unsigned version_minor;
    uint32_t snaplen;
    uint32_t linktype;
} PcapHeader;

bool parse_global_header(const uint8_t *file, size_t len, PcapHeader *h)
{
    if (len < 24) {
        return false;
    }
    uint32_t magic = read_u32le(file, 0);
    if (magic != 0xa1b2c3d4u && magic != 0xa1b23c4du) {
        return false;
    }
    h->nanoseconds = magic == 0xa1b23c4du;
    h->version_major = (unsigned)(file[4] | (file[5] << 8));
    h->version_minor = (unsigned)(file[6] | (file[7] << 8));
    h->snaplen = read_u32le(file, 16);
    h->linktype = read_u32le(file, 20);
    return true;
}

// Вправа 3 (★★). Записи пакетів після глобального заголовка: 16 байтів заголовка
// (ts_sec, ts_usec, incl_len, orig_len — по 4 Б LE) + incl_len байтів даних.
// Заповнити out (не більше max записів) усіма ЦІЛИМИ записами, кількість — у *count.
// data у Packet — вказівник усередину file (нічого не копіюємо), len — incl_len.
// Якщо останній запис обрізаний — не додавати його і повернути false. Записів більше за max — false.
// Усе гаразд — true. Файл без глобального заголовка — false.
typedef struct {
    uint32_t ts_sec;
    uint32_t ts_usec;
    uint32_t orig_len;
    const uint8_t *data;
    size_t len;
} Packet;

bool read_packets(const uint8_t *file, size_t len, Packet out[], int max, int *count)
{
    *count = 0;
    PcapHeader h;
    if (!parse_global_header(file, len, &h)) {
        return false;
    }
    size_t pos = 24;
    while (pos < len) {
        if (pos + 16 > len || *count == max) {
            return false;
        }
        uint32_t incl_len = read_u32le(file, pos + 8);
        if (incl_len > len - pos - 16) {
            return false;
        }
        Packet *p = &out[*count];
        p->ts_sec = read_u32le(file, pos);
        p->ts_usec = read_u32le(file, pos + 4);
        p->orig_len = read_u32le(file, pos + 12);
        p->data = file + pos + 16;
        p->len = incl_len;
        (*count)++;
        pos += 16 + incl_len;
    }
    return true;
}

// Вправа 4 (★). Сума розмірів даних усіх пакетів (поле len).
size_t total_bytes(const Packet packets[], int count)
{
    size_t sum = 0;
    for (int i = 0; i < count; i++) {
        sum += packets[i].len;
    }
    return sum;
}

// Вправа 5 (★★★). Знайти всі MAVLink-повідомлення в потоці байтів (дані TCP) і записати їхні msgid
// в ids (не більше max_ids), повернути кількість.
//   MAVLink 2: 0xFD, len, incompat_flags, compat_flags, seq, sysid, compid, msgid (3 Б LE), дані(len), CRC(2)
//              усього 12 + len; якщо incompat_flags & 0x01 — є підпис ще +13 байтів.
//   MAVLink 1: 0xFE, len, seq, sysid, compid, msgid (1 Б), дані(len), CRC(2) — усього 8 + len.
// Ідемо по байтах: на 0xFD/0xFE, якщо повідомлення вміщається повністю, — записати msgid і
// перестрибнути через нього; якщо не вміщається — зупинитись (чекати наступних байтів).
// Інші байти — пропускати (сміття між повідомленнями). CRC тут не перевіряємо.
int find_mavlink(const uint8_t *stream, size_t len, unsigned ids[], int max_ids)
{
    int found = 0;
    size_t pos = 0;
    while (pos < len && found < max_ids) {
        if (stream[pos] == 0xFD) {
            if (pos + 3 > len) {
                break;
            }
            size_t total = 12 + (size_t)stream[pos + 1] + ((stream[pos + 2] & 0x01) ? 13 : 0);
            if (pos + total > len) {
                break;
            }
            ids[found++] = stream[pos + 7] | (stream[pos + 8] << 8) | (stream[pos + 9] << 16);
            pos += total;
        } else if (stream[pos] == 0xFE) {
            if (pos + 2 > len) {
                break;
            }
            size_t total = 8 + (size_t)stream[pos + 1];
            if (pos + total > len) {
                break;
            }
            ids[found++] = stream[pos + 5];
            pos += total;
        } else {
            pos++;
        }
    }
    return found;
}

// Вправа 6 (★★). Прочитати весь файл у пам'ять (malloc), розмір — у *size, повернути вказівник.
// Не вдалося відкрити — NULL. Хто викликав, той звільняє пам'ять через free.
// Підказка: fopen(path, "rb"), fseek(f, 0, SEEK_END) + ftell — розмір, rewind, fread.
uint8_t *load_file(const char *path, size_t *size)
{
    FILE *f = fopen(path, "rb");
    if (f == NULL) {
        return NULL;
    }
    if (fseek(f, 0, SEEK_END) != 0) {
        fclose(f);
        return NULL;
    }
    long end = ftell(f);
    if (end < 0) {
        fclose(f);
        return NULL;
    }
    rewind(f);
    uint8_t *data = malloc(end > 0 ? (size_t)end : 1);
    if (data == NULL) {
        fclose(f);
        return NULL;
    }
    size_t n = fread(data, 1, (size_t)end, f);
    fclose(f);
    if (n != (size_t)end) {
        free(data);
        return NULL;
    }
    *size = n;
    return data;
}

int main(int argc, char *argv[])
{
    const uint8_t le[] = {0x78, 0x56, 0x34, 0x12, 0xd4, 0xc3, 0xb2, 0xa1};
    check(read_u32le(le, 0) == 0x12345678u, "1: 78 56 34 12 -> 0x12345678");
    check(read_u32le(le, 4) == 0xa1b2c3d4u, "1: d4 c3 b2 a1 -> 0xa1b2c3d4 (magic pcap)");

    const uint8_t hdr[24] = {0xd4, 0xc3, 0xb2, 0xa1, 2, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0, 1, 0, 0, 0};
    PcapHeader h = {0};
    check(parse_global_header(hdr, sizeof(hdr), &h) && h.version_major == 2 && h.version_minor == 4, "2: версія 2.4");
    check(h.snaplen == 262144 && h.linktype == 1 && !h.nanoseconds, "2: snaplen 262144, Ethernet, мікросекунди");
    uint8_t nano[24];
    memcpy(nano, hdr, sizeof(nano));
    nano[0] = 0x4d;
    nano[1] = 0x3c;
    PcapHeader hn = {0};
    check(parse_global_header(nano, sizeof(nano), &hn) && hn.nanoseconds, "2: наносекундний magic 0xa1b23c4d");
    uint8_t bad[24];
    memcpy(bad, hdr, sizeof(bad));
    bad[0] = 0x00;
    PcapHeader hb = {0};
    check(!parse_global_header(bad, sizeof(bad), &hb) && !parse_global_header(hdr, 20, &hb),
          "2: невідомий magic і короткий файл — false");

    uint8_t file[64];
    const uint8_t rec1[] = {10, 0, 0, 0, 5, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 0xAA, 0xBB, 0xCC};
    const uint8_t rec2[] = {11, 0, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 60, 0, 0, 0, 0x01, 0x02};  // обрізано snaplen-ом
    memcpy(file, hdr, sizeof(hdr));
    memcpy(file + sizeof(hdr), rec1, sizeof(rec1));
    memcpy(file + sizeof(hdr) + sizeof(rec1), rec2, sizeof(rec2));
    const size_t file_len = sizeof(hdr) + sizeof(rec1) + sizeof(rec2);
    Packet pk[8];
    int n = 0;
    check(read_packets(file, file_len, pk, 8, &n) && n == 2, "3: два записи");
    check(n == 2 && pk[0].ts_sec == 10 && pk[0].ts_usec == 5 && pk[0].len == 3 && pk[0].data[0] == 0xAA &&
              pk[0].data[2] == 0xCC,
          "3: перший — час 10.000005, 3 байти");
    check(n == 2 && pk[1].len == 2 && pk[1].orig_len == 60, "3: другий — збережено 2 з 60");
    Packet pc[8];
    int nc = 0;
    check(!read_packets(file, file_len - 1, pc, 8, &nc) && nc == 1, "3: обрізаний останній запис — false, 1 цілий пакет");
    Packet none[8];
    int nn = -1;
    check(read_packets(hdr, sizeof(hdr), none, 8, &nn) && nn == 0, "3: тільки заголовок — 0 пакетів, true");

    check(total_bytes(pk, n) == 5, "4: 3 + 2 = 5 байтів");
    check(total_bytes(pk, 0) == 0 && n == 2, "4: немає пакетів -> 0");

    // HEARTBEAT від станції (MAVLink 2) + сміття + SYS_STATUS (MAVLink 1) + початок обрізаного повідомлення
    const uint8_t hb2[] = {0xFD, 0x09, 0x00, 0x00, 0x00, 0xFF, 0xBE, 0x00, 0x00, 0x00, 0x00,
                           0x00, 0x00, 0x00, 0x06, 0x08, 0x00, 0x00, 0x03, 0x5C, 0x2B};
    const uint8_t v1[] = {0xFE, 0x02, 0x07, 0x01, 0x01, 0x01, 0x11, 0x22, 0x33, 0x44};
    const uint8_t cut_msg[] = {0xFD, 0x1C, 0x00, 0x00, 0x02, 0x01, 0x01, 0x21, 0x00, 0x00, 0xA6};
    uint8_t stream[64];
    size_t slen = 0;
    memcpy(stream + slen, hb2, sizeof(hb2));
    slen += sizeof(hb2);
    stream[slen++] = 0x42;  // сміття
    memcpy(stream + slen, v1, sizeof(v1));
    slen += sizeof(v1);
    unsigned ids[8];
    int found = find_mavlink(hb2, sizeof(hb2), ids, 8);
    check(found == 1 && ids[0] == 0, "5: один HEARTBEAT (msgid 0)");
    found = find_mavlink(stream, slen, ids, 8);
    check(found == 2 && ids[0] == 0 && ids[1] == 1, "5: MAVLink 2 + сміття + MAVLink 1");
    memcpy(stream + slen, cut_msg, sizeof(cut_msg));
    found = find_mavlink(stream, slen + sizeof(cut_msg), ids, 8);
    check(found == 2 && ids[0] == 0 && ids[1] == 1, "5: обрізане повідомлення не рахуємо");
    uint8_t signed_msg[64];
    memcpy(signed_msg, hb2, sizeof(hb2));
    signed_msg[2] = 0x01;
    memset(signed_msg + sizeof(hb2), 0x00, 13);
    memcpy(signed_msg + sizeof(hb2) + 13, hb2, sizeof(hb2));
    found = find_mavlink(signed_msg, 2 * sizeof(hb2) + 13, ids, 8);
    check(found == 2 && ids[0] == 0 && ids[1] == 0, "5: підписане повідомлення (+13 байтів)");
    check(find_mavlink(stream, 0, ids, 8) == 0, "5: порожній потік");

    size_t real_size = 0;
    uint8_t *real = load_file(argc > 1 ? argv[1] : "sitl_mavlink.pcap", &real_size);
    if (real == NULL && argc == 1) {  // запуск з кореня репозиторію
        real = load_file("tema-5-merezhi-instrumenty/code/lesson06/sitl_mavlink.pcap", &real_size);
    }
    check(real != NULL && real_size == 6180, "6: файл sitl_mavlink.pcap — 6180 байтів");
    Packet rp[128];
    int rn = 0;
    check(real != NULL && read_packets(real, real_size, rp, 128, &rn) && rn == 62 && total_bytes(rp, rn) == 5164,
          "6: 62 пакети, 5164 байти");
    size_t none_size = 0;
    check(load_file("no_such_file.pcap", &none_size) == NULL, "6: немає файлу -> NULL");
    free(real);

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
