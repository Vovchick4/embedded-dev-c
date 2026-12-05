# Проєкт «Реальний дрон + Raspberry Pi»: бортовий журнал і вартовий.
#
# Код спільний з темою 4 (common/mav_link.c, drone.c, geo.c) — беремо його звідти,
# а не копіюємо: виправив помилку в одному місці — виправлено всюди.
#
#   ../../../tema-4-miltech/code/scripts/get_mavlink.sh     (один раз)
#   cmake -S . -B build && cmake --build build
#   ctest --test-dir build                                  (модульні тести вартового)
#   ./build/onboard_logger tcp:127.0.0.1:5763               (перевірка з SITL)
#
# На Raspberry Pi — ті самі команди (див. 03_raspberry_pi_companion.md).

cmake_minimum_required(VERSION 3.16)
project(realnyi_dron C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)
if(NOT CMAKE_BUILD_TYPE)
    set(CMAKE_BUILD_TYPE RelWithDebInfo)
endif()

set(TEMA4_CODE "${CMAKE_CURRENT_SOURCE_DIR}/../../../tema-4-miltech/code"
    CACHE PATH "Папка tema-4-miltech/code (спільний код MAVLink)")
set(MAVLINK_DIR "${TEMA4_CODE}/third_party/c_library_v2"
    CACHE PATH "Папка c_library_v2 (у ній є ardupilotmega/mavlink.h)")

if(NOT EXISTS "${TEMA4_CODE}/common/mav_link.c")
    message(FATAL_ERROR "Не знайдено спільний код: ${TEMA4_CODE}/common. Вкажи -DTEMA4_CODE=...")
endif()
if(NOT EXISTS "${MAVLINK_DIR}/ardupilotmega/mavlink.h")
    message(FATAL_ERROR
        "\nНе знайдено MAVLink C library у ${MAVLINK_DIR}\n"
        "Завантаж: ${TEMA4_CODE}/scripts/get_mavlink.sh\n"
        "або вкажи свою копію: -DMAVLINK_DIR=/шлях/до/c_library_v2\n")
endif()

add_library(drone_common STATIC
    ${TEMA4_CODE}/common/mav_link.c
    ${TEMA4_CODE}/common/geo.c
    ${TEMA4_CODE}/common/drone.c)
target_include_directories(drone_common PUBLIC ${TEMA4_CODE}/common)
target_include_directories(drone_common SYSTEM PUBLIC ${MAVLINK_DIR})
target_compile_options(drone_common PRIVATE -Wall -Wextra)
target_link_libraries(drone_common PUBLIC m)

# Вартовий — окрема бібліотека без MAVLink: її перевіряють тести
add_library(guard STATIC src/guard.c)
target_include_directories(guard PUBLIC src)
target_compile_options(guard PRIVATE -Wall -Wextra)

add_executable(onboard_logger src/onboard_logger.c)
target_link_libraries(onboard_logger PRIVATE drone_common guard)
target_compile_options(onboard_logger PRIVATE -Wall -Wextra)

add_executable(test_guard tests/test_guard.c)
target_link_libraries(test_guard PRIVATE guard)
target_compile_options(test_guard PRIVATE -Wall -Wextra)

enable_testing()
add_test(NAME guard COMMAND test_guard)
