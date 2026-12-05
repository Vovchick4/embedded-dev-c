#!/usr/bin/env bash
# Урок 5. Лабораторна: наземна станція — роутер — борт (Linux / WSL, потрібен sudo).
# Усе в окремих network namespaces, мережу твого комп'ютера не змінює.
#
#   192.168.1.0/24                     10.20.0.0/24
#  [gcs] eth0 .10 ───── eth-gcs .1 [rtr] eth-uav .1 ───── eth0 .5 [uav]
#
#   sudo ./lab_router.sh up       # namespaces, кабелі, адреси (БЕЗ маршрутів і без ip_forward)
#   sudo ./lab_router.sh routes   # маршрути за замовчуванням на gcs і uav
#   sudo ./lab_router.sh forward  # увімкнути пересилання пакетів на rtr
#   sudo ./lab_router.sh nat      # (додатково) NAT: борт бачить усіх як 10.20.0.1
#   sudo ./lab_router.sh status   # таблиці маршрутів усіх вузлів
#   sudo ./lab_router.sh down     # прибрати все
set -euo pipefail

up()
{
    for n in gcs rtr uav; do
        ip netns add "$n"
        ip -n "$n" link set lo up
    done
    ip link add eth0 netns gcs type veth peer name eth-gcs netns rtr
    ip link add eth0 netns uav type veth peer name eth-uav netns rtr
    ip -n gcs link set eth0 up
    ip -n uav link set eth0 up
    ip -n rtr link set eth-gcs up
    ip -n rtr link set eth-uav up
    ip -n gcs addr add 192.168.1.10/24 dev eth0
    ip -n rtr addr add 192.168.1.1/24 dev eth-gcs
    ip -n rtr addr add 10.20.0.1/24 dev eth-uav
    ip -n uav addr add 10.20.0.5/24 dev eth0
    echo "Готово: gcs 192.168.1.10, rtr 192.168.1.1 + 10.20.0.1, uav 10.20.0.5"
}

routes()
{
    ip -n gcs route add default via 192.168.1.1
    ip -n uav route add default via 10.20.0.1
    echo "Маршрути за замовчуванням додано"
}

forward()
{
    ip netns exec rtr sysctl -w net.ipv4.ip_forward=1
}

nat()
{
    ip netns exec rtr iptables -t nat -A POSTROUTING -o eth-uav -j MASQUERADE
    ip netns exec rtr iptables -t nat -L POSTROUTING -n -v
}

status()
{
    for n in gcs rtr uav; do
        echo "== $n"
        ip -n "$n" route
    done
    echo "== rtr ip_forward"
    ip netns exec rtr sysctl net.ipv4.ip_forward
}

down()
{
    for n in gcs rtr uav; do
        ip netns del "$n" 2>/dev/null || true
    done
    echo "Прибрано"
}

case "${1:-}" in
up) up ;;
routes) routes ;;
forward) forward ;;
nat) nat ;;
status) status ;;
down) down ;;
*)
    echo "Використання: sudo $0 up|routes|forward|nat|status|down" >&2
    exit 2
    ;;
esac
