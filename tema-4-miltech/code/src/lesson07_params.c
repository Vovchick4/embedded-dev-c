/* Урок 7. Читати й змінювати параметри автопілота.
 *
 *   ./lesson07_params                           — прочитати таблицю важливих параметрів
 *   ./lesson07_params WPNAV_SPEED 800           — змінити (8 м/с) і прочитати таблицю
 *   ./lesson07_params RTL_ALT 15                — відмова: це 15 СМ! (захист від помилки одиниць)
 *   ./lesson07_params RTL_ALT 15 --force        — якщо ти справді цього хочеш
 *   ./lesson07_params --url serial:/dev/ttyACM0:115200
 *
 * Обмін: PARAM_REQUEST_READ(ім'я) -> PARAM_VALUE;  PARAM_SET(ім'я, значення) -> PARAM_VALUE.
 * Деякі параметри діють лише після перезавантаження (SCR_ENABLE, SERIALx_PROTOCOL).
 */
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "drone.h"

typedef struct {
    const char *name;
    const char *meaning;
    double min_safe;     /* «розумні межі» — захист від помилки одиниць */
    double max_safe;
} ParamInfo;

static const ParamInfo PARAMS[] = {
    {"WPNAV_SPEED", "швидкість між точками, см/с", 50, 2000},
    {"RTL_ALT", "висота повернення додому, см", 200, 8000},
    {"LAND_SPEED", "швидкість посадки, см/с", 20, 200},
    {"DISARM_DELAY", "вимкнути мотори на землі через, с", 0, 127},
    {"FENCE_ENABLE", "геозона: 0 вимк, 1 увімк", 0, 1},
    {"FENCE_TYPE", "типи (біти): 1 висота, 2 коло, 4 полігон", 0, 15},
    {"FENCE_RADIUS", "радіус кола, м", 30, 10000},
    {"FENCE_ALT_MAX", "максимальна висота, м", 10, 1000},
    {"BATT_CAPACITY", "ємність батареї, мА*год", 100, 50000},
    {"BATT_LOW_VOLT", "поріг «низький заряд», В", 0, 60},
    {"BATT_FS_LOW_ACT", "дія: 0 нічого, 1 LAND, 2 RTL", 0, 5},
    {"FS_GCS_ENABLE", "failsafe втрати GCS", 0, 7},
    {"SCR_ENABLE", "Lua-скрипти: 1 увімк", 0, 1},
    {"SIM_BATT_VOLTAGE", "SITL: напруга батареї, В", 0, 60},
    {"SIM_WIND_SPD", "SITL: швидкість вітру, м/с", 0, 30},
};
#define PARAM_COUNT (sizeof(PARAMS) / sizeof(PARAMS[0]))

static const ParamInfo *find_info(const char *name)
{
    for (size_t i = 0; i < PARAM_COUNT; i++) {
        if (strcmp(PARAMS[i].name, name) == 0) {
            return &PARAMS[i];
        }
    }
    return NULL;
}

/* Цілі параметри друкуємо без дробу: 1500, а не 1500.000000 */
static void print_value(float v)
{
    if (fabsf(v - roundf(v)) < 1e-4f) {
        printf("%-12.0f", v);
    } else {
        printf("%-12.3f", v);
    }
}

int main(int argc, char **argv)
{
    const char *url = MAV_LINK_DEFAULT_URL;
    const char *set_name = NULL;
    const char *set_text = NULL;
    bool force = false;
    for (int i = 1; i < argc; i++) {
        if (strcmp(argv[i], "--url") == 0 && i + 1 < argc) {
            url = argv[++i];
        } else if (strcmp(argv[i], "--force") == 0) {
            force = true;
        } else if (set_name == NULL) {
            set_name = argv[i];
        } else {
            set_text = argv[i];
        }
    }
    if (set_name != NULL && set_text == NULL) {
        printf("Використання: %s [ІМ'Я ЗНАЧЕННЯ [--force]] [--url АДРЕСА]\n", argv[0]);
        return 1;
    }

    MavLink link;
    Drone d;
    if (mav_open(&link, url) != 0) {
        printf("Автопілот не знайдено. Чи запущено SITL?\n");
        return 1;
    }
    drone_init(&d, &link);
    d.print_text = false;
    if (!drone_wait_heartbeat(&d, 10000)) {
        printf("Автопілот не знайдено за 10 с (немає HEARTBEAT).\n");
        return 1;
    }
    printf("Автопілот знайдено (sysid %u)\n", link.target_sysid);

    if (set_name != NULL) {
        char *end = NULL;
        double value = strtod(set_text, &end);
        if (*end != '\0') {
            printf("'%s' — не число\n", set_text);
            return 1;
        }
        if (strlen(set_name) > 16) {
            printf("Ім'я параметра не довше 16 символів\n");
            return 1;
        }
        const ParamInfo *info = find_info(set_name);
        if (info != NULL && !force && (value < info->min_safe || value > info->max_safe)) {
            printf("%s = %g поза розумними межами %g..%g (%s).\n", set_name, value,
                   info->min_safe, info->max_safe, info->meaning);
            printf("Перевір одиниці! Якщо впевнений — додай --force.\n");
            return 1;
        }
        float old_value = 0.0f;
        if (!drone_param_get(&d, set_name, &old_value, 1000)) {
            printf("Параметра %s немає (або автопілот не відповів).\n", set_name);
            return 1;
        }
        printf("%s: було %g\n", set_name, old_value);
        bool ok = drone_param_set(&d, set_name, (float)value, 1000);
        printf("%s = %g -> %s\n\n", set_name, value, ok ? "збережено" : "ПОМИЛКА");
        if (!ok) {
            return 1;
        }
    }

    printf("Параметр          Значення     Що означає\n");
    printf("----------------  -----------  ----------------------------------------\n");
    for (size_t i = 0; i < PARAM_COUNT; i++) {
        float v = 0.0f;
        printf("%-16s  ", PARAMS[i].name);
        if (drone_param_get(&d, PARAMS[i].name, &v, 700)) {
            print_value(v);
        } else {
            printf("%-12s", "-");      /* немає в цій версії / в імітаторі */
        }
        printf(" %s\n", PARAMS[i].meaning);
    }
    printf("Готово.\n");
    mav_close(&link);
    return 0;
}
