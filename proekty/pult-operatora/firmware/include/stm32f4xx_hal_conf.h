/* Налаштування бібліотеки STM32 HAL для пульта.
 *
 * HAL складається з модулів (GPIO, ADC, SPI, UART...). Тут вмикаємо ЛИШЕ ті, що потрібні
 * пульту: менше коду в прошивці і швидша збірка. Знадобився ще модуль (наприклад, TIM для ШІМ) —
 * розкоментуй його рядок нижче.
 *
 * Файл скорочено з шаблону stm32f4xx_hal_conf_template.h (STM32CubeF4).
 */
#ifndef STM32F4XX_HAL_CONF_H
#define STM32F4XX_HAL_CONF_H

#ifdef __cplusplus
extern "C" {
#endif

/* ---------- Які модулі HAL вмикаємо ---------- */
#define HAL_MODULE_ENABLED
#define HAL_RCC_MODULE_ENABLED      /* тактування */
#define HAL_GPIO_MODULE_ENABLED     /* кнопки, світлодіоди, піни дисплея */
#define HAL_CORTEX_MODULE_ENABLED   /* SysTick, NVIC (переривання) */
#define HAL_FLASH_MODULE_ENABLED    /* потрібен самому HAL (затримки Flash) */
#define HAL_PWR_MODULE_ENABLED      /* потрібен RCC */
#define HAL_DMA_MODULE_ENABLED      /* типи DMA використовують заголовки UART/SPI/ADC */
#define HAL_ADC_MODULE_ENABLED      /* потенціометр */
#define HAL_SPI_MODULE_ENABLED      /* дисплей SSD1306 */
#define HAL_UART_MODULE_ENABLED     /* USB (ST-LINK VCP) */
/* #define HAL_TIM_MODULE_ENABLED */
/* #define HAL_I2C_MODULE_ENABLED */
/* #define HAL_IWDG_MODULE_ENABLED */

/* ---------- Частоти генераторів ---------- */
#if !defined(HSE_VALUE)
#define HSE_VALUE 8000000U          /* Nucleo: 8 МГц від ST-LINK (MCO). Ми його не використовуємо */
#endif
#if !defined(HSE_STARTUP_TIMEOUT)
#define HSE_STARTUP_TIMEOUT 100U
#endif
#if !defined(HSI_VALUE)
#define HSI_VALUE 16000000U         /* внутрішній генератор 16 МГц — на ньому й працюємо */
#endif
#if !defined(LSI_VALUE)
#define LSI_VALUE 32000U
#endif
#if !defined(LSE_VALUE)
#define LSE_VALUE 32768U
#endif
#if !defined(LSE_STARTUP_TIMEOUT)
#define LSE_STARTUP_TIMEOUT 5000U
#endif
#if !defined(EXTERNAL_CLOCK_VALUE)
#define EXTERNAL_CLOCK_VALUE 12288000U
#endif

/* ---------- Система ---------- */
#define VDD_VALUE 3300U             /* живлення, мВ */
#define TICK_INT_PRIORITY 0x0FU     /* пріоритет SysTick (найнижчий) */
#define USE_RTOS 0U
#define PREFETCH_ENABLE 1U
#define INSTRUCTION_CACHE_ENABLE 1U
#define DATA_CACHE_ENABLE 1U

/* Реєстрація колбеків через функції — не використовуємо */
#define USE_HAL_ADC_REGISTER_CALLBACKS 0U
#define USE_HAL_SPI_REGISTER_CALLBACKS 0U
#define USE_HAL_UART_REGISTER_CALLBACKS 0U
#define USE_SPI_CRC 0U

/* ---------- Заголовки увімкнених модулів ---------- */
#ifdef HAL_RCC_MODULE_ENABLED
#include "stm32f4xx_hal_rcc.h"
#endif
#ifdef HAL_GPIO_MODULE_ENABLED
#include "stm32f4xx_hal_gpio.h"
#endif
#ifdef HAL_DMA_MODULE_ENABLED
#include "stm32f4xx_hal_dma.h"
#endif
#ifdef HAL_CORTEX_MODULE_ENABLED
#include "stm32f4xx_hal_cortex.h"
#endif
#ifdef HAL_ADC_MODULE_ENABLED
#include "stm32f4xx_hal_adc.h"
#endif
#ifdef HAL_FLASH_MODULE_ENABLED
#include "stm32f4xx_hal_flash.h"
#endif
#ifdef HAL_PWR_MODULE_ENABLED
#include "stm32f4xx_hal_pwr.h"
#endif
#ifdef HAL_SPI_MODULE_ENABLED
#include "stm32f4xx_hal_spi.h"
#endif
#ifdef HAL_TIM_MODULE_ENABLED
#include "stm32f4xx_hal_tim.h"
#endif
#ifdef HAL_UART_MODULE_ENABLED
#include "stm32f4xx_hal_uart.h"
#endif
#ifdef HAL_I2C_MODULE_ENABLED
#include "stm32f4xx_hal_i2c.h"
#endif
#ifdef HAL_IWDG_MODULE_ENABLED
#include "stm32f4xx_hal_iwdg.h"
#endif

/* Перевірка параметрів функцій HAL вимкнена (USE_FULL_ASSERT не визначено). */
#define assert_param(expr) ((void)0U)

#ifdef __cplusplus
}
#endif

#endif /* STM32F4XX_HAL_CONF_H */
