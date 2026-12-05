# Опис проєкту для CMake. Тобі НЕ треба його змінювати.
cmake_minimum_required(VERSION 3.16)
project(oblit_zon C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE Debug)
endif()
add_compile_options(-Wall -Wextra)

# Планувальник: карта, BFS, маршрут. Не потребує ні MAVLink, ні симулятора.
add_library(planner STATIC grid.c pathfinding.c route.c)
target_link_libraries(planner PUBLIC m)        # m = математична бібліотека (cos, sqrt, lround)

add_executable(plan plan.c)
target_link_libraries(plan planner)

add_executable(tests tests.c)
target_link_libraries(tests planner)

# Польоти — тільки якщо є MAVLink C library (урок 4 і далі).
# Отримати її: ./scripts/get_mavlink.sh  (кладе в third_party/c_library_v2, у Git не комітимо)
set(MAVLINK_DIR ${CMAKE_SOURCE_DIR}/third_party/c_library_v2 CACHE PATH "Де лежить c_library_v2")
if(EXISTS ${MAVLINK_DIR}/ardupilotmega/mavlink.h)
    add_library(flight STATIC flight.c)
    # SYSTEM: попередження всередині чужих заголовків MAVLink нам не показувати
    target_include_directories(flight SYSTEM PRIVATE ${MAVLINK_DIR})
    target_link_libraries(flight PUBLIC planner)
    foreach(program fly final_task)
        add_executable(${program} ${program}.c)
        target_link_libraries(${program} flight)
    endforeach()
    # Розв'язок викладача: скопіюй dlya-vykladacha/rozvyazky/pidsumkovyi-proekt/final_task_solution.c сюди
    if(EXISTS ${CMAKE_SOURCE_DIR}/final_task_solution.c)
        add_executable(final_task_solution final_task_solution.c)
        target_link_libraries(final_task_solution flight)
    endif()
else()
    message(NOTICE "MAVLink C library не знайдено: збираю тільки plan і tests (уроки 1–3). Для уроків 4–5: ./scripts/get_mavlink.sh")
endif()
