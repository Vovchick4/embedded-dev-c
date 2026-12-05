# Урок 13. Міні-проєкт: бібліотека телеметрії дрона.
# Збірка:
#   cmake -S . -B build
#   cmake --build build
#   ./build/drone_app
#   ./build/drone_tests      (або: ctest --test-dir build)
cmake_minimum_required(VERSION 3.16)
project(DroneTelemetry LANGUAGES C)

# Стандарт C11 для всіх цілей, без розширень GNU
set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

# TODO (вправа 5): додай опцію ENABLE_SANITIZERS (див. урок 13)

# Бібліотека: увесь код, крім main(), щоб його використовували і програма, і тести.
# TODO (вправа 6): додай src/geo.c
add_library(drone_lib STATIC
    src/battery.c
    src/telemetry.c
)
target_include_directories(drone_lib PUBLIC include)
target_compile_options(drone_lib PRIVATE -Wall -Wextra)
target_link_libraries(drone_lib PUBLIC m)   # математична бібліотека (sqrt, fabs...)

# Основна програма
add_executable(drone_app src/main.c)
target_link_libraries(drone_app PRIVATE drone_lib)
target_compile_options(drone_app PRIVATE -Wall -Wextra)

# Тести: окремий виконуваний файл
add_executable(drone_tests tests/test_main.c)
target_link_libraries(drone_tests PRIVATE drone_lib)
target_compile_options(drone_tests PRIVATE -Wall -Wextra)

# Реєструємо тести для команди ctest
enable_testing()
add_test(NAME drone_tests COMMAND drone_tests)
