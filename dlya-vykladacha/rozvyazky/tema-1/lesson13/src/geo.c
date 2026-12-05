/* geo.c - реалізація функцій з geo.h (вправа 6). */
#include "geo.h"

#include <math.h>

double distance2d(double x1, double y1, double x2, double y2)
{
    double dx = x2 - x1;
    double dy = y2 - y1;
    return sqrt(dx * dx + dy * dy);
}
