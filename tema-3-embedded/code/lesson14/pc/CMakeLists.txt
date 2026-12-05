cmake_minimum_required(VERSION 3.10)
project(telemetry_rx C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)

# Приймач телеметрії: POSIX (Linux, macOS, WSL). На «чистій» Windows без WSL не збирається.
add_library(protocol STATIC src/protocol.c)
target_include_directories(protocol PUBLIC src)
target_compile_options(protocol PRIVATE -Wall -Wextra)

add_executable(telemetry_rx src/main.c)
target_link_libraries(telemetry_rx PRIVATE protocol)
target_compile_options(telemetry_rx PRIVATE -Wall -Wextra)

# Модульні тести розбору протоколу: ctest (тема 5, урок 9 — докладніше про тести)
enable_testing()
add_executable(test_protocol tests/test_protocol.c)
target_link_libraries(test_protocol PRIVATE protocol)
target_compile_options(test_protocol PRIVATE -Wall -Wextra)
add_test(NAME protocol COMMAND test_protocol)
