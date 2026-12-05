/*
 * hal_timebase_tim6.c — «годинник» HAL (HAL_GetTick, HAL_Delay) від таймера TIM6 замість SysTick.
 *
 * Навіщо: SysTick забирає FreeRTOS (xPortSysTickHandler = SysTick_Handler). Якщо HAL теж тікатиме
 * від SysTick, обидва будуть сперечатися за один таймер. Тому HAL отримує окремий TIM6.
 * Так само робить STM32CubeMX, коли в проєкті є FreeRTOS (System Core -> SYS -> Timebase Source = TIM6).
 * Основа — шаблон HAL stm32f4xx_hal_timebase_tim_template.c.
 */
#include "stm32f4xx_hal.h"

static TIM_HandleTypeDef htim6;

/* HAL_InitTick у HAL оголошена як __weak — наша версія її замінює.
   HAL викликає її з HAL_Init() і ще раз з HAL_RCC_ClockConfig() після зміни частоти. */
HAL_StatusTypeDef HAL_InitTick(uint32_t TickPriority)
{
    RCC_ClkInitTypeDef clk;
    uint32_t flash_latency;

    __HAL_RCC_TIM6_CLK_ENABLE();
    HAL_RCC_GetClockConfig(&clk, &flash_latency);

    /* Частота таймерів APB1: якщо подільник APB1 не 1 — удвічі більша за PCLK1 */
    uint32_t tim_clock = HAL_RCC_GetPCLK1Freq();
    if (clk.APB1CLKDivider != RCC_HCLK_DIV1) {
        tim_clock *= 2U;
    }

    htim6.Instance = TIM6;
    htim6.Init.Prescaler = tim_clock / 1000000U - 1U;   /* лічильник 1 МГц */
    htim6.Init.Period = 1000U - 1U;                     /* переповнення кожну 1 мс */
    htim6.Init.ClockDivision = TIM_CLOCKDIVISION_DIV1;
    htim6.Init.CounterMode = TIM_COUNTERMODE_UP;
    htim6.Init.AutoReloadPreload = TIM_AUTORELOAD_PRELOAD_DISABLE;
    if (HAL_TIM_Base_Init(&htim6) != HAL_OK) {
        return HAL_ERROR;
    }
    if (TickPriority >= (1UL << __NVIC_PRIO_BITS)) {
        return HAL_ERROR;
    }
    HAL_NVIC_SetPriority(TIM6_DAC_IRQn, TickPriority, 0U);
    HAL_NVIC_EnableIRQ(TIM6_DAC_IRQn);
    uwTickPrio = TickPriority;
    return HAL_TIM_Base_Start_IT(&htim6);
}

void HAL_SuspendTick(void)
{
    __HAL_TIM_DISABLE_IT(&htim6, TIM_IT_UPDATE);
}

void HAL_ResumeTick(void)
{
    __HAL_TIM_ENABLE_IT(&htim6, TIM_IT_UPDATE);
}

void TIM6_DAC_IRQHandler(void)
{
    HAL_TIM_IRQHandler(&htim6);
}

/* Єдиний у проєкті HAL_TIM_PeriodElapsedCallback: якщо знадобляться інші таймери — додавай гілки сюди */
void HAL_TIM_PeriodElapsedCallback(TIM_HandleTypeDef *htim)
{
    if (htim->Instance == TIM6) {
        HAL_IncTick();
    }
}
