/* Тема 4, урок 3. Вправи: пакет MAVLink 2 своїми руками — без бібліотеки.
 * РОЗВ'ЯЗОК для викладача — усі перевірки мають бути [OK].
 *
 *   cd tema-4-miltech/code/exercises
 *   gcc -std=c11 -Wall -Wextra lesson03_exercises.c -o ex03 -lm && ./ex03
 *
 * Еталонні байти в main() — справжні пакети: наш HEARTBEAT з lesson03_connect --hex
 * і пакети, зібрані MAVLink C library. Якщо твій код дає ті самі байти — ти розумієш
 * протокол на рівні бібліотеки.
 */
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

/* ★ Вправа 1. CRC-16/MCRF4XX (у MAVLink її називають X.25). Початкове значення 0xFFFF.
 * Для кожного байта b:
 *     tmp = b ^ (молодший байт crc);      (uint8_t)
 *     tmp = tmp ^ (tmp << 4);             (знову uint8_t — старші біти відкидаємо!)
 *     crc = (crc >> 8) ^ (tmp << 8) ^ (tmp << 3) ^ (tmp >> 4);
 * Перевірка: CRC рядка "123456789" = 0x6F91. */
void crc_x25_accumulate(uint8_t b, uint16_t *crc)
{
    uint8_t tmp = (uint8_t)(b ^ (uint8_t)(*crc & 0xFF));
    tmp = (uint8_t)(tmp ^ (uint8_t)(tmp << 4));
    *crc = (uint16_t)((*crc >> 8) ^ ((uint16_t)tmp << 8) ^ ((uint16_t)tmp << 3) ^ (tmp >> 4));
}

uint16_t crc_x25(const uint8_t *data, size_t len)
{
    uint16_t crc = 0xFFFF;
    for (size_t i = 0; i < len; i++) {
        crc_x25_accumulate(data[i], &crc);
    }
    return crc;
}

/* CRC_EXTRA — «відбиток» опису повідомлення; його немає в пакеті, але він входить у CRC.
 * Якщо в GCS і автопілота різні версії опису — CRC не зійдеться, і пакет відкинуть.
 * (Готова функція, змінювати не треба.) */
int crc_extra_for(uint32_t msgid)
{
    switch (msgid) {
    case 0: return 50;     /* HEARTBEAT */
    case 1: return 124;    /* SYS_STATUS */
    case 33: return 104;   /* GLOBAL_POSITION_INT */
    case 76: return 152;   /* COMMAND_LONG */
    case 77: return 143;   /* COMMAND_ACK */
    default: return -1;    /* невідоме нам повідомлення */
    }
}

/* ★ Вправа 2. Числа в MAVLink — little-endian (молодший байт перший).
 * Зібрати uint32_t з 4 байтів p[0..3]. */
