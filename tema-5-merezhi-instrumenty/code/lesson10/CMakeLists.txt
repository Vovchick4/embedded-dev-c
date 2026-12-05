# Урок 10. Навчальний проєкт для CI: монітор батареї (бібліотека + програма + тести на Unity).
# Локально:
#   ./get_unity.sh
#   cmake -S . -B build
#   cmake --build build
#   ctest --test-dir build --output-on-failure
cmake_minimum_required(VERSION 3.16)
project(BatteryMonitor LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

add_library(battery src/battery.c)
target_include_directories(battery PUBLIC include)
target_compile_options(battery PRIVATE -Wall -Wextra -Werror)

add_executable(battery_monitor src/main.c)
target_link_libraries(battery_monitor PRIVATE battery)
target_compile_options(battery_monitor PRIVATE -Wall -Wextra -Werror)

# Тести збираємо, тільки якщо Unity завантажено (./get_unity.sh): програма збереться і без нього.
set(UNITY_DIR ${CMAKE_SOURCE_DIR}/third_party/Unity)
if(EXISTS ${UNITY_DIR}/src/unity.c)
    add_library(unity STATIC ${UNITY_DIR}/src/unity.c)
    target_include_directories(unity PUBLIC ${UNITY_DIR}/src)

    add_executable(battery_tests tests/test_battery.c)
    target_link_libraries(battery_tests PRIVATE battery unity)
    target_compile_options(battery_tests PRIVATE -Wall -Wextra -Werror)

    enable_testing()
    add_test(NAME battery_tests COMMAND battery_tests)
else()
    message(WARNING "Unity не знайдено — тести не збираються. Запусти ./get_unity.sh")
endif()
