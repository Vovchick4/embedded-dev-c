/*
 * Урок 13. Надійність: незалежний сторожовий таймер (IWDG), причина скидання, стани датчика, логування.
 * Схема: BMP280 на I2C1 (VCC -> 3V3, GND -> GND, SDA -> D14, SCL -> D15).
 * Під час роботи висмикни дріт SDA — побачиш DEGRADED -> FAILED, встав назад — OK.
 * Команда 'h' у Serial Monitor імітує зависання — через ~4 с IWDG перезапустить плату.
 */
#include "board.h"
#include "bmp280.h"

#include <stdarg.h>
#include <stdbool.h>
#include <stdio.h>

/* ---------- Логування з рівнями ---------- */
typedef enum { LOG_DEBUG = 0, LOG_INFO, LOG_WARN, LOG_ERROR } LogLevel;
static const LogLevel LOG_THRESHOLD = LOG_INFO;   /* DEBUG-повідомлення не друкуємо */
static const char *const LEVEL_NAMES[] = {"DEBUG", "INFO", "WARN", "ERROR"};

static void log_msg(LogLevel level, const char *fmt, ...)
{
    if (level < LOG_THRESHOLD) {
        return;
    }
    char text[96];   /* кирилиця в UTF-8 — 2 байти на літеру, буфер потрібен більший */
    va_list ap;
    va_start(ap, fmt);
    vsnprintf(text, sizeof text, fmt, ap);
    va_end(ap);
    uint32_t ms = HAL_GetTick();
    printf("[%6lu.%03lu] %s: %s\n", (unsigned long)(ms / 1000U), (unsigned long)(ms % 1000U),
           LEVEL_NAMES[level], text);
}

/* ---------- Причина останнього скидання ---------- */
static const char *reset_cause(void)
{
    /* Порядок важливий: при скиданні від watchdog теж встановлюється PINRST */
    if (__HAL_RCC_GET_FLAG(RCC_FLAG_IWDGRST)) {
        return "IWDG (незалежний watchdog — зависання!)";
    }
    if (__HAL_RCC_GET_FLAG(RCC_FLAG_WWDGRST)) {
        return "WWDG (віконний watchdog)";
    }
    if (__HAL_RCC_GET_FLAG(RCC_FLAG_SFTRST)) {
        return "програмне скидання (NVIC_SystemReset)";
    }
    if (__HAL_RCC_GET_FLAG(RCC_FLAG_LPWRRST)) {
        return "низьке живлення";
    }
    if (__HAL_RCC_GET_FLAG(RCC_FLAG_BORRST)) {
        return "увімкнення живлення / просадка напруги (POR/BOR)";
    }
    if (__HAL_RCC_GET_FLAG(RCC_FLAG_PINRST)) {
        return "кнопка RESET (пін NRST) або перепрошивка";
    }
    return "невідома";
}

/* ---------- IWDG ---------- */
static IWDG_HandleTypeDef hiwdg;

static void watchdog_init(void)
{
    /* IWDG рахує від LSI ~32 кГц: 32000 / 64 = 500 Гц; 2000 тіків = 4 с.
       Увага: LSI неточний (17–47 кГц за даташитом), тож реальний час — приблизно 3–6 с.
       Запущений IWDG зупинити неможливо до наступного скидання. */
    hiwdg.Instance = IWDG;
    hiwdg.Init.Prescaler = IWDG_PRESCALER_64;
    hiwdg.Init.Reload = 2000U;          /* максимум 4095 */
    if (HAL_IWDG_Init(&hiwdg) != HAL_OK) {
        Error_Handler();
    }
}

/* ---------- I2C і стан датчика ---------- */
static I2C_HandleTypeDef hi2c1;

static void i2c1_init(void)
{
    GPIO_InitTypeDef gpio = {0};
    __HAL_RCC_GPIOB_CLK_ENABLE();
    __HAL_RCC_I2C1_CLK_ENABLE();
    gpio.Pin = GPIO_PIN_8 | GPIO_PIN_9;
    gpio.Mode = GPIO_MODE_AF_OD;
    gpio.Pull = GPIO_PULLUP;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF4_I2C1;
    HAL_GPIO_Init(GPIOB, &gpio);

    hi2c1.Instance = I2C1;
    hi2c1.Init.ClockSpeed = 100000;
    hi2c1.Init.DutyCycle = I2C_DUTYCYCLE_2;
    hi2c1.Init.AddressingMode = I2C_ADDRESSINGMODE_7BIT;
    hi2c1.Init.DualAddressMode = I2C_DUALADDRESS_DISABLE;
    hi2c1.Init.GeneralCallMode = I2C_GENERALCALL_DISABLE;
    hi2c1.Init.NoStretchMode = I2C_NOSTRETCH_DISABLE;
    if (HAL_I2C_Init(&hi2c1) != HAL_OK) {
        Error_Handler();
    }
}

