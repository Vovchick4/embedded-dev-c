// Урок 9. Тести розбору NMEA GGA. Вправа 2: заміни TODO-тести справжніми перевірками.
// Контрольні суми в реченнях нижче правильні (крім спеціально зіпсованих).
// РОЗВ'ЯЗОК для викладача
#include <stdio.h>

#include "nmea.h"
#include "unity.h"

static const char *KYIV = "$GPGGA,101530.00,5027.0060,N,03031.4040,E,1,12,0.8,179.5,M,27.3,M,,*6A";
static const char *NO_FIX = "$GPGGA,101530.00,,,,,0,00,99.99,,,,,,*60";
static const char *SOUTH_WEST = "$GPGGA,101530.00,3352.1200,S,15112.6000,W,1,07,1.1,58.0,M,20.0,M,,*59";
static const char *RMC = "$GPRMC,101530.00,A,5027.0060,N,03031.4040,E,0.0,0.0,051226,,,A*5D";

static GgaFix fix;

void setUp(void)
{
    // "сміттєві" значення: тест побачить, якщо функція щось забула заповнити або зіпсувала
    fix.lat_deg = -999.0;
    fix.lon_deg = -999.0;
    fix.fix_quality = -1;
    fix.satellites = -1;
    fix.altitude_m = -999.0;
}

void tearDown(void)
{
}

// Готовий: класичний приклад з документації NMEA, сума 0x47.
static void test_checksum_of_reference_sentence(void)
{
    TEST_ASSERT_EQUAL_INT(0x47, nmea_checksum("$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47"));
    TEST_ASSERT_TRUE(nmea_checksum_ok(KYIV));
}

// Готовий: без '$' або без '*' — це не NMEA.
static void test_checksum_format_errors(void)
{
    TEST_ASSERT_EQUAL_INT(-1, nmea_checksum("GPGGA,1*00"));
    TEST_ASSERT_EQUAL_INT(-1, nmea_checksum("$GPGGA,1,2,3"));
}

// Вправа 2а (★★). Речення KYIV: true; широта 50.4501, довгота 30.5234 (допуск 1e-5),
// фіксація 1, супутників 12, висота 179.5 (допуск 0.01). Використай TEST_ASSERT_FLOAT_WITHIN.
static void test_parse_kyiv(void)
{
    TEST_ASSERT_TRUE(nmea_parse_gga(KYIV, &fix));
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 50.4501f, (float)fix.lat_deg);
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, 30.5234f, (float)fix.lon_deg);
    TEST_ASSERT_EQUAL_INT(1, fix.fix_quality);
    TEST_ASSERT_EQUAL_INT(12, fix.satellites);
    TEST_ASSERT_FLOAT_WITHIN(0.01f, 179.5f, (float)fix.altitude_m);
}

// Вправа 2б (★). Південна і західна півкулі — від'ємні: SOUTH_WEST -> -33.868667, -151.21.
static void test_parse_south_west_is_negative(void)
{
    TEST_ASSERT_TRUE(nmea_parse_gga(SOUTH_WEST, &fix));
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, -33.868667f, (float)fix.lat_deg);
    TEST_ASSERT_FLOAT_WITHIN(1e-5f, -151.21f, (float)fix.lon_deg);
}

// Вправа 2в (★). Немає фіксації (NO_FIX): розбір успішний, fix_quality = 0, супутників 0, координати 0.
static void test_no_fix_is_not_an_error(void)
{
    TEST_ASSERT_TRUE(nmea_parse_gga(NO_FIX, &fix));
    TEST_ASSERT_EQUAL_INT(0, fix.fix_quality);
    TEST_ASSERT_EQUAL_INT(0, fix.satellites);
    TEST_ASSERT_FLOAT_WITHIN(1e-9f, 0.0f, (float)fix.lat_deg);
    TEST_ASSERT_FLOAT_WITHIN(1e-9f, 0.0f, (float)fix.lon_deg);
}

// Вправа 2г (★★). Зіпсовані дані -> false, а fix НЕ змінюється (порівняй fix_quality з -1 після виклику):
//   - KYIV з неправильною сумою (*6B замість *6A);
//   - речення RMC (це не GGA);
//   - без контрольної суми ("...M,,");
//   - фіксація 1, а координат немає (сума *56): "$GPGGA,101530.00,,,,,1,12,0.8,179.5,M,27.3,M,,*56".
static void test_broken_sentences_are_rejected(void)
{
    TEST_ASSERT_FALSE(nmea_parse_gga("$GPGGA,101530.00,5027.0060,N,03031.4040,E,1,12,0.8,179.5,M,27.3,M,,*6B", &fix));
    TEST_ASSERT_FALSE(nmea_parse_gga(RMC, &fix));
    TEST_ASSERT_FALSE(nmea_parse_gga("$GPGGA,101530.00,5027.0060,N,03031.4040,E,1,12,0.8,179.5,M,27.3,M,,", &fix));
    TEST_ASSERT_FALSE(nmea_parse_gga("$GPGGA,101530.00,,,,,1,12,0.8,179.5,M,27.3,M,,*56", &fix));
    TEST_ASSERT_EQUAL_INT(-1, fix.fix_quality);
}

// Вправа 2д (★★★). Задовге речення (понад NMEA_MAX_LEN = 82 символи) -> false, навіть якщо сума
// правильна. Склади його сам: KYIV, але з довгим полем часу; суму порахуй через nmea_checksum і
// допиши snprintf-ом "*%02X".
static void test_too_long_sentence_is_rejected(void)
{
    char body[128] = "$GPGGA,101530.00000000000000000000,5027.0060,N,03031.4040,E,1,12,0.8,179.5,M,27.3,M,,*";
    int sum = nmea_checksum(body);
    TEST_ASSERT_TRUE(sum >= 0);
    char sentence[140];
    snprintf(sentence, sizeof(sentence), "%s%02X", body, (unsigned)sum);
    TEST_ASSERT_TRUE(nmea_checksum_ok(sentence));
    TEST_ASSERT_FALSE(nmea_parse_gga(sentence, &fix));
}

int main(void)
{
    UNITY_BEGIN();
    RUN_TEST(test_checksum_of_reference_sentence);
    RUN_TEST(test_checksum_format_errors);
    RUN_TEST(test_parse_kyiv);
    RUN_TEST(test_parse_south_west_is_negative);
    RUN_TEST(test_no_fix_is_not_an_error);
    RUN_TEST(test_broken_sentences_are_rejected);
    RUN_TEST(test_too_long_sentence_is_rejected);
    return UNITY_END();
}
