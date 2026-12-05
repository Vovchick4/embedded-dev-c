/*
 * FreeRTOSConfig.h — налаштування ядра FreeRTOS для Nucleo-F446RE (Cortex-M4F, 84 МГц).
 * Шаблон — FreeRTOS-Kernel/examples/template_configuration/FreeRTOSConfig.h, тут лише потрібне курсу.
 */
#ifndef FREERTOS_CONFIG_H
#define FREERTOS_CONFIG_H

/* SystemCoreClock (CMSIS) потрібен ядру, щоб налаштувати SysTick на 1 кГц.
   Цей файл підключають і з асемблера порту, тому оголошення ховаємо від нього. */
#if defined(__GNUC__) && !defined(__ASSEMBLER__)
#include <stdint.h>
extern uint32_t SystemCoreClock;
#endif

/* ---- Планувальник ---- */
#define configUSE_PREEMPTION                    1        /* витісняльна багатозадачність */
#define configCPU_CLOCK_HZ                      (SystemCoreClock)
#define configTICK_RATE_HZ                      1000     /* тік ядра 1 мс: vTaskDelay(10) = 10 мс */
#define configMAX_PRIORITIES                    5        /* пріоритети 0 (idle) .. 4 */
#define configMINIMAL_STACK_SIZE                128      /* у СЛОВАХ по 4 байти = 512 байт */
#define configMAX_TASK_NAME_LEN                 12
#define configTICK_TYPE_WIDTH_IN_BITS           TICK_TYPE_WIDTH_32_BITS
#define configIDLE_SHOULD_YIELD                 1
#define configUSE_TIME_SLICING                  1

/* ---- Пам'ять ---- */
#define configSUPPORT_DYNAMIC_ALLOCATION        1
#define configSUPPORT_STATIC_ALLOCATION         0
#define configTOTAL_HEAP_SIZE                   (16U * 1024U)   /* купа FreeRTOS (heap_4.c), у RAM .bss */

/* ---- Можливості ---- */
#define configUSE_MUTEXES                       1
#define configUSE_COUNTING_SEMAPHORES           1
#define configUSE_TIMERS                        0
#define configUSE_IDLE_HOOK                     0
#define configUSE_TICK_HOOK                     0
#define configUSE_MALLOC_FAILED_HOOK            1        /* pvPortMalloc повернув NULL -> хук */
#define configCHECK_FOR_STACK_OVERFLOW          2        /* перевірка переповнення стека задач */
#define configQUEUE_REGISTRY_SIZE               0
#define configUSE_TRACE_FACILITY                0
#define configUSE_NEWLIB_REENTRANT              0

/* ---- Які API-функції збирати ---- */
#define INCLUDE_vTaskDelay                      1
#define INCLUDE_xTaskDelayUntil                 1
#define INCLUDE_vTaskDelete                     1
#define INCLUDE_uxTaskGetStackHighWaterMark     1
#define INCLUDE_xTaskGetSchedulerState          1
#define INCLUDE_vTaskPrioritySet                0
#define INCLUDE_uxTaskPriorityGet               0

/* ---- Пріоритети переривань (Cortex-M: МЕНШЕ число = ВИЩИЙ пріоритет) ---- */
#define configPRIO_BITS                                 4      /* у STM32F4 4 біти пріоритету: 0..15 */
#define configLIBRARY_LOWEST_INTERRUPT_PRIORITY         15
/* Переривання з пріоритетом 5..15 МОЖУТЬ викликати ...FromISR(); 0..4 — не можуть (але їх ядро не блокує) */
#define configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY    5
#define configKERNEL_INTERRUPT_PRIORITY      (configLIBRARY_LOWEST_INTERRUPT_PRIORITY << (8 - configPRIO_BITS))
#define configMAX_SYSCALL_INTERRUPT_PRIORITY (configLIBRARY_MAX_SYSCALL_INTERRUPT_PRIORITY << (8 - configPRIO_BITS))

/* Помилка в логіці (наприклад, ...FromISR із забороненого пріоритету) — зупинитись тут */
#define configASSERT(x)  do { if ((x) == 0) { taskDISABLE_INTERRUPTS(); for (;;) {} } } while (0)

/* ---- Обробники переривань ядра під іменами з таблиці векторів startup-файла ---- */
#define vPortSVCHandler     SVC_Handler
#define xPortPendSVHandler  PendSV_Handler
#define xPortSysTickHandler SysTick_Handler

#endif /* FREERTOS_CONFIG_H */
