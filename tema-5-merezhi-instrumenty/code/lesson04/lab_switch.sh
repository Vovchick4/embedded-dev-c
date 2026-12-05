#!/usr/bin/env bash
# Урок 4. Лабораторна «мережа дрона» на network namespaces (Linux / WSL, потрібен sudo).
# Нічого не змінює в мережі твого комп'ютера: усе живе в окремих namespaces.
#
#   sudo ./lab_switch.sh up        # комутатор sw (bridge br0) + вузли gcs, fc, cam у 10.10.0.0/24
#   sudo ./lab_switch.sh vlan      # VLAN на bridge: gcs, fc — VLAN 10; cam — VLAN 20
#   sudo ./lab_switch.sh vlan-alt  # те саме без підтримки VLAN у ядрі: другий bridge br20 для cam
#   sudo ./lab_switch.sh status    # адреси, порти bridge, MAC-таблиця
#   sudo ./lab_switch.sh down      # прибрати все
set -euo pipefail

NODES="gcs fc cam"

up()
{
    ip netns add sw
    ip -n sw link set lo up
    ip -n sw link add br0 type bridge
    ip -n sw link set br0 up
    local i=1
    for n in $NODES; do
        ip netns add "$n"
        # veth — «віртуальний кабель» з двома кінцями: eth0 у вузлі, veth-<вузол> у комутаторі
        ip link add "veth-$n" type veth peer name eth0 netns "$n"
        ip link set "veth-$n" netns sw
        ip -n sw link set "veth-$n" master br0
        ip -n sw link set "veth-$n" up
        ip -n "$n" link set lo up
        ip -n "$n" link set eth0 up
        ip -n "$n" addr add "10.10.0.$i/24" dev eth0
        i=$((i + 1))
    done
    echo "Готово: gcs 10.10.0.1, fc 10.10.0.2, cam 10.10.0.3 — усі в br0"
}

vlan()
{
    ip -n sw link set br0 type bridge vlan_filtering 1 || true
    if ! ip -n sw -d link show br0 | grep -q "vlan_filtering 1"; then
        echo "Ядро не підтримує VLAN-фільтрацію на bridge. Скористайся: sudo $0 vlan-alt" >&2
        exit 1
    fi
    for n in $NODES; do
        ip netns exec sw bridge vlan del dev "veth-$n" vid 1
    done
    ip netns exec sw bridge vlan add dev veth-gcs vid 10 pvid untagged
    ip netns exec sw bridge vlan add dev veth-fc vid 10 pvid untagged
    ip netns exec sw bridge vlan add dev veth-cam vid 20 pvid untagged
    ip netns exec sw bridge vlan show
}

vlan_alt()
{
    ip -n sw link add br20 type bridge
    ip -n sw link set br20 up
    ip -n sw link set veth-cam nomaster
    ip -n sw link set veth-cam master br20
    ip netns exec sw bridge link
}

status()
{
    for n in $NODES; do
        echo "== $n"
        ip -n "$n" -br addr show eth0
    done
    echo "== порти комутатора"
    ip netns exec sw bridge link
    echo "== MAC-таблиця (вивчені адреси)"
    ip netns exec sw bridge fdb show | grep -v permanent || true
}

down()
{
    for n in sw $NODES; do
        ip netns del "$n" 2>/dev/null || true
    done
    echo "Прибрано"
}

case "${1:-}" in
up) up ;;
vlan) vlan ;;
vlan-alt) vlan_alt ;;
status) status ;;
down) down ;;
*)
    echo "Використання: sudo $0 up|vlan|vlan-alt|status|down" >&2
    exit 2
    ;;
esac
