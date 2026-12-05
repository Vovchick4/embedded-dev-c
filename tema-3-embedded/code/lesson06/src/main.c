/*
 * Урок 6. АЦП: потенціометр на A0 і напруга батареї 3S на A1 через дільник 33 кОм / 10 кОм.
 * Схема: потенціометр — крайні виводи на 3V3 і GND, середній -> A0 (PA0 = ADC1_IN0).
 *        батарея (+) -> 33 кОм -> A1 (PA1 = ADC1_IN1) -> 10 кОм -> GND; мінус батареї -> GND Nucleo.
 * Без батареї з'єднай A1 з GND, інакше побачиш «шум» висячого входу.
 *
 * Усі розрахунки — у цілих мілівольтах (без float): так роблять у прошивках, і printf не потребує
 * підтримки дробових чисел.
 */
#include "board.h"

#include <stdio.h>

#define VREF_MV        3300U     /* опорна напруга АЦП (VDDA на Nucleo) */
#define ADC_MAX        4095U     /* 12 біт: 0..4095 */
#define R_TOP_OHM      33000U    /* верхній резистор дільника */
#define R_BOTTOM_OHM   10000U    /* нижній резистор дільника */
#define CELLS          3U        /* 3S LiPo */
#define CELL_EMPTY_MV  3500U     /* 0 % */
#define CELL_FULL_MV   4200U     /* 100 % */
#define AVG_SIZE       16U

static ADC_HandleTypeDef hadc1;

/* Ковзне середнє на кільцевому буфері (тема 2) — прибирає шум АЦП */
typedef struct {
    uint16_t buf[AVG_SIZE];
    uint32_t index;
    uint32_t count;
    uint32_t sum;
} MovingAverage;

static uint16_t avg_add(MovingAverage *a, uint16_t value)
{
    if (a->count == AVG_SIZE) {
        a->sum -= a->buf[a->index];    /* викидаємо найстаріше значення */
    } else {
        a->count++;
    }
    a->buf[a->index] = value;
    a->sum += value;
    a->index = (a->index + 1U) % AVG_SIZE;
    return (uint16_t)(a->sum / a->count);
}

static void adc_init(void)
{
    GPIO_InitTypeDef gpio = {0};

    __HAL_RCC_GPIOA_CLK_ENABLE();
    __HAL_RCC_ADC1_CLK_ENABLE();

    /* PA0, PA1 — аналоговий режим: цифровий вхід вимкнено, пін іде прямо на АЦП */
    gpio.Pin = GPIO_PIN_0 | GPIO_PIN_1;
    gpio.Mode = GPIO_MODE_ANALOG;
    gpio.Pull = GPIO_NOPULL;
    HAL_GPIO_Init(GPIOA, &gpio);

    hadc1.Instance = ADC1;
    hadc1.Init.ClockPrescaler = ADC_CLOCK_SYNC_PCLK_DIV4;  /* 84 МГц / 4 = 21 МГц (максимум 36) */
    hadc1.Init.Resolution = ADC_RESOLUTION_12B;
    hadc1.Init.ScanConvMode = DISABLE;                     /* один канал за раз */
    hadc1.Init.ContinuousConvMode = DISABLE;               /* одне перетворення на запуск */
    hadc1.Init.DiscontinuousConvMode = DISABLE;
    hadc1.Init.ExternalTrigConvEdge = ADC_EXTERNALTRIGCONVEDGE_NONE;
    hadc1.Init.ExternalTrigConv = ADC_SOFTWARE_START;      /* запускаємо програмно */
    hadc1.Init.DataAlign = ADC_DATAALIGN_RIGHT;
    hadc1.Init.NbrOfConversion = 1;
    hadc1.Init.DMAContinuousRequests = DISABLE;
    hadc1.Init.EOCSelection = ADC_EOC_SINGLE_CONV;
    if (HAL_ADC_Init(&hadc1) != HAL_OK) {
        Error_Handler();
    }
}

/* Одне вимірювання каналу: вибрати канал -> старт -> дочекатися -> прочитати */
static uint16_t adc_read(uint32_t channel)
{
    ADC_ChannelConfTypeDef ch = {0};
    ch.Channel = channel;
    ch.Rank = 1;
    ch.SamplingTime = ADC_SAMPLETIME_480CYCLES;   /* довга вибірка — стабільніше з дільником 10 кОм */
    if (HAL_ADC_ConfigChannel(&hadc1, &ch) != HAL_OK) {
        Error_Handler();
    }
    HAL_ADC_Start(&hadc1);
    uint16_t raw = 0;
    if (HAL_ADC_PollForConversion(&hadc1, 10) == HAL_OK) {
        raw = (uint16_t)HAL_ADC_GetValue(&hadc1);
    }
    HAL_ADC_Stop(&hadc1);
    return raw;
}

static uint32_t adc_to_mv(uint16_t raw)
{
    return (uint32_t)raw * VREF_MV / ADC_MAX;
}

static uint32_t battery_mv(uint16_t raw)
{
    /* Uбат = Uвих * (R1 + R2) / R2 = Uвих * 4.3 */
    return adc_to_mv(raw) * (R_TOP_OHM + R_BOTTOM_OHM) / R_BOTTOM_OHM;
}

static uint32_t battery_percent(uint32_t bat_mv)
{
    uint32_t cell = bat_mv / CELLS;
    if (cell <= CELL_EMPTY_MV) {
        return 0;
    }
    if (cell >= CELL_FULL_MV) {
        return 100;
    }
    return ((cell - CELL_EMPTY_MV) * 100U + (CELL_FULL_MV - CELL_EMPTY_MV) / 2U)
           / (CELL_FULL_MV - CELL_EMPTY_MV);   /* + половина дільника = округлення */
}

int main(void)
{
    board_init();
    adc_init();
    printf("Урок 6: АЦП\n");

    MovingAverage pot_avg = {0};
    MovingAverage bat_avg = {0};
    uint16_t pot_raw = 0;
    uint16_t bat_raw = 0;
    uint32_t last_sample = HAL_GetTick();
    uint32_t last_print = HAL_GetTick();

    for (;;) {
        /* Вимірюємо кожні 10 мс і усереднюємо 16 останніх відліків */
        if (HAL_GetTick() - last_sample >= 10U) {
            last_sample = HAL_GetTick();
            pot_raw = avg_add(&pot_avg, adc_read(ADC_CHANNEL_0));
            bat_raw = avg_add(&bat_avg, adc_read(ADC_CHANNEL_1));
        }
        /* Друкуємо двічі на секунду */
        if (HAL_GetTick() - last_print >= 500U) {
            last_print = HAL_GetTick();
            uint32_t pot_mv = adc_to_mv(pot_raw);
            uint32_t bat = battery_mv(bat_raw);
            printf("POT raw=%4u U=%lu.%02lu В | BAT raw=%4u U=%lu.%02lu В (%lu мВ/банка) %lu%%\n",
                   (unsigned)pot_raw, (unsigned long)(pot_mv / 1000U), (unsigned long)(pot_mv % 1000U / 10U),
                   (unsigned)bat_raw, (unsigned long)(bat / 1000U), (unsigned long)(bat % 1000U / 10U),
                   (unsigned long)(bat / CELLS), (unsigned long)battery_percent(bat));
        }
    }
}
