/* battery.h - оголошення функцій для роботи з батареєю (готовий код, приклад модуля). */
#ifndef BATTERY_H
#define BATTERY_H

/* Відсоток заряду LiPo-батареї за напругою.
   3.5 В на банку = 0%, 4.2 В на банку = 100%, між ними - лінійно.
   Результат обмежено 0..100. Якщо cells <= 0 - повертає 0. */
int battery_percent(double pack_voltage, int cells);

/* Текстовий статус: "OK" (>= 50%), "LOW" (20..49%), "CRITICAL" (< 20%). */
const char *battery_status(int percent);

#endif /* BATTERY_H */
