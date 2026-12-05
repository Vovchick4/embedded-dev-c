// Урок 9. Що "бачив" підроблений HAL — тести читають ці змінні.
#ifndef FAKE_HAL_H
#define FAKE_HAL_H

#include "hal.h"

extern bool g_fake_led_on;    // останній стан, який просили встановити
extern int g_fake_led_calls;  // скільки разів викликали hal_led_set

void fake_hal_reset(void);

#endif
