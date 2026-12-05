/* Логіка пульта БЕЗ заліза: дребезг кнопок, згладжування ручки, складання і розбір рядків,
 * таймаут зв'язку, рішення «що світить».
 *
 * Тут немає жодного виклику HAL — лише числа на вході й на виході. Тому цей модуль
 * компілюється і тестується на звичайному комп'ютері (test_pc/test_pult_logic.c),
 * а на платі main.c лише подає йому показники заліза і час HAL_GetTick().
 */
#ifndef PULT_LOGIC_H
#define PULT_LOGIC_H

#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/* ---------- Налаштування ---------- */
#define MIN_ALT_M 5                 /* ручка в мінімумі = 5 м */
#define MAX_ALT_M 50                /* ручка в максимумі = 50 м */
#define ADC_MAX 4095                /* АЦП STM32 12-бітний: 0..4095 */
#define POT_SAMPLES 8               /* ковзне середнє з 8 останніх вимірів */
#define KNOB_HYSTERESIS_M 0.7f      /* міняємо ціль, лише коли ручка відійшла далі */
#define LOW_BATTERY 30              /* % — нижче цього червоний блимає повільно */
#define DEBOUNCE_MS 30u             /* скільки кнопка має бути стабільною */
#define LINK_TIMEOUT_MS 3000u       /* без TLM довше — «немає зв'язку» */
#define LINE_MAX 64                 /* найдовший рядок від комп'ютера */

/* =====================================================================
 * 1. Кнопка з усуненням дребезгу
 * ===================================================================== */
typedef struct {
    bool stable_pressed;            /* стан, якому ми довіряємо */
    bool last_raw;                  /* що прочитали минулого разу */
    uint32_t last_change_ms;        /* коли сирий стан змінився востаннє */
} Debouncer;

void debounce_init(Debouncer *b);

/* raw_pressed — що зараз на піні (true = натиснута). Повертає true рівно ОДИН раз —
 * у момент, коли натискання стало стабільним. */
bool debounce_update(Debouncer *b, bool raw_pressed, uint32_t now_ms);

/* =====================================================================
 * 2. Ручка (потенціометр) -> бажана висота
 * ===================================================================== */
typedef struct {
    uint16_t samples[POT_SAMPLES];  /* кільцевий буфер останніх вимірів */
    int index;                      /* куди писати наступний */
    uint32_t sum;                   /* сума всіх у буфері — щоб не рахувати щоразу */
    int target_m;                   /* поточна ціль з гістерезисом; -1 = ще немає */
} KnobFilter;

void knob_init(KnobFilter *k, uint16_t first_raw);

/* Додати новий вимір АЦП (0..ADC_MAX), повернути бажану висоту в метрах. */
int knob_update(KnobFilter *k, uint16_t raw);

/* =====================================================================
 * 3. Рядки від комп'ютера
 * ===================================================================== */
typedef struct {
    char buf[LINE_MAX];
    int len;
    bool discarding;                /* рядок виявився задовгим: пропускаємо все до '\n' */
} LineAssembler;

void line_init(LineAssembler *a);

/* Додати один отриманий символ. Повертає true, коли рядок завершено ('\n'):
 * тоді в a->buf лежить готовий C-рядок (без \r\n). Задовгий рядок викидається. */
bool line_feed(LineAssembler *a, char c);

/* Що пульт знає про дрон. */
typedef struct {
    float alt_m;
    int battery;                    /* -1 = ще не знаємо */
    bool armed;
    char mode[16];
    char message[22];               /* 21 символ = ширина дисплея */
    uint32_t last_tlm_ms;
    bool got_tlm;
} DroneView;

void drone_view_init(DroneView *v);

/* Розібрати рядок від комп'ютера: "TLM 24.9 81 1 Guided" або "MSG Takeoff...".
 * Повертає true, якщо рядок зрозумілий і застосований; битий — ігнорується (false). */
bool pult_handle_line(DroneView *v, const char *line, uint32_t now_ms);

/* Чи є зв'язок: TLM приходив не пізніше ніж LINK_TIMEOUT_MS тому. */
bool link_ok(const DroneView *v, uint32_t now_ms);

/* =====================================================================
 * 4. Світлодіоди і текст
 * ===================================================================== */
bool green_led_on(const DroneView *v, uint32_t now_ms);   /* дрон ARMED і зв'язок є */
bool red_led_on(const DroneView *v, uint32_t now_ms);     /* блимання: швидко / повільно */

/* Записати дробове число з одним знаком після коми: 12.5 -> "12.5", -0.3 -> "-0.3".
 * printf("%f") у компактній бібліотеці мікроконтролера (newlib-nano) за замовчуванням не працює. */
void format_tenths(char *out, size_t size, float value);

#endif /* PULT_LOGIC_H */
