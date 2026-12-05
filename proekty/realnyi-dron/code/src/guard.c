/* guard.c — реалізація guard.h. */
#include "guard.h"

#include <stdio.h>
#include <string.h>

void guard_default_config(GuardConfig *cfg)
{
    cfg->max_dist_m = 150.0;
    cfg->max_alt_m = 60.0;
    cfg->low_batt_pct = 30;
    cfg->crit_batt_pct = 20;
}

unsigned guard_check(const GuardConfig *cfg, const GuardInput *in)
{
    if (!in->link_ok) {
        return GUARD_LINK_LOST;     /* решта даних застаріла — про неї нічого не кажемо */
    }
    unsigned flags = GUARD_OK;
    if (in->battery_pct >= 0) {
        if (in->battery_pct < cfg->crit_batt_pct) {
            flags |= GUARD_BATT_CRIT;
        } else if (in->battery_pct < cfg->low_batt_pct) {
            flags |= GUARD_BATT_LOW;
        }
    }
    if (in->armed && in->dist_home_m >= 0.0 && in->dist_home_m > cfg->max_dist_m) {
        flags |= GUARD_TOO_FAR;
    }
    if (in->armed && in->rel_alt_m > cfg->max_alt_m) {
        flags |= GUARD_TOO_HIGH;
    }
    if (in->gps_fix < 3) {
        flags |= GUARD_GPS_BAD;
    }
    return flags;
}

void guard_flags_text(unsigned flags, char *buf, size_t size)
{
    static const struct {
        unsigned flag;
        const char *name;
    } NAMES[] = {{GUARD_LINK_LOST, "LINK_LOST"}, {GUARD_BATT_LOW, "BATT_LOW"},
                 {GUARD_BATT_CRIT, "BATT_CRIT"}, {GUARD_TOO_FAR, "TOO_FAR"},
                 {GUARD_TOO_HIGH, "TOO_HIGH"}, {GUARD_GPS_BAD, "GPS_BAD"}};
    if (size == 0) {
        return;
    }
    buf[0] = '\0';
    if (flags == GUARD_OK) {
        snprintf(buf, size, "OK");
        return;
    }
    size_t pos = 0;
    for (size_t i = 0; i < sizeof(NAMES) / sizeof(NAMES[0]); i++) {
        if (flags & NAMES[i].flag) {
            int n = snprintf(buf + pos, size - pos, "%s%s", pos > 0 ? "|" : "", NAMES[i].name);
            if (n < 0 || (size_t)n >= size - pos) {
                return;             /* не влізло — рядок уже обрізано snprintf-ом */
            }
            pos += (size_t)n;
        }
    }
}
