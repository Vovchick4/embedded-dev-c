/*
 * stm32f4xx_hal_conf.h — конфігурація STM32CubeF4 HAL для курсу (Nucleo-F446RE).
 *
 * Звідки взявся: скорочена копія stm32f4xx_hal_conf_template.h з пакета STM32CubeF4
 * (Drivers/STM32F4xx_HAL_Driver/Inc). Кожен HAL-проєкт ЗОБОВ'ЯЗАНИЙ мати цей файл:
 * stm32f4xx_hal.h підключає саме "stm32f4xx_hal_conf.h". У PlatformIO (framework = stm32cube)
 * він лежить у папці include/ проєкту.
 *
 * Що тут налаштовується:
 *  1) які модулі HAL увімкнені (HAL_xxx_MODULE_ENABLED);
 *  2) частоти генераторів (HSE/HSI/LSI/LSE) — HAL рахує з них таймінги;
 *  3) пріоритет переривання системного тіку і кеші Flash.
 */
#ifndef STM32F4XX_HAL_CONF_H
#define STM32F4XX_HAL_CONF_H

#ifdef __cplusplus
extern "C" {
#endif

/* ---------- 1. Модулі HAL, які використовує курс ---------- */
#define HAL_MODULE_ENABLED
#define HAL_ADC_MODULE_ENABLED
#define HAL_CORTEX_MODULE_ENABLED
#define HAL_DMA_MODULE_ENABLED
#define HAL_EXTI_MODULE_ENABLED
#define HAL_FLASH_MODULE_ENABLED
#define HAL_GPIO_MODULE_ENABLED
#define HAL_I2C_MODULE_ENABLED
#define HAL_IWDG_MODULE_ENABLED
#define HAL_PWR_MODULE_ENABLED
#define HAL_RCC_MODULE_ENABLED
#define HAL_SPI_MODULE_ENABLED
#define HAL_TIM_MODULE_ENABLED
#define HAL_UART_MODULE_ENABLED

/* ---------- 2. Генератори ---------- */
/* Кварцу HSE на Nucleo-F446RE за замовчуванням немає; 8 МГц може давати ST-LINK (MCO).
   Ми тактуємось від внутрішнього HSI, але константа потрібна HAL. */
#if !defined(HSE_VALUE)
#define HSE_VALUE              8000000U
#endif
#if !defined(HSE_STARTUP_TIMEOUT)
#define HSE_STARTUP_TIMEOUT    100U
#endif
#if !defined(HSI_VALUE)
#define HSI_VALUE              16000000U   /* внутрішній RC-генератор 16 МГц */
#endif
#if !defined(LSI_VALUE)
#define LSI_VALUE              32000U      /* ~32 кГц, від нього працює IWDG */
#endif
#if !defined(LSE_VALUE)
#define LSE_VALUE              32768U
#endif
#if !defined(LSE_STARTUP_TIMEOUT)
#define LSE_STARTUP_TIMEOUT    5000U
#endif
#if !defined(EXTERNAL_CLOCK_VALUE)
#define EXTERNAL_CLOCK_VALUE   12288000U
#endif

/* ---------- 3. Системні налаштування ---------- */
#define VDD_VALUE                    3300U
#define TICK_INT_PRIORITY            0x0FU   /* найнижчий пріоритет для тіку 1 мс */
#define USE_RTOS                     0U
#define PREFETCH_ENABLE              1U
#define INSTRUCTION_CACHE_ENABLE     1U
#define DATA_CACHE_ENABLE            1U

/* Реєстрацію callback-ів через вказівники не використовуємо: перевизначаємо слабкі (weak) функції */
#define USE_HAL_ADC_REGISTER_CALLBACKS    0U
#define USE_HAL_I2C_REGISTER_CALLBACKS    0U
#define USE_HAL_SPI_REGISTER_CALLBACKS    0U
#define USE_HAL_TIM_REGISTER_CALLBACKS    0U
#define USE_HAL_UART_REGISTER_CALLBACKS   0U

/* Розкоментуй для налагодження: assert_param() перевірятиме аргументи HAL-функцій */
/* #define USE_FULL_ASSERT    1U */

/* SPI: перевірка CRC апаратно (не використовуємо, але макрос потрібен драйверу) */
#define USE_SPI_CRC                  0U

/* ---------- Підключення заголовків увімкнених модулів ---------- */
#ifdef HAL_RCC_MODULE_ENABLED
#include "stm32f4xx_hal_rcc.h"
#endif
#ifdef HAL_GPIO_MODULE_ENABLED
#include "stm32f4xx_hal_gpio.h"
#endif
#ifdef HAL_EXTI_MODULE_ENABLED
#include "stm32f4xx_hal_exti.h"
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
#ifdef HAL_I2C_MODULE_ENABLED
#include "stm32f4xx_hal_i2c.h"
#endif
#ifdef HAL_IWDG_MODULE_ENABLED
#include "stm32f4xx_hal_iwdg.h"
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

/* ---------- assert_param ---------- */
#ifdef USE_FULL_ASSERT
#define assert_param(expr) ((expr) ? (void)0U : assert_failed((uint8_t *)__FILE__, __LINE__))
void assert_failed(uint8_t *file, uint32_t line);
#else
#define assert_param(expr) ((void)0U)
#endif

#ifdef __cplusplus
}
#endif

#endif /* STM32F4XX_HAL_CONF_H */
