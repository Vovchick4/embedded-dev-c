# Тема 4. Один CMake-проєкт для всіх програм з MAVLink C library.
#
# 1) Один раз завантажити бібліотеку MAVLink (лише заголовки, ~100 МБ коду не збираємо):
#      ./scripts/get_mavlink.sh
# 2) Зібрати й запустити програму найпростіше так:
#      ./scripts/run.sh lesson03_connect
#    або вручну:
#      cmake -S . -B build
#      cmake --build build
#      ./build/lesson03_connect
#
# Інша папка з бібліотекою:  cmake -S . -B build -DMAVLINK_DIR=/шлях/до/c_library_v2

cmake_minimum_required(VERSION 3.16)
project(tema4_miltech C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)          # чистий -std=c11, без розширень GNU
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE RelWithDebInfo)
endif()

# --- MAVLink C library (c_library_v2) -------------------------------------------
set(MAVLINK_DIR "${CMAKE_CURRENT_SOURCE_DIR}/third_party/c_library_v2"
    CACHE PATH "Папка c_library_v2 (у ній є ardupilotmega/mavlink.h)")
if(NOT EXISTS "${MAVLINK_DIR}/ardupilotmega/mavlink.h")
    message(FATAL_ERROR
        "\nНе знайдено MAVLink C library у ${MAVLINK_DIR}\n"
        "Завантаж її однією командою (з папки tema-4-miltech/code):\n"
        "    ./scripts/get_mavlink.sh\n"
        "або вкажи свою копію: cmake -S . -B build -DMAVLINK_DIR=/шлях/до/c_library_v2\n")
endif()

# --- Спільний код: канал MAVLink, геометрія, кроки польоту ----------------------
add_library(drone_common STATIC
    common/mav_link.c
    common/geo.c
    common/drone.c)
target_include_directories(drone_common PUBLIC ${CMAKE_CURRENT_SOURCE_DIR}/common)
# SYSTEM: попередження з чужих заголовків бібліотеки не змішуються з нашими
target_include_directories(drone_common SYSTEM PUBLIC ${MAVLINK_DIR})
target_compile_options(drone_common PRIVATE -Wall -Wextra)
target_link_libraries(drone_common PUBLIC m)

# Одна програма = один .c + спільний код
function(add_drone_program name source)
    add_executable(${name} ${source})
    target_link_libraries(${name} PRIVATE drone_common)
    target_compile_options(${name} PRIVATE -Wall -Wextra)
endfunction()

# Приклади уроків
add_drone_program(lesson03_connect         src/lesson03_connect.c)
add_drone_program(lesson04_telemetry       src/lesson04_telemetry.c)
add_drone_program(lesson05_takeoff_land    src/lesson05_takeoff_land.c)
add_drone_program(lesson05_goto            src/lesson05_goto.c)
add_drone_program(lesson06_route           src/lesson06_route.c)
add_drone_program(lesson06_geofence_check  src/lesson06_geofence_check.c)
add_drone_program(lesson06_mission_upload  src/lesson06_mission_upload.c)
add_drone_program(lesson07_params          src/lesson07_params.c)
add_drone_program(lesson09_sitl_test       src/lesson09_sitl_test.c)

# Заготовки вправ, які виконуються в SITL (з TODO)
add_drone_program(lesson04_dashboard_todo   exercises/sitl/lesson04_dashboard_todo.c)
add_drone_program(lesson06_battery_rtl_todo exercises/sitl/lesson06_battery_rtl_todo.c)

# Вправи без дрона — звичайні програми без MAVLink (можна й просто gcc, див. уроки)
foreach(n 01 02 03 04 05 06 07 08 09)
    add_executable(lesson${n}_exercises exercises/lesson${n}_exercises.c)
    target_compile_options(lesson${n}_exercises PRIVATE -Wall -Wextra)
    target_link_libraries(lesson${n}_exercises PRIVATE m)
endforeach()

# Автотест у SITL можна запускати через CTest: ctest --test-dir build -R sitl
enable_testing()
add_test(NAME sitl_rtl COMMAND lesson09_sitl_test)
