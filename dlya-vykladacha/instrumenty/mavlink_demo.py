#!/usr/bin/env python3
# Урок 6. Імітація трафіку SITL без ArduPilot: "борт" і "наземна станція" на TCP 127.0.0.1:5760.
# Потрібно: pip install pymavlink (у venv).
#   Термінал 1:  python3 mavlink_demo.py vehicle      (слухає 5760, як SITL)
#   Термінал 2:  python3 mavlink_demo.py gcs          (підключається, як Mission Planner)
# Борт шле HEARTBEAT, SYS_STATUS (батарея), GLOBAL_POSITION_INT; станція шле свій HEARTBEAT.
import os
import sys
import time

os.environ["MAVLINK20"] = "1"  # MAVLink 2, як у справжнього ArduPilot (до імпорту mavutil!)
from pymavlink import mavutil  # noqa: E402

ADDR = "127.0.0.1:5760"
SECONDS = 3


def vehicle():
    m = mavutil.mavlink_connection("tcpin:" + ADDR, source_system=1, source_component=1)
    print("борт: чекаю наземну станцію на", ADDR)
    m.wait_heartbeat()
    print("борт: станція підключилась, шлю телеметрію", SECONDS, "с")
    alt_mm = 10000
    end = time.time() + SECONDS
    while time.time() < end:
        m.mav.heartbeat_send(mavutil.mavlink.MAV_TYPE_QUADROTOR,
                             mavutil.mavlink.MAV_AUTOPILOT_ARDUPILOTMEGA, 0, 0,
                             mavutil.mavlink.MAV_STATE_ACTIVE)
        m.mav.sys_status_send(0, 0, 0, 500, 12450, 1520, 87, 0, 0, 0, 0, 0, 0)
        m.mav.global_position_int_send(int(time.time() * 1000) % 2**32, 504501000, 305234000,
                                       alt_mm + 150000, alt_mm, 0, 0, 0, 9000)
        alt_mm += 500
        time.sleep(0.5)
    print("борт: готово")


def gcs():
    m = mavutil.mavlink_connection("tcp:" + ADDR, source_system=255, source_component=190)
    end = time.time() + SECONDS + 1
    try:
        while time.time() < end:
            m.mav.heartbeat_send(mavutil.mavlink.MAV_TYPE_GCS, mavutil.mavlink.MAV_AUTOPILOT_INVALID, 0, 0, 0)
            msg = m.recv_match(blocking=True, timeout=1)
            if msg is not None:
                print("станція отримала:", msg.get_type())
    except OSError:
        print("станція: борт закрив з'єднання")
    print("станція: готово")


if __name__ == "__main__":
    if len(sys.argv) != 2 or sys.argv[1] not in ("vehicle", "gcs"):
        print("використання: python3 mavlink_demo.py vehicle|gcs")
        sys.exit(1)
    vehicle() if sys.argv[1] == "vehicle" else gcs()
