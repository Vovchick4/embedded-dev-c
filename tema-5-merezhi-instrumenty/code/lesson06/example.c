// Урок 6. Читаємо файл .pcap без бібліотек: глобальний заголовок, записи пакетів,
// дістаємо TCP-дані і рахуємо MAVLink-повідомлення за msgid.
// Збірка: gcc -std=c11 -Wall -Wextra example.c -o example && ./example sitl_mavlink.pcap
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_IDS 64

// Заголовки pcap записані в порядку байтів машини, що знімала (майже завжди little-endian).
static uint32_t u32le(const uint8_t *b, size_t pos)
{
    return (uint32_t)b[pos] | ((uint32_t)b[pos + 1] << 8) | ((uint32_t)b[pos + 2] << 16) |
           ((uint32_t)b[pos + 3] << 24);
}

// А всередині пакета — мережевий порядок (big-endian).
static unsigned u16be(const uint8_t *b, size_t pos)
{
    return ((unsigned)b[pos] << 8) | b[pos + 1];
}

static const char *msg_name(unsigned id)
{
    switch (id) {
    case 0:
        return "HEARTBEAT";
    case 1:
        return "SYS_STATUS";
    case 33:
        return "GLOBAL_POSITION_INT";
    default:
        return "?";
    }
}

// Увесь файл у пам'ять: malloc, розмір — у *size. Помилка — NULL.
static uint8_t *load_file(const char *path, size_t *size)
{
    FILE *f = fopen(path, "rb");
    if (f == NULL) {
        return NULL;
    }
    uint8_t *data = NULL;
    size_t used = 0;
    size_t capacity = 0;
    uint8_t chunk[4096];
    size_t n;
    while ((n = fread(chunk, 1, sizeof(chunk), f)) > 0) {
        if (used + n > capacity) {
            size_t new_capacity = (used + n) * 2;
            uint8_t *bigger = realloc(data, new_capacity);
            if (bigger == NULL) {
                free(data);
                fclose(f);
                return NULL;
            }
            data = bigger;
            capacity = new_capacity;
        }
        memcpy(data + used, chunk, n);
        used += n;
    }
    fclose(f);
    *size = used;
    return data;
}

int main(int argc, char *argv[])
{
    const char *path = argc > 1 ? argv[1] : "sitl_mavlink.pcap";
    size_t size = 0;
    uint8_t *data = load_file(path, &size);
    if (data == NULL) {
        fprintf(stderr, "Не можу відкрити %s\n", path);
        return 1;
    }

    // Глобальний заголовок: 24 байти
    if (size < 24 || u32le(data, 0) != 0xa1b2c3d4) {
        fprintf(stderr, "Це не pcap (або не little-endian / не мікросекундний формат)\n");
        free(data);
        return 1;
    }
    printf("Файл: %s, %zu байтів\n", path, size);
    const uint32_t linktype = u32le(data, 20);
    printf("Версія %u.%u, snaplen %u, linktype %u (1 = Ethernet, 0 = loopback macOS)\n",
           (unsigned)(data[4] | (data[5] << 8)), (unsigned)(data[6] | (data[7] << 8)), (unsigned)u32le(data, 16),
           (unsigned)linktype);
    if (linktype != 1 && linktype != 0) {
        fprintf(stderr, "Цей linktype приклад не розбирає. Знімай з -i lo (Linux) або -i lo0 (macOS)\n");
        free(data);
        return 1;
    }
    // Заголовок L2: Ethernet — 14 байтів, loopback macOS (NULL) — 4 байти (номер сімейства, 2 = IPv4)
    const size_t l2 = linktype == 1 ? 14 : 4;

    size_t pos = 24;
    size_t packets = 0;
    size_t bytes = 0;
    uint32_t first_sec = 0;
    uint32_t last_sec = 0;
    size_t with_data = 0;
    unsigned ids[MAX_IDS];  // які msgid бачили
    int counts[MAX_IDS];    // скільки разів
    int id_count = 0;

    while (pos + 16 <= size) {
        // Заголовок запису: 16 байтів — секунди, мікросекунди, збережено байтів, було байтів
        uint32_t sec = u32le(data, pos);
        uint32_t incl_len = u32le(data, pos + 8);
        pos += 16;
        if (pos + incl_len > size) {
            fprintf(stderr, "Обрізаний запис наприкінці файлу\n");
            break;
        }
        if (packets == 0) {
            first_sec = sec;
        }
        last_sec = sec;
        packets++;
        bytes += incl_len;

        // L2 -> IPv4 (IHL) -> TCP (data offset) -> дані
        const size_t ip = pos + l2;
        const int is_ipv4 = linktype == 1 ? u16be(data, pos + 12) == 0x0800 : u32le(data, pos) == 2;
        if (incl_len > l2 + 20 && is_ipv4 && data[ip + 9] == 6) {
            size_t tcp = ip + (data[ip] & 0x0Fu) * 4;
            size_t payload = tcp + (size_t)(data[tcp + 12] >> 4) * 4;
            size_t end = ip + u16be(data, ip + 2);
            if (payload < end) {
                with_data++;
                // MAVLink 2: 0xFD, len, incompat, compat, seq, sysid, compid, msgid (3 байти LE)
                if (data[payload] == 0xFD && payload + 10 <= end) {
                    unsigned id = data[payload + 7] | (data[payload + 8] << 8) | (data[payload + 9] << 16);
                    int k = 0;
                    while (k < id_count && ids[k] != id) {
                        k++;
                    }
                    if (k == id_count && id_count < MAX_IDS) {
                        ids[id_count] = id;
                        counts[id_count] = 0;
                        id_count++;
                    }
                    if (k < id_count) {
                        counts[k]++;
                    }
                }
            }
        }
        pos += incl_len;
    }

    // Упорядкуємо msgid за зростанням (сортування вставками, тема 2)
    for (int i = 1; i < id_count; i++) {
        for (int j = i; j > 0 && ids[j - 1] > ids[j]; j--) {
            unsigned tid = ids[j];
            ids[j] = ids[j - 1];
            ids[j - 1] = tid;
            int tc = counts[j];
            counts[j] = counts[j - 1];
            counts[j - 1] = tc;
        }
    }

    printf("Пакетів: %zu, байтів у пакетах: %zu, тривалість ~%u с\n", packets, bytes,
           (unsigned)(last_sec - first_sec));
    printf("З даними (не порожні ACK): %zu\n", with_data);
    printf("MAVLink 2 за msgid (перше повідомлення в кожному пакеті):\n");
    for (int i = 0; i < id_count; i++) {
        printf("  %u %s: %d\n", ids[i], msg_name(ids[i]), counts[i]);
    }
    free(data);
    return 0;
}