uint32_t read_u32_le(const uint8_t *p)
{
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

/* Корисне навантаження HEARTBEAT (9 байтів):
 *   [0..3] custom_mode (uint32), [4] type, [5] autopilot, [6] base_mode,
 *   [7] system_status, [8] mavlink_version
 * (поля впорядковано за розміром: спершу 4-байтові, потім 1-байтові) */
typedef struct {
    uint32_t custom_mode;
    uint8_t type;
    uint8_t autopilot;
    uint8_t base_mode;
} HeartbeatInfo;

/* ★ Вправа 2 (продовження). Розібрати payload HEARTBEAT у структуру. */
void decode_heartbeat(const uint8_t *payload, HeartbeatInfo *out)
{
    out->custom_mode = read_u32_le(payload);
    out->type = payload[4];
    out->autopilot = payload[5];
    out->base_mode = payload[6];
}

/* ★ Вправа 3. Біт 7 (значення 128, MAV_MODE_FLAG_SAFETY_ARMED) у base_mode = мотори увімкнено.
 * І назва режиму ArduCopter за custom_mode:
 * 0 STABILIZE, 2 ALT_HOLD, 3 AUTO, 4 GUIDED, 5 LOITER, 6 RTL, 9 LAND, інше — "UNKNOWN". */
bool is_armed(uint8_t base_mode)
{
    return (base_mode & 0x80) != 0;
}

const char *copter_mode_name(uint32_t custom_mode)
{
    switch (custom_mode) {
    case 0: return "STABILIZE";
    case 2: return "ALT_HOLD";
    case 3: return "AUTO";
    case 4: return "GUIDED";
    case 5: return "LOITER";
    case 6: return "RTL";
    case 9: return "LAND";
    default: return "UNKNOWN";
    }
}

/* ★★ Вправа 4. Запакувати кадр MAVLink 2 у out (місця — out_size байтів).
 *   [0] 0xFD  [1] len  [2] incompat_flags=0  [3] compat_flags=0  [4] seq  [5] sysid  [6] compid
 *   [7..9] msgid (3 байти, little-endian)  [10..] payload  [далі] CRC (2 байти, молодший перший)
 * Правила MAVLink 2:
 *   - нулі В КІНЦІ payload відкидаються (але щонайменше 1 байт лишається): len зменшується;
 *   - CRC рахується від байта [1] (len) до кінця payload, а потім ще crc_extra;
 *   - стартовий байт 0xFD у CRC не входить.
 * Повернути довжину кадру або 0, якщо не влазить у out_size. */
size_t pack_frame_v2(uint8_t *out, size_t out_size, uint8_t seq, uint8_t sysid, uint8_t compid,
                     uint32_t msgid, const uint8_t *payload, uint8_t len, uint8_t crc_extra)
{
    while (len > 1 && payload[len - 1] == 0) {
        len--;                                   /* обрізаємо нулі в кінці */
    }
    size_t total = 10u + len + 2u;
    if (total > out_size) {
        return 0;
    }
    out[0] = 0xFD;
    out[1] = len;
    out[2] = 0;
    out[3] = 0;
    out[4] = seq;
    out[5] = sysid;
    out[6] = compid;
    out[7] = (uint8_t)(msgid & 0xFF);
    out[8] = (uint8_t)((msgid >> 8) & 0xFF);
    out[9] = (uint8_t)((msgid >> 16) & 0xFF);
    memcpy(&out[10], payload, len);
    uint16_t crc = crc_x25(&out[1], 9u + len);
    crc_x25_accumulate(crc_extra, &crc);
    out[10 + len] = (uint8_t)(crc & 0xFF);
    out[11 + len] = (uint8_t)(crc >> 8);
    return total;
}

typedef struct {
    uint8_t len;
    uint8_t seq;
    uint8_t sysid;
    uint8_t compid;
    uint32_t msgid;
    uint8_t payload[255];
} Frame;

/* ★★★ Вправа 5. Розібрати кадр MAVLink 2 з буфера buf (n байтів, кадр — з початку буфера).
 * Повернути false, якщо: перший байт не 0xFD; n менше, ніж потрібно для такого len;
 * incompat_flags не 0 (підписані кадри не розбираємо); msgid невідомий (crc_extra_for < 0);
 * CRC не збігається. Інакше заповнити *out і повернути true. */
bool parse_frame_v2(const uint8_t *buf, size_t n, Frame *out)
{
    if (n < 12 || buf[0] != 0xFD) {
        return false;
    }
    uint8_t len = buf[1];
    if (n < 12u + len || buf[2] != 0) {
        return false;
    }
    uint32_t msgid = (uint32_t)buf[7] | ((uint32_t)buf[8] << 8) | ((uint32_t)buf[9] << 16);
    int extra = crc_extra_for(msgid);
    if (extra < 0) {
        return false;
    }
    uint16_t crc = crc_x25(&buf[1], 9u + len);
    crc_x25_accumulate((uint8_t)extra, &crc);
    uint16_t got = (uint16_t)(buf[10 + len] | (buf[11 + len] << 8));
    if (crc != got) {
        return false;
    }
    out->len = len;
    out->seq = buf[4];
    out->sysid = buf[5];
    out->compid = buf[6];
    out->msgid = msgid;
    memset(out->payload, 0, sizeof(out->payload));   /* обрізані нулі «повертаємо» */
    memcpy(out->payload, &buf[10], len);
    return true;
}

int main(void)
{
    /* Наш HEARTBEAT (GCS, sysid 245, compid 190, seq 0) — як надрукував lesson03_connect --hex */
    const uint8_t hb_frame[21] = {0xFD, 0x09, 0x00, 0x00, 0x00, 0xF5, 0xBE, 0x00, 0x00, 0x00,
                                  0x00, 0x00, 0x00, 0x00, 0x06, 0x08, 0x00, 0x04, 0x03,
                                  0x1B, 0x89};
    const uint8_t hb_payload[9] = {0x00, 0x00, 0x00, 0x00, 0x06, 0x08, 0x00, 0x04, 0x03};
    /* HEARTBEAT автопілота: GUIDED (4), ARMED, seq 3 — зібрано MAVLink C library */
    const uint8_t ap_frame[21] = {0xFD, 0x09, 0x00, 0x00, 0x03, 0x01, 0x01, 0x00, 0x00, 0x00,
                                  0x04, 0x00, 0x00, 0x00, 0x02, 0x03, 0x81, 0x04, 0x03,
                                  0x22, 0xCC};
    /* COMMAND_ACK(command 400 = ARM, result 0): з 10 байтів payload після обрізання лишилось 2 */
    const uint8_t ack_frame[14] = {0xFD, 0x02, 0x00, 0x00, 0x07, 0x01, 0x01, 0x4D, 0x00, 0x00,
                                   0x90, 0x01, 0x42, 0xB1};
    /* HEARTBEAT від імітатора — MAVLink 1 (0xFE): CRC від байта len до кінця payload + 50 */
    const uint8_t v1_frame[17] = {0xFE, 0x09, 0x00, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00,
                                  0x02, 0x03, 0x01, 0x03, 0x03, 0x6E, 0x84};

    check(crc_x25((const uint8_t *)"123456789", 9) == 0x6F91, "1: CRC(\"123456789\") = 0x6F91");
    uint16_t crc = crc_x25(&hb_frame[1], 9 + 9);
    crc_x25_accumulate(50, &crc);
    check(crc == 0x891B, "1: CRC нашого HEARTBEAT (з CRC_EXTRA 50) = 0x891B");
    uint16_t crc1 = crc_x25(&v1_frame[1], 5 + 9);
    crc_x25_accumulate(50, &crc1);
    check(crc1 == 0x846E, "1: CRC пакета MAVLink 1 від імітатора = 0x846E");

    const uint8_t le[4] = {0x78, 0x56, 0x34, 0x12};
    check(read_u32_le(le) == 0x12345678u, "2: 78 56 34 12 -> 0x12345678");
    HeartbeatInfo hi = {99, 99, 99, 99};
    decode_heartbeat(&ap_frame[10], &hi);
    check(hi.custom_mode == 4 && hi.type == 2 && hi.autopilot == 3 && hi.base_mode == 0x81,
          "2: HEARTBEAT автопілота: режим 4, тип 2 (квадрокоптер), автопілот 3 (ArduPilot)");

    check(is_armed(0x81) && !is_armed(0x01) && is_armed(0xFF) && !is_armed(0x7F),
          "3: біт ARMED (0x80)");
    check(strcmp(copter_mode_name(4), "GUIDED") == 0 && strcmp(copter_mode_name(6), "RTL") == 0 &&
          strcmp(copter_mode_name(9), "LAND") == 0, "3: 4 GUIDED, 6 RTL, 9 LAND");
    check(strcmp(copter_mode_name(77), "UNKNOWN") == 0, "3: 77 -> UNKNOWN");

    uint8_t out[300];
    memset(out, 0, sizeof(out));
    size_t n = pack_frame_v2(out, sizeof(out), 0, 245, 190, 0, hb_payload, 9, 50);
    check(n == 21 && memcmp(out, hb_frame, 21) == 0, "4: наш HEARTBEAT байт у байт як у бібліотеки");
    const uint8_t ack_payload[10] = {0x90, 0x01, 0, 0, 0, 0, 0, 0, 0, 0};
    n = pack_frame_v2(out, sizeof(out), 7, 1, 1, 77, ack_payload, 10, 143);
    check(n == 14 && memcmp(out, ack_frame, 14) == 0, "4: COMMAND_ACK — нулі в кінці обрізано (len 2)");
    check(pack_frame_v2(out, 20, 0, 245, 190, 0, hb_payload, 9, 50) == 0, "4: буфер 20 Б замалий -> 0");

    Frame f;
    memset(&f, 0, sizeof(f));
    bool ok = parse_frame_v2(ap_frame, sizeof(ap_frame), &f);
    check(ok && f.msgid == 0 && f.sysid == 1 && f.seq == 3 && f.len == 9 && f.payload[6] == 0x81,
          "5: розібрано HEARTBEAT автопілота");
    ok = parse_frame_v2(ack_frame, sizeof(ack_frame), &f);
    check(ok && f.msgid == 77 && f.len == 2 && f.payload[0] == 0x90 && f.payload[1] == 0x01 &&
          f.payload[2] == 0, "5: розібрано COMMAND_ACK (обрізані нулі повернуто)");
    uint8_t broken[21];
    memcpy(broken, ap_frame, sizeof(broken));
    broken[10] = 0x05;                               /* «завада»: режим 4 -> 5 */
    check(!parse_frame_v2(broken, sizeof(broken), &f), "5: зіпсований байт -> CRC не збігся");
    check(!parse_frame_v2(v1_frame, sizeof(v1_frame), &f), "5: кадр MAVLink 1 (0xFE) — не наш формат");
    check(!parse_frame_v2(ap_frame, 15, &f), "5: обрізаний кадр -> false");

    if (g_failed == 0) {
        printf("\nУсе зроблено!\n");
    } else {
        printf("\nЩе є над чим попрацювати: %d\n", g_failed);
    }
    return g_failed == 0 ? 0 : 1;
}
