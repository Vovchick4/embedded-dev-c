#include "board.h"

#include <string.h>

#include "stm32f4xx_hal.h"

/* «Ручки» (handle) периферії для HAL: структура з налаштуваннями і станом. */
static ADC_HandleTypeDef hadc1;
static SPI_HandleTypeDef hspi1;
static UART_HandleTypeDef huart2;

const Ssd1306 board_display = {&hspi1, GPIOC, GPIO_PIN_7, GPIOB, GPIO_PIN_6, GPIOA, GPIO_PIN_9};

/* Кнопки: порт і пін для кожної, у порядку ButtonId. */
static GPIO_TypeDef *const BUTTON_PORT[BTN_COUNT] = {GPIOB, GPIOB, GPIOB};
static const uint16_t BUTTON_PIN[BTN_COUNT] = {GPIO_PIN_5, GPIO_PIN_4, GPIO_PIN_10};

/* ---------- Кільцевий буфер прийому UART ----------
 * Обробник переривання кладе байт у head, головний цикл забирає з tail.
 * volatile: значення змінюються «за спиною» основної програми (у перериванні),
 * компілятор не повинен тримати їх у регістрі. Розмір — степінь двійки, тоді
 * «% RX_SIZE» компілятор робить одним бітовим AND. */
#define RX_SIZE 256u
static volatile uint8_t rx_buf[RX_SIZE];
static volatile uint16_t rx_head = 0;     /* пише тільки переривання */
static volatile uint16_t rx_tail = 0;     /* пише тільки головний цикл */
static volatile uint32_t rx_dropped = 0;

static void gpio_init(void)
{
    __HAL_RCC_GPIOA_CLK_ENABLE();          /* без тактування порт «мертвий»: записи ігноруються */
    __HAL_RCC_GPIOB_CLK_ENABLE();
    __HAL_RCC_GPIOC_CLK_ENABLE();

    GPIO_InitTypeDef g = {0};

    /* Кнопки: вхід з внутрішньою підтяжкою до 3.3 В. Натиснута кнопка замикає пін на GND = 0. */
    g.Pin = GPIO_PIN_5 | GPIO_PIN_4 | GPIO_PIN_10;
    g.Mode = GPIO_MODE_INPUT;
    g.Pull = GPIO_PULLUP;
    HAL_GPIO_Init(GPIOB, &g);

    /* Виходи: зелений LED (PA8), RES дисплея (PA9). */
    g.Pin = GPIO_PIN_8 | GPIO_PIN_9;
    g.Mode = GPIO_MODE_OUTPUT_PP;
    g.Pull = GPIO_NOPULL;
    g.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(GPIOA, &g);

    /* Виходи: червоний LED (PB3), CS дисплея (PB6). */
    g.Pin = GPIO_PIN_3 | GPIO_PIN_6;
    HAL_GPIO_Init(GPIOB, &g);
    HAL_GPIO_WritePin(GPIOB, GPIO_PIN_6, GPIO_PIN_SET);   /* CS = 1: дисплей поки не слухає */

    /* Вихід: DC дисплея (PC7). */
    g.Pin = GPIO_PIN_7;
    HAL_GPIO_Init(GPIOC, &g);

    /* Потенціометр PA0: аналоговий режим (цифровий вхід вимкнено). */
    g.Pin = GPIO_PIN_0;
    g.Mode = GPIO_MODE_ANALOG;
    HAL_GPIO_Init(GPIOA, &g);
}

static void adc_init(void)
{
    __HAL_RCC_ADC1_CLK_ENABLE();
    hadc1.Instance = ADC1;
    hadc1.Init.ClockPrescaler = ADC_CLOCK_SYNC_PCLK_DIV4;
    hadc1.Init.Resolution = ADC_RESOLUTION_12B;           /* 0..4095 */
    hadc1.Init.ScanConvMode = DISABLE;                    /* один канал */
    hadc1.Init.ContinuousConvMode = DISABLE;              /* вимір лише на запит */
    hadc1.Init.DiscontinuousConvMode = DISABLE;
    hadc1.Init.ExternalTrigConvEdge = ADC_EXTERNALTRIGCONVEDGE_NONE;
    hadc1.Init.ExternalTrigConv = ADC_SOFTWARE_START;
    hadc1.Init.DataAlign = ADC_DATAALIGN_RIGHT;
    hadc1.Init.NbrOfConversion = 1;
    hadc1.Init.DMAContinuousRequests = DISABLE;
    hadc1.Init.EOCSelection = ADC_EOC_SINGLE_CONV;
    HAL_ADC_Init(&hadc1);

    ADC_ChannelConfTypeDef ch = {0};
    ch.Channel = ADC_CHANNEL_0;                           /* PA0 = ADC1_IN0 */
    ch.Rank = 1;
    ch.SamplingTime = ADC_SAMPLETIME_84CYCLES;            /* довше = точніше для 10 кОм */
    HAL_ADC_ConfigChannel(&hadc1, &ch);
}

