/* guard.h — «вартовий» бортового комп'ютера: чисті функції без MAVLink.
 *
 * Вартовий лише ПОПЕРЕДЖАЄ (лог, повідомлення в GCS). Він не перемикає режими:
 * за безпеку польоту відповідають пілот з пультом і failsafe-и ArduPilot на борту.
 * Логіка винесена окремо, щоб перевіряти її тестами без дрона (tests/test_guard.c).
 */
#ifndef GUARD_H
#define GUARD_H

#include <stdbool.h>
#include <stddef.h>

typedef struct {
    double max_dist_m;      /* далі від дому — попередження */
    double max_alt_m;       /* вище над домом — попередження */
    int low_batt_pct;       /* нижче — «низький заряд» */
    int crit_batt_pct;      /* нижче — «критичний заряд» */
} GuardConfig;

typedef struct {
    bool link_ok;           /* HEARTBEAT від контролера був за останні 3 с */
    bool armed;
    int battery_pct;        /* -1 — невідомо */
    double dist_home_m;     /* -1 — невідомо (немає дому або позиції) */
    double rel_alt_m;
    int gps_fix;            /* 0-1 немає, 2 — 2D, 3+ — 3D і краще */
} GuardInput;

/* Прапорці попереджень (біти) */
enum {
    GUARD_OK = 0,
    GUARD_LINK_LOST = 1 << 0,
    GUARD_BATT_LOW = 1 << 1,
    GUARD_BATT_CRIT = 1 << 2,
    GUARD_TOO_FAR = 1 << 3,
    GUARD_TOO_HIGH = 1 << 4,
    GUARD_GPS_BAD = 1 << 5
};

void guard_default_config(GuardConfig *cfg);

/* Повертає набір прапорців GUARD_*. */
unsigned guard_check(const GuardConfig *cfg, const GuardInput *in);

/* "OK" або "BATT_LOW|TOO_FAR" — для CSV і повідомлень (латиницею: GCS не всі показують кирилицю). */
void guard_flags_text(unsigned flags, char *buf, size_t size);

#endif /* GUARD_H */
