# Опис проєкту для CMake. Тобі НЕ треба його змінювати.
cmake_minimum_required(VERSION 3.16)
project(pult_bridge C)

set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)
set(CMAKE_C_EXTENSIONS OFF)
add_compile_options(-Wall -Wextra)

# «Уявний» пульт — без MAVLink, збирається завжди.
add_executable(fake_pult fake_pult.c)

# Міст — потрібна MAVLink C library: ./scripts/get_mavlink.sh (кладе в third_party/c_library_v2)
set(MAVLINK_DIR ${CMAKE_SOURCE_DIR}/third_party/c_library_v2 CACHE PATH "Де лежить c_library_v2")
if(EXISTS ${MAVLINK_DIR}/ardupilotmega/mavlink.h)
    add_executable(pult_bridge pult_bridge.c drone_link.c serial_port.c)
    target_include_directories(pult_bridge SYSTEM PRIVATE ${MAVLINK_DIR})
    target_link_libraries(pult_bridge m)
else()
    message(NOTICE "MAVLink C library не знайдено: pult_bridge не збирається. Виконай ./scripts/get_mavlink.sh")
endif()
