# Урок 9. Модульні тести на ПК: логіка прошивки (src/) + фреймворк Unity + CTest.
#   ./get_unity.sh                       # один раз: завантажити Unity у third_party/Unity
#   cmake -S . -B build
#   cmake --build build
#   ctest --test-dir build --output-on-failure
# Покриття:  cmake -S . -B build-cov -DCOVERAGE=ON  (далі див. урок 9, розділ про gcov)
cmake_minimum_required(VERSION 3.16)
project(Lesson09Tests LANGUAGES C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

option(COVERAGE "Зібрати з gcov (--coverage)" OFF)

# --- Unity: третя сторона, тому без -Werror ---
set(UNITY_DIR ${CMAKE_SOURCE_DIR}/third_party/Unity)
if(NOT EXISTS ${UNITY_DIR}/src/unity.c)
    message(FATAL_ERROR "Unity не знайдено в ${UNITY_DIR}. Запусти ./get_unity.sh "
                        "(або git submodule update --init, якщо Unity підключено як submodule).")
endif()
add_library(unity STATIC ${UNITY_DIR}/src/unity.c)
target_include_directories(unity PUBLIC ${UNITY_DIR}/src)

# --- логіка, що не залежить від заліза: її і тестуємо ---
add_library(logic STATIC
    src/ring_buffer.c
    src/crc8.c
    src/nmea.c
    src/battery_guard.c
)
target_include_directories(logic PUBLIC src)
target_compile_options(logic PRIVATE -Wall -Wextra -Werror)
if(COVERAGE)
    target_compile_options(logic PRIVATE --coverage -O0)
    target_link_options(logic PUBLIC --coverage)
endif()

# --- тести: кожен файл tests/test_*.c — окрема програма і окремий тест CTest ---
enable_testing()

function(add_unity_test name)
    add_executable(${name} tests/${name}.c ${ARGN})
    target_link_libraries(${name} PRIVATE logic unity)
    target_compile_options(${name} PRIVATE -Wall -Wextra -Werror)
    add_test(NAME ${name} COMMAND ${name})
endfunction()

add_unity_test(test_ring_buffer)
add_unity_test(test_crc8)
add_unity_test(test_nmea)
add_unity_test(test_battery_guard tests/fake_hal.c)  # fake_hal.c замість hal_stm32.c — підміна при лінкуванні