static void spi_init(void)
{
    __HAL_RCC_SPI1_CLK_ENABLE();
    GPIO_InitTypeDef g = {0};
    g.Pin = GPIO_PIN_5 | GPIO_PIN_7;                      /* PA5 = SCK, PA7 = MOSI */
    g.Mode = GPIO_MODE_AF_PP;                             /* пін віддано периферії SPI1 */
    g.Pull = GPIO_NOPULL;
    g.Speed = GPIO_SPEED_FREQ_HIGH;
    g.Alternate = GPIO_AF5_SPI1;
    HAL_GPIO_Init(GPIOA, &g);

    hspi1.Instance = SPI1;
    hspi1.Init.Mode = SPI_MODE_MASTER;
    hspi1.Init.Direction = SPI_DIRECTION_2LINES;          /* MISO не підключаємо: дисплей лише слухає */
    hspi1.Init.DataSize = SPI_DATASIZE_8BIT;
    hspi1.Init.CLKPolarity = SPI_POLARITY_LOW;
    hspi1.Init.CLKPhase = SPI_PHASE_1EDGE;                /* режим SPI 0 — як у SSD1306 */
    hspi1.Init.NSS = SPI_NSS_SOFT;                        /* CS керуємо самі (PB6) */
    hspi1.Init.BaudRatePrescaler = SPI_BAUDRATEPRESCALER_4;   /* 16 МГц / 4 = 4 МГц */
    hspi1.Init.FirstBit = SPI_FIRSTBIT_MSB;
    hspi1.Init.TIMode = SPI_TIMODE_DISABLE;
    hspi1.Init.CRCCalculation = SPI_CRCCALCULATION_DISABLE;
    hspi1.Init.CRCPolynomial = 10;
    HAL_SPI_Init(&hspi1);
}

static void uart_init(void)
{
    __HAL_RCC_USART2_CLK_ENABLE();
    GPIO_InitTypeDef g = {0};
    g.Pin = GPIO_PIN_2 | GPIO_PIN_3;                      /* PA2 = TX, PA3 = RX — ідуть на ST-LINK */
    g.Mode = GPIO_MODE_AF_PP;
    g.Pull = GPIO_PULLUP;
    g.Speed = GPIO_SPEED_FREQ_VERY_HIGH;
    g.Alternate = GPIO_AF7_USART2;
    HAL_GPIO_Init(GPIOA, &g);

    huart2.Instance = USART2;
    huart2.Init.BaudRate = 115200;
    huart2.Init.WordLength = UART_WORDLENGTH_8B;
    huart2.Init.StopBits = UART_STOPBITS_1;
    huart2.Init.Parity = UART_PARITY_NONE;
    huart2.Init.Mode = UART_MODE_TX_RX;
    huart2.Init.HwFlowCtl = UART_HWCONTROL_NONE;
    huart2.Init.OverSampling = UART_OVERSAMPLING_16;
    HAL_UART_Init(&huart2);

    /* Переривання «прийшов байт» (RXNE). Кожен байт обробник кладе в кільцевий буфер,
     * тому нічого не губиться, навіть коли головний цикл зайнятий дисплеєм. */
    HAL_NVIC_SetPriority(USART2_IRQn, 1, 0);
    HAL_NVIC_EnableIRQ(USART2_IRQn);
    __HAL_UART_ENABLE_IT(&huart2, UART_IT_RXNE);
}

void board_init(void)
{
    /* Тактування: після скидання STM32F446 працює від внутрішнього генератора HSI 16 МГц.
     * Пульту цього з запасом, тому PLL не налаштовуємо (SystemCoreClock = 16 МГц).
     * HAL_Init() уже запустив SysTick: HAL_GetTick() рахує мілісекунди. */
    gpio_init();
    adc_init();
    spi_init();
    uart_init();
}

bool board_button_raw(ButtonId id)
{
    return HAL_GPIO_ReadPin(BUTTON_PORT[id], BUTTON_PIN[id]) == GPIO_PIN_RESET;   /* 0 = натиснута */
}

void board_led_green(bool on)
{
    HAL_GPIO_WritePin(GPIOA, GPIO_PIN_8, on ? GPIO_PIN_SET : GPIO_PIN_RESET);
}

void board_led_red(bool on)
{
    HAL_GPIO_WritePin(GPIOB, GPIO_PIN_3, on ? GPIO_PIN_SET : GPIO_PIN_RESET);
}

uint16_t board_read_pot(void)
{
    uint16_t value = 0;
    HAL_ADC_Start(&hadc1);
    if (HAL_ADC_PollForConversion(&hadc1, 2) == HAL_OK) {   /* вимір триває кілька мікросекунд */
        value = (uint16_t)HAL_ADC_GetValue(&hadc1);
    }
    HAL_ADC_Stop(&hadc1);
    return value;
}

void board_uart_write(const char *text)
{
    /* Блокуюча передача: 20 символів на 115200 — ~2 мс. Для коротких рядків це прийнятно. */
    HAL_UART_Transmit(&huart2, (const uint8_t *)text, (uint16_t)strlen(text), 50);
}

void board_uart_line(const char *text)
{
    board_uart_write(text);
    board_uart_write("\n");
}

bool board_uart_getc(char *c)
{
    if (rx_tail == rx_head) {
        return false;                                     /* порожньо */
    }
    *c = (char)rx_buf[rx_tail];
    rx_tail = (uint16_t)((rx_tail + 1u) % RX_SIZE);
    return true;
}

uint32_t board_uart_dropped(void)
{
    return rx_dropped;
}

/* Обробник переривання: має бути КОРОТКИМ — забрати байт і вийти. */
void board_uart_irq(void)
{
    uint32_t sr = USART2->SR;
    if (sr & (USART_SR_RXNE | USART_SR_ORE)) {
        uint8_t byte = (uint8_t)USART2->DR;   /* читання SR, потім DR скидає прапорці RXNE і ORE */
        uint16_t next = (uint16_t)((rx_head + 1u) % RX_SIZE);
        if (next != rx_tail) {
            rx_buf[rx_head] = byte;
            rx_head = next;
        } else {
            rx_dropped++;                     /* буфер повний — байт губимо, але не зависаємо */
        }
    }
}