/* Після обриву дроту периферія I2C може «застрягти» в стані BUSY. Найпростіше лікування —
   вимкнути й знову ввімкнути модуль (повна процедура ще й «прокачує» SCL 9 імпульсами). */
static void i2c1_recover(void)
{
    HAL_I2C_DeInit(&hi2c1);
    __HAL_RCC_I2C1_FORCE_RESET();
    __HAL_RCC_I2C1_RELEASE_RESET();
    i2c1_init();
}

typedef enum { SENSOR_OK, SENSOR_DEGRADED, SENSOR_FAILED } SensorState;
static const char *const STATE_NAMES[] = {"OK", "DEGRADED", "FAILED"};
#define FAILS_TO_FAILED   5          /* 5 поганих читань поспіль -> FAILED */
#define REINIT_PERIOD_MS  2000U

typedef struct {
    Bmp280 dev;
    SensorState state;
    int consecutive_fails;
    uint32_t last_good_pa;
    uint32_t last_reinit_ms;
} BaroMonitor;

static bool pressure_plausible(uint32_t pa)
{
    return pa > 30000U && pa < 110000U;   /* від ~9 км над морем до сильного антициклону */
}

static void set_state(BaroMonitor *m, SensorState s)
{
    if (s == m->state) {
        return;
    }
    LogLevel lvl = (s == SENSOR_OK) ? LOG_INFO : (s == SENSOR_DEGRADED ? LOG_WARN : LOG_ERROR);
    log_msg(lvl, "BMP280: %s -> %s", STATE_NAMES[m->state], STATE_NAMES[s]);
    m->state = s;
}

static void try_init(BaroMonitor *m)
{
    m->last_reinit_ms = HAL_GetTick();
    i2c1_recover();
    if (bmp280_init(&m->dev, &hi2c1, BMP280_ADDR_LOW) == HAL_OK) {
        m->consecutive_fails = 0;
        set_state(m, SENSOR_OK);
    } else {
        log_msg(LOG_DEBUG, "BMP280: ініціалізація не вдалася");
    }
}

static void update_sensor(BaroMonitor *m)
{
    if (m->state == SENSOR_FAILED) {
        if (HAL_GetTick() - m->last_reinit_ms >= REINIT_PERIOD_MS) {
            try_init(m);    /* «оживляємо» датчик раз на 2 с, а не щоразу */
        }
        return;
    }
    int32_t t = 0;
    uint32_t p = 0;
    bool ok = (bmp280_read(&m->dev, &t, &p) == HAL_OK) && pressure_plausible(p / 256U);
    if (ok) {
        m->last_good_pa = p / 256U;
        m->consecutive_fails = 0;
        set_state(m, SENSOR_OK);
    } else {
        m->consecutive_fails++;
        set_state(m, m->consecutive_fails >= FAILS_TO_FAILED ? SENSOR_FAILED : SENSOR_DEGRADED);
    }
}

int main(void)
{
    board_init();
    HAL_Delay(300);

    const char *cause = reset_cause();
    bool by_watchdog = __HAL_RCC_GET_FLAG(RCC_FLAG_IWDGRST) != 0U;
    __HAL_RCC_CLEAR_RESET_FLAGS();      /* інакше прапорці «доживуть» до наступного старту */
    log_msg(by_watchdog ? LOG_ERROR : LOG_INFO, "Старт. Причина скидання: %s", cause);

    __HAL_DBGMCU_FREEZE_IWDG();         /* під налагоджувачем на паузі IWDG теж стоїть */
    watchdog_init();

    i2c1_init();
    BaroMonitor baro = {0};
    baro.state = SENSOR_FAILED;
    try_init(&baro);
    if (baro.state != SENSOR_OK) {
        log_msg(LOG_ERROR, "BMP280 не знайдено, працюємо без нього і пробуємо ще");
    }

    uint32_t last_sensor = HAL_GetTick();
    uint32_t last_report = HAL_GetTick();
    for (;;) {
        if (HAL_GetTick() - last_sensor >= 100U) {
            last_sensor = HAL_GetTick();
            update_sensor(&baro);
        }
        if (HAL_GetTick() - last_report >= 1000U) {
            last_report = HAL_GetTick();
            log_msg(baro.state == SENSOR_OK ? LOG_INFO : LOG_WARN, "тиск %lu Па, стан %s, збоїв поспіль %d",
                    (unsigned long)baro.last_good_pa, STATE_NAMES[baro.state], baro.consecutive_fails);
        }
        uint8_t c;
        if (HAL_UART_Receive(&huart2, &c, 1, 0) == HAL_OK && c == 'h') {
            log_msg(LOG_WARN, "Імітуємо зависання: нескінченний цикл без HAL_IWDG_Refresh()");
            for (;;) {
                /* watchdog не «годують» — через ~4 с апаратний перезапуск */
            }
        }
        HAL_IWDG_Refresh(&hiwdg);       /* «я живий»: поки цикл крутиться, IWDG не спрацює */
    }
}
