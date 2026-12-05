/* Тема 5, урок 6: «міні-Wireshark». Перші 25 кадрів зі справжнього code/lesson06/sitl_mavlink.pcap
 * (linktype 1 = Ethernet, інтерфейс lo), вбудовані як hex. Розбір: Ethernet II → IPv4 → TCP → MAVLink 2.
 * Звірено з tshark 4.x: Info, відносні Seq/Ack, Win (з урахуванням window scale), фільтри. */
(function () {
  "use strict";
  var h = EDC.h;
  var ID = "t5-packet-dissector";
  // [час від першого кадру, с; байти кадру hex]
  var PK = [
    [0, "00000000000000000000000008004500003ce3264000400659937f0000017f000001aafe16800abaca3100000000a002ffd7fe3000000204ffd70402080a3ef04fe1000000000103030a"],
    [0.000016, "00000000000000000000000008004500003c0000400040063cba7f0000017f0000011680aafe55137c5f0abaca32a012ffcbfe3000000204ffd70402080af0e326df3ef04fe10103030a"],
    [0.000029, "000000000000000000000000080045000034e32740004006599a7f0000017f000001aafe16800abaca3255137c6080100040fe2800000101080a3ef04fe1f0e326df"],
    [0.000381, "000000000000000000000000080045000049e3284000400659847f0000017f000001aafe16800abaca3255137c6080180040fe3d00000101080a3ef04fe1f0e326dffd09000000ffbe0000000000000006080000035c2b"],
    [0.000398, "00000000000000000000000008004500003404a24000400638207f0000017f0000011680aafe55137c600abaca4780100040fe2800000101080af0e326df3ef04fe1"],
    [0.000728, "00000000000000000000000008004500004904a340004006380a7f0000017f0000011680aafe55137c600abaca4780180040fe3d00000101080af0e326df3ef04fe1fd0900000001010000000000000002030004034ad7"],
    [0.000752, "000000000000000000000000080045000034e3294000400659987f0000017f000001aafe16800abaca4755137c7580100040fe2800000101080a3ef04fe1f0e326df"],
    [0.000847, "00000000000000000000000008004500005f04a44000400637f37f0000017f0000011680aafe55137c750abaca4780180040fe5300000101080af0e326e03ef04fe1fd1f0000010101010000000000000000000000000000f401a230f0050000000000000000000000005791d3"],
    [0.00085, "000000000000000000000000080045000034e32a4000400659977f0000017f000001aafe16800abaca4755137ca080100040fe2800000101080a3ef04fe2f0e326e0"],
    [0.000882, "00000000000000000000000008004500005c04a54000400637f57f0000017f0000011680aafe55137ca00abaca4780180040fe5000000101080af0e326e03ef04fe2fd1c0000020101210000a618bc370813121e5080311200710200102700000000000000002823192f"],
    [0.000884, "000000000000000000000000080045000034e32b4000400659967f0000017f000001aafe16800abaca4755137cc880100040fe2800000101080a3ef04fe2f0e326e0"],
    [0.001006, "000000000000000000000000080045000049e32c4000400659807f0000017f000001aafe16800abaca4755137cc880180040fe3d00000101080a3ef04fe2f0e326e0fd09000001ffbe0000000000000006080000034ca5"],
    [0.001082, "000000000000000000000000080045000049e32d40004006597f7f0000017f000001aafe16800abaca5c55137cc880180040fe3d00000101080a3ef04fe2f0e326e0fd09000002ffbe0000000000000006080000036d3f"],
    [0.001172, "000000000000000000000000080045000049e32e40004006597e7f0000017f000001aafe16800abaca7155137cc880180040fe3d00000101080a3ef04fe2f0e326e0fd09000003ffbe0000000000000006080000037db1"],
    [0.008906, "000000000000000000000000080045000049e32f40004006597d7f0000017f000001aafe16800abaca7155137cc880180040fe3d00000101080a3ef04feaf0e326e0fd09000003ffbe0000000000000006080000037db1"],
    [0.008913, "00000000000000000000000008004500004004a64000400638107f0000017f0000011680aafe55137cc80abaca86b0100040fe3400000101080af0e326e83ef04fe20101050a0abaca710abaca86"],
    [0.50126, "00000000000000000000000008004500004904a74000400638067f0000017f0000011680aafe55137cc80abaca8680180040fe3d00000101080af0e328d43ef04fe2fd0900000301010000000000000002030004036b4d"],
    [0.501331, "00000000000000000000000008004500005f04a84000400637ef7f0000017f0000011680aafe55137cdd0abaca8680180040fe5300000101080af0e328d43ef04fe2fd1f0000040101010000000000000000000000000000f401a230f005000000000000000000000000575bc2"],
    [0.501358, "00000000000000000000000008004500005c04a94000400637f17f0000017f0000011680aafe55137d080abaca8680180040fe5000000101080af0e328d43ef04fe2fd1c00000501012100009a1abc370813121e50803112f47202000429000000000000000028234447"],
    [0.501742, "000000000000000000000000080045000049e33040004006597c7f0000017f000001aafe16800abaca8655137d3080180040fe3d00000101080a3ef051d6f0e328d4fd09000004ffbe0000000000000006080000033e03"],
    [0.501762, "00000000000000000000000008004500003404aa4000400638187f0000017f0000011680aafe55137d300abaca9b80100040fe2800000101080af0e328d43ef051d6"],
    [0.501853, "000000000000000000000000080045000049e33140004006597b7f0000017f000001aafe16800abaca9b55137d3080180040fe3d00000101080a3ef051d7f0e328d4fd09000005ffbe0000000000000006080000032e8d"],
    [0.501855, "00000000000000000000000008004500003404ab4000400638177f0000017f0000011680aafe55137d300abacab080100040fe2800000101080af0e328d53ef051d7"],
    [0.5019, "000000000000000000000000080045000049e33240004006597a7f0000017f000001aafe16800abacab055137d3080180040fe3d00000101080a3ef051d7f0e328d5fd09000006ffbe0000000000000006080000030f17"],
    [0.501901, "00000000000000000000000008004500003404ac4000400638167f0000017f0000011680aafe55137d300abacac580100040fe2800000101080af0e328d53ef051d7"]

  ];
  var MSG = { 0: ["HEARTBEAT", 50], 1: ["SYS_STATUS", 124], 33: ["GLOBAL_POSITION_INT", 104] };
  var MAV_TYPE = { 2: "QUADROTOR", 6: "GCS (наземна станція)" };
  var AUTOPILOT = { 3: "ARDUPILOTMEGA", 8: "INVALID (не автопілот)" };
  var STATUS = { 0: "UNINIT", 3: "STANDBY", 4: "ACTIVE" };
  var CSS =
    ".wid-t5-packet-dissector .pd-list{max-height:260px;overflow:auto;border:1px solid var(--line);border-radius:8px}" +
    ".wid-t5-packet-dissector table{border-collapse:collapse;font:12.5px/1.4 var(--mono);width:100%}" +
    ".wid-t5-packet-dissector th{position:sticky;top:0;background:var(--surface-2);text-align:left;padding:4px 6px;font-weight:600}" +
    ".wid-t5-packet-dissector td{padding:3px 6px;white-space:nowrap;border-top:1px solid var(--line)}" +
    ".wid-t5-packet-dissector tr.pk{cursor:pointer}" +
    ".wid-t5-packet-dissector tr.pk:hover td{background:var(--surface-2)}" +
    ".wid-t5-packet-dissector tr.pk.mav td{background:var(--accent-soft)}" +
    ".wid-t5-packet-dissector tr.pk.rx td{color:var(--bad)}" +
    ".wid-t5-packet-dissector tr.pk.sel td{background:var(--accent);color:var(--surface)}" +
    ".wid-t5-packet-dissector .pd-flt{flex:1 1 220px}" +
    ".wid-t5-packet-dissector .pd-flt.okf{border-color:var(--good)}" +
    ".wid-t5-packet-dissector .pd-flt.badf{border-color:var(--bad);background:var(--bad-soft)}" +
    ".wid-t5-packet-dissector .pd-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin-top:12px}" +
    ".wid-t5-packet-dissector .pd-tree{font:12.5px/1.5 var(--mono);border:1px solid var(--line);border-radius:8px;padding:6px;overflow-x:auto;max-height:360px;overflow-y:auto}" +
    ".wid-t5-packet-dissector .pd-tree button{all:unset;display:block;cursor:pointer;padding:1px 4px;border-radius:4px;white-space:pre}" +
    ".wid-t5-packet-dissector .pd-tree button:focus-visible{outline:2px solid var(--accent)}" +
    ".wid-t5-packet-dissector .pd-tree .lay{font-weight:700}" +
    ".wid-t5-packet-dissector .pd-tree .fld{padding-left:20px}" +
    ".wid-t5-packet-dissector .pd-tree .on{background:var(--warn-soft);color:var(--text)}" +
    ".wid-t5-packet-dissector .pd-hex{font:12.5px/1.6 var(--mono);background:var(--code-bg);border-radius:8px;padding:8px 10px;overflow-x:auto;white-space:pre}" +
    ".wid-t5-packet-dissector .pd-hex .b{padding:0 1px}" +
    ".wid-t5-packet-dissector .pd-hex .b.on{background:var(--warn-soft);color:var(--warn);font-weight:700;outline:1px solid var(--warn)}" +
    ".wid-t5-packet-dissector .pd-hex .off{color:var(--muted)}" +
    ".wid-t5-packet-dissector .pd-hex .b.l2{color:var(--muted)}" +
    ".wid-t5-packet-dissector .pd-hex .b.l7{color:var(--accent-text);font-weight:600}";

  function bytesOf(hx) { var b = []; for (var i = 0; i < hx.length; i += 2) b.push(parseInt(hx.substr(i, 2), 16)); return b; }
  function be16(b, o) { return (b[o] << 8) | b[o + 1]; }
  function be32(b, o) { return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; }
  function le(b, o, n, signed) {
    var v = 0;
    for (var i = n - 1; i >= 0; i--) v = v * 256 + (b[o + i] || 0);
    if (signed && v >= Math.pow(2, 8 * n - 1)) v -= Math.pow(2, 8 * n);
    return v;
  }
  function hx(v, n) { return "0x" + ("00000000" + v.toString(16)).slice(-n); }
  function ip4(b, o) { return b[o] + "." + b[o + 1] + "." + b[o + 2] + "." + b[o + 3]; }
  function mac(b, o) { var s = []; for (var i = 0; i < 6; i++) s.push(("0" + b[o + i].toString(16)).slice(-2)); return s.join(":"); }
  // CRC-16/MCRF4XX (X.25), як у MAVLink: по байтах 1..(9+len) і ще CRC_EXTRA повідомлення
  function x25(arr) {
    var c = 0xFFFF;
    arr.forEach(function (x) {
      var t = (x ^ (c & 0xFF)) & 0xFF; t = (t ^ (t << 4)) & 0xFF;
      c = ((c >> 8) ^ (t << 8) ^ (t << 3) ^ (t >> 4)) & 0xFFFF;
    });
    return c;
  }

  // ---- Розбір усіх кадрів (дві проходи: стан TCP-з'єднання для відносних номерів) ----
  function dissectAll() {
    var isn = {}, ws = {}, maxEnd = {}, out = [];
    PK.forEach(function (p, i) {
      var b = bytesOf(p[1]), F = { tree: [], v: {}, b: b, no: i + 1, t: p[0] };
      var et = be16(b, 12);
      F.tree.push({ t: "Frame " + F.no + ": " + b.length + " bytes on wire, " + b.length + " captured (linktype 1 = Ethernet, lo)", r: [0, b.length], f: [
        { t: "Час від першого кадру: " + p[0].toFixed(6) + " с", r: [0, 0] }] });
      F.tree.push({ t: "Ethernet II, Src: " + mac(b, 6) + ", Dst: " + mac(b, 0), r: [0, 14], cls: "l2", f: [
        { t: "Destination (MAC куди): " + mac(b, 0) + "  — на lo MAC нульові", r: [0, 6] },
        { t: "Source (MAC звідки): " + mac(b, 6), r: [6, 6] },
        { t: "Type (EtherType): IPv4 (" + hx(et, 4) + ")", r: [12, 2] }] });
      var o = 14, ihl = (b[o] & 15) * 4, tot = be16(b, o + 2), ttl = b[o + 8], proto = b[o + 9];
      var src = ip4(b, o + 12), dst = ip4(b, o + 16);
      F.tree.push({ t: "Internet Protocol Version 4, Src: " + src + ", Dst: " + dst, r: [o, ihl], f: [
        { t: "Version: " + (b[o] >> 4) + ", Header Length: " + ihl + " bytes (" + (b[o] & 15) + ")", r: [o, 1] },
        { t: "Total Length: " + tot, r: [o + 2, 2] },
        { t: "Identification: " + hx(be16(b, o + 4), 4) + " (" + be16(b, o + 4) + ")", r: [o + 4, 2] },
        { t: "Flags: " + ((b[o + 6] & 0x40) ? "Don't fragment" : "—") + ", Fragment Offset: " + (be16(b, o + 6) & 0x1FFF), r: [o + 6, 2] },
        { t: "Time to Live: " + ttl, r: [o + 8, 1] },
        { t: "Protocol: TCP (" + proto + ")", r: [o + 9, 1] },
        { t: "Header Checksum: " + hx(be16(b, o + 10), 4), r: [o + 10, 2] },
        { t: "Source Address: " + src, r: [o + 12, 4] },
        { t: "Destination Address: " + dst, r: [o + 16, 4] }] });
      var t = o + ihl, sp = be16(b, t), dp = be16(b, t + 2), seq = be32(b, t + 4), ack = be32(b, t + 8);
      var thl = (b[t + 12] >> 4) * 4, fl = b[t + 13], win = be16(b, t + 14), pl = b.slice(t + thl), dlen = tot - ihl - thl;
      var SYN = fl & 2, ACK = fl & 16, PSH = fl & 8, FIN = fl & 1, RST = fl & 4;
      var key = sp + ">" + dp, rkey = dp + ">" + sp;
      if (SYN) isn[key] = seq;
      var rseq = (seq - (isn[key] || 0)) >>> 0, rack = ACK ? (ack - (isn[rkey] || 0)) >>> 0 : 0;
      // опції
      var opts = [], info = [], oo = t + 20, mss = null, tsv = null, tse = null, wsc = null, sack = null;
      while (oo < t + thl) {
        var k = b[oo];
        if (k === 1) { opts.push({ t: "Option: No-Operation (NOP)", r: [oo, 1] }); oo++; continue; }
        if (k === 0) break;
        var L = b[oo + 1];
        if (k === 2) { mss = be16(b, oo + 2); opts.push({ t: "Option: Maximum segment size: " + mss + " bytes", r: [oo, L] }); }
        else if (k === 4) opts.push({ t: "Option: SACK permitted", r: [oo, L] });
        else if (k === 8) { tsv = be32(b, oo + 2); tse = be32(b, oo + 6); opts.push({ t: "Option: Timestamps: TSval " + tsv + ", TSecr " + tse, r: [oo, L] }); }
        else if (k === 3) { wsc = b[oo + 2]; opts.push({ t: "Option: Window scale: " + wsc + " (multiply by " + (1 << wsc) + ")", r: [oo, L] }); }
        else if (k === 5) { sack = [(be32(b, oo + 2) - (isn[rkey] || 0)) >>> 0, (be32(b, oo + 6) - (isn[rkey] || 0)) >>> 0]; opts.push({ t: "Option: SACK " + sack[0] + "-" + sack[1] + " (relative)", r: [oo, L] }); }
        else opts.push({ t: "Option kind " + k, r: [oo, L] });
        oo += L;
      }
      if (SYN && wsc !== null) ws[key] = wsc;
      var cwin = SYN ? win : (ws[key] !== undefined && ws[rkey] !== undefined ? win * (1 << ws[key]) : win);
      var retrans = false;
      if (dlen > 0) {
        if (maxEnd[key] !== undefined && rseq + dlen <= maxEnd[key]) retrans = true;
        maxEnd[key] = Math.max(maxEnd[key] || 0, rseq + dlen);
      }
      var fnames = [];
      if (FIN) fnames.push("FIN"); if (SYN) fnames.push("SYN"); if (RST) fnames.push("RST"); if (PSH) fnames.push("PSH"); if (ACK) fnames.push("ACK");
      info.push(sp + " → " + dp + " [" + fnames.join(", ") + "] Seq=" + rseq + (ACK ? " Ack=" + rack : "") + " Win=" + cwin + " Len=" + dlen);
      if (mss !== null) info.push("MSS=" + mss);
      if (SYN && opts.some(function (x) { return /SACK permitted/.test(x.t); })) info.push("SACK_PERM");
      if (tsv !== null) info.push("TSval=" + tsv + " TSecr=" + tse);
      if (wsc !== null) info.push("WS=" + (1 << wsc));
      if (sack) info.push("SLE=" + sack[0] + " SRE=" + sack[1]);
      F.tcpInfo = (retrans ? "[TCP Retransmission] " : "") + info.join(" ");
      F.tree.push({ t: "Transmission Control Protocol, Src Port: " + sp + ", Dst Port: " + dp + ", Seq: " + rseq + (ACK ? ", Ack: " + rack : "") + ", Len: " + dlen, r: [t, thl], f: [
        { t: "Source Port: " + sp, r: [t, 2] },
        { t: "Destination Port: " + dp, r: [t + 2, 2] },
        { t: "Sequence Number: " + rseq + " (relative), raw: " + seq, r: [t + 4, 4] },
        { t: "Acknowledgment Number: " + rack + (ACK ? " (relative), raw: " + ack : " (ACK не встановлено)"), r: [t + 8, 4] },
        { t: "Header Length: " + thl + " bytes (" + (thl / 4) + ")" + (thl > 20 ? " = 20 + " + (thl - 20) + " опцій" : ""), r: [t + 12, 1] },
        { t: "Flags: " + hx(fl, 3) + " (" + fnames.join(", ") + ")", r: [t + 13, 1] },
        { t: "Window: " + win + (cwin !== win ? " (× " + (cwin / win) + " = " + cwin + ")" : ""), r: [t + 14, 2] },
        { t: "Checksum: " + hx(be16(b, t + 16), 4), r: [t + 16, 2] },
        { t: "Urgent Pointer: " + be16(b, t + 18), r: [t + 18, 2] }].concat(opts).concat(retrans ? [{ t: "[Аналіз: це ретрансміт — ці байти вже надсилали]", r: [t, 0] }] : []) });
      F.v = { "frame.number": F.no, "frame.len": b.length, "eth.type": et, "ip.src": src, "ip.dst": dst, "ip.addr": [src, dst], "ip.ttl": ttl, "ip.proto": proto,
        "tcp.srcport": sp, "tcp.dstport": dp, "tcp.port": [sp, dp], "tcp.len": dlen, "tcp.seq": rseq, "tcp.ack": rack,
        "tcp.flags.syn": SYN ? 1 : 0, "tcp.flags.ack": ACK ? 1 : 0, "tcp.flags.push": PSH ? 1 : 0, "tcp.flags.fin": FIN ? 1 : 0, "tcp.flags.reset": RST ? 1 : 0,
        "tcp.analysis.retransmission": retrans ? 1 : null, eth: 1, ip: 1, tcp: 1 };
      F.src = src + ":" + sp; F.dst = dst + ":" + dp; F.retrans = retrans; F.proto = "TCP"; F.info = F.tcpInfo;
      var m = t + thl;
      if (dlen > 0 && b[m] === 0xFD) {
        var len = b[m + 1], mid = le(b, m + 7, 3), name = MSG[mid] ? MSG[mid][0] : "msgid " + mid, P = m + 10;
        var crc = le(b, P + len, 2), calc = MSG[mid] ? x25(b.slice(m + 1, P + len).concat([MSG[mid][1]])) : null;
        var f = [
          { t: "Magic: 0xfd (MAVLink 2)", r: [m, 1] },
          { t: "Payload length: " + len + " → повне повідомлення 10 + " + len + " + 2 = " + (12 + len) + " Б", r: [m + 1, 1] },
          { t: "Incompat flags: " + hx(b[m + 2], 2) + (b[m + 2] & 1 ? " (підписане)" : " (без підпису)"), r: [m + 2, 1] },
          { t: "Compat flags: " + hx(b[m + 3], 2), r: [m + 3, 1] },
          { t: "Sequence: " + b[m + 4] + "  (0..255 по колу)", r: [m + 4, 1] },
          { t: "System ID: " + b[m + 5] + (b[m + 5] === 255 ? " (наземна станція)" : " (борт)"), r: [m + 5, 1] },
          { t: "Component ID: " + b[m + 6] + (b[m + 6] === 1 ? " (автопілот)" : b[m + 6] === 190 ? " (MISSIONPLANNER)" : ""), r: [m + 6, 1] },
          { t: "Message ID: " + mid + " (" + name + "), 3 байти little-endian", r: [m + 7, 3] }];
        if (mid === 0) {
          f.push({ t: "  custom_mode: " + le(b, P, 4), r: [P, 4] },
            { t: "  type: " + b[P + 4] + " " + (MAV_TYPE[b[P + 4]] || ""), r: [P + 4, 1] },
            { t: "  autopilot: " + b[P + 5] + " " + (AUTOPILOT[b[P + 5]] || ""), r: [P + 5, 1] },
            { t: "  base_mode: " + hx(b[P + 6], 2) + (b[P + 6] & 0x80 ? " (ARMED)" : " (disarmed)"), r: [P + 6, 1] },
            { t: "  system_status: " + b[P + 7] + " " + (STATUS[b[P + 7]] || ""), r: [P + 7, 1] },
            { t: "  mavlink_version: " + b[P + 8], r: [P + 8, 1] });
        } else if (mid === 1) {
          f.push({ t: "  load: " + le(b, P + 12, 2) + " (" + (le(b, P + 12, 2) / 10) + " %)", r: [P + 12, 2] },
            { t: "  voltage_battery: " + le(b, P + 14, 2) + " мВ = " + (le(b, P + 14, 2) / 1000).toFixed(2) + " В (little-endian)", r: [P + 14, 2] },
            { t: "  current_battery: " + le(b, P + 16, 2, true) + " × 10 мА = " + (le(b, P + 16, 2, true) / 100).toFixed(2) + " А", r: [P + 16, 2] },
            { t: "  battery_remaining: " + le(b, P + 30, 1, true) + " %", r: [P + 30, 1] });
        } else if (mid === 33) {
          f.push({ t: "  time_boot_ms: " + le(b, P, 4), r: [P, 4] },
            { t: "  lat: " + le(b, P + 4, 4, true) + " → " + (le(b, P + 4, 4, true) / 1e7).toFixed(7) + "°", r: [P + 4, 4] },
            { t: "  lon: " + le(b, P + 8, 4, true) + " → " + (le(b, P + 8, 4, true) / 1e7).toFixed(7) + "°", r: [P + 8, 4] },
            { t: "  alt: " + le(b, P + 12, 4, true) + " мм (над рівнем моря)", r: [P + 12, 4] },
            { t: "  relative_alt: " + le(b, P + 16, 4, true) + " мм (над домом)", r: [P + 16, 4] },
            { t: "  hdg: " + le(b, P + 26, 2) + " → " + (le(b, P + 26, 2) / 100).toFixed(2) + "°", r: [P + 26, 2] });
        }
        f.push({ t: "Payload: " + len + " байтів", r: [P, len] });
        f.push({ t: "CRC: " + hx(crc, 4) + (calc === null ? "" : calc === crc ? " [правильна, CRC_EXTRA=" + MSG[mid][1] + "]" : " [ПОМИЛКА, має бути " + hx(calc, 4) + "]"), r: [P + len, 2] });
        F.tree.push({ t: "MAVLink 2: " + name + " (sysid " + b[m + 5] + ", seq " + b[m + 4] + ")", r: [m, 12 + len], cls: "l7", f: f });
        F.proto = "MAVLink"; F.info = name + " sysid=" + b[m + 5] + " compid=" + b[m + 6] + " seq=" + b[m + 4] + (retrans ? " [TCP Retransmission]" : "");
        F.v.mavlink = 1; F.v["mavlink.msgid"] = mid; F.v["mavlink.sysid"] = b[m + 5]; F.v["mavlink.compid"] = b[m + 6]; F.v["mavlink.seq"] = b[m + 4]; F.v["mavlink.len"] = len;
        F.l7 = [m, 12 + len];
      }
      out.push(F);
    });
    return out;
  }

  // ---- Display-фільтр (підмножина синтаксису Wireshark) ----
  function lex(s) {
    var re = /\s*(\|\||&&|==|!=|>=|<=|>|<|!|\(|\)|\band\b|\bor\b|\bnot\b|\beq\b|[A-Za-z_][\w.]*|\d+\.\d+\.\d+\.\d+|0x[0-9a-fA-F]+|\d+)/y, out = [], m;
    re.lastIndex = 0;
    while (re.lastIndex < s.length) {
      var at = re.lastIndex;
      m = re.exec(s);
      if (!m) { if (/^\s*$/.test(s.slice(at))) break; throw new Error("незрозумілий символ: «" + s.slice(at).trim().slice(0, 8) + "»"); }
      var tk = m[1];
      out.push({ and: "&&", or: "||", not: "!", eq: "==" }[tk] || tk);
    }
    return out;
  }
  function compile(src, fields) {
    var tk = lex(src), i = 0;
    function peek() { return tk[i]; }
    function expr() { var a = term(); while (peek() === "||") { i++; var l = a, r = term(); a = (function (l, r) { return function (F) { return l(F) || r(F); }; })(l, r); } return a; }
    function term() { var a = fac(); while (peek() === "&&") { i++; var l = a, r = fac(); a = (function (l, r) { return function (F) { return l(F) && r(F); }; })(l, r); } return a; }
    function fac() {
      var t = tk[i++];
      if (t === undefined) throw new Error("вираз обірвався");
      if (t === "!") { var x = fac(); return function (F) { return !x(F); }; }
      if (t === "(") { var e = expr(); if (tk[i++] !== ")") throw new Error("не вистачає «)»"); return e; }
      if (!/^[A-Za-z_]/.test(t) || fields.indexOf(t) < 0) throw new Error("поле «" + t + "» не підтримується в цьому міні-Wireshark");
      var op = peek();
      if (["==", "!=", ">", "<", ">=", "<="].indexOf(op) < 0) return function (F) { var v = F.v[t]; return v !== undefined && v !== null; };
      i++;
      var val = tk[i++];
      if (val === undefined || /^[A-Za-z(]/.test(val)) throw new Error("після «" + op + "» потрібне число або IP-адреса");
      var num = /^\d+\.\d+\.\d+\.\d+$/.test(val) ? val : Number(val);
      return function (F) {
        var v = F.v[t];
        if (v === undefined || v === null) return false;
        var arr = Array.isArray(v) ? v : [v];
        if (op === "!=") return arr.every(function (x) { return x !== num; });
        return arr.some(function (x) {
          if (op === "==") return x === num;
          if (typeof num !== "number") return false;
          return op === ">" ? x > num : op === "<" ? x < num : op === ">=" ? x >= num : x <= num;
        });
      };
    }
    var f = expr();
    if (i < tk.length) throw new Error("зайве: «" + tk[i] + "»");
    return f;
  }

  EDC.register(ID, "міні-Wireshark: справжній запис SITL", function (body) {
    var frames = dissectAll();
    var FIELDS = Object.keys(frames[3].v);
    var st = EDC.store(ID, { flt: "", sel: 4, info: "mav" });
    var S = st.get();
    var wrap = h("div", { class: "wid-" + ID });
    wrap.appendChild(h("style", { text: CSS }));
    body.appendChild(wrap);
    wrap.appendChild(h("p", { class: "w-hint" },
      "Це перші 25 кадрів файлу sitl_mavlink.pcap (з 62). Клікни кадр — побачиш дерево полів; клікни поле — його байти підсвітяться в hex-дампі. Спробуй display-фільтр."));

    var flt = h("input", { type: "text", id: ID + "-flt", class: "pd-flt", value: S.flt, placeholder: "напр. tcp.len > 0", spellcheck: "false", autocomplete: "off" });
    var cnt = h("span", { class: "w-hint", role: "status" });
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-flt" }, "Фільтр:"), flt,
      h("button", { type: "button", class: "btn primary", onclick: function () { apply(); } }, "Застосувати"),
      h("button", { type: "button", class: "btn", onclick: function () { flt.value = ""; apply(); } }, "Скинути")));
    var exr = h("div", { class: "w-row" }, h("span", { class: "w-hint" }, "Приклади:"));
    ["tcp.port == 5760", "tcp.len > 0", "mavlink.msgid == 0", "mavlink.sysid == 255", "tcp.flags.syn == 1", "tcp.analysis.retransmission", "tcp.srcport == 5760 && tcp.len > 0", "mavlink.msgid == 33 || mavlink.msgid == 1"].forEach(function (e) {
      exr.appendChild(h("button", { type: "button", class: "btn", onclick: function () { flt.value = e; apply(); } }, e));
    });
    wrap.appendChild(exr);
    var ferr = h("div", { class: "w-bad", role: "alert" });
    wrap.appendChild(ferr);
    var modeSel = h("select", { id: ID + "-mode" }, h("option", { value: "mav" }, "MAVLink (з дисектором)"), h("option", { value: "tcp" }, "TCP (як Wireshark без дисектора)"));
    modeSel.value = S.info;
    wrap.appendChild(h("div", { class: "w-row" }, h("label", { for: ID + "-mode" }, "Стовпчик Info:"), modeSel, cnt));

    var tb = h("tbody", {});
    wrap.appendChild(h("div", { class: "pd-list" }, h("table", {},
      h("thead", {}, h("tr", {}, ["No.", "Time", "Source", "Destination", "Protocol", "Length", "Info"].map(function (x) { return h("th", {}, x); }))), tb)));
    var tree = h("div", { class: "pd-tree", "aria-label": "Дерево полів" });
    var hex = h("div", { class: "pd-hex", "aria-label": "Hex-дамп" });
    wrap.appendChild(h("div", { class: "pd-grid" }, tree, h("div", {}, hex,
      h("p", { class: "w-hint" }, "Сірим — Ethernet, зеленим — MAVLink. Порядок байтів: заголовки IP/TCP — big-endian, поля MAVLink — little-endian."))));
    wrap.appendChild(h("details", {}, h("summary", {}, "Що вміє фільтр (чесно)"),
      h("p", { class: "w-hint" }, "Підмножина синтаксису Wireshark: поле, порівняння == != > < >= <=, з'єднання && || ! (and/or/not) і дужки; поле без порівняння — «існує». " +
        "Поля: " + FIELDS.join(", ") + ". tcp.analysis.retransmission тут спрощено: сегмент з даними, чиї байти вже надсилали. " +
        "Немає: рядків, contains, matches, діапазонів, полів інших протоколів. Справжній Wireshark знає тисячі полів.")));

    var visible = [], sel = S.sel, selRange = null;
    function apply() {
      var src = flt.value.trim(), f = null;
      try { f = src ? compile(src, FIELDS) : null; ferr.textContent = ""; flt.className = "pd-flt" + (src ? " okf" : ""); }
      catch (e) { ferr.textContent = "Фільтр: " + e.message; flt.className = "pd-flt badf"; return; }
      visible = frames.filter(function (F) { return !f || f(F); });
      S.flt = src; st.set(S);
      renderList();
    }
    function renderList() {
      tb.innerHTML = "";
      cnt.textContent = "Показано: " + visible.length + " з " + frames.length;
      visible.forEach(function (F) {
        var mav = modeSel.value === "mav";
        var tr = h("tr", { class: "pk" + (F.proto === "MAVLink" && mav ? " mav" : "") + (F.retrans ? " rx" : "") + (F.no === sel ? " sel" : ""), tabindex: "0", "data-no": F.no,
          onclick: function () { pick(F.no); }, onkeydown: function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(F.no); } } },
          h("td", {}, String(F.no)), h("td", {}, F.t.toFixed(6)), h("td", {}, F.src), h("td", {}, F.dst),
          h("td", {}, mav ? F.proto : "TCP"), h("td", {}, String(F.b.length)), h("td", { class: "info" }, mav ? F.info : F.tcpInfo));
        tb.appendChild(tr);
      });
    }
    function pick(no) {
      sel = no; S.sel = no; st.set(S);
      Array.prototype.forEach.call(tb.children, function (tr) { tr.classList.toggle("sel", +tr.dataset.no === no); });
      var F = frames[no - 1];
      selRange = F.l7 || null;
      renderTree(F); renderHex(F);
    }
    function mark(r, btn) {
      selRange = r;
      Array.prototype.forEach.call(tree.querySelectorAll("button"), function (x) { x.classList.toggle("on", x === btn); });
      paintHex();
    }
    function renderTree(F) {
      tree.innerHTML = "";
      F.tree.forEach(function (L, li) {
        var open = li >= 2 && (F.l7 ? L.cls === "l7" : li === 3);
        var kids = h("div", { hidden: open ? null : true });
        var lb = h("button", { type: "button", class: "lay", "aria-expanded": open ? "true" : "false",
          onclick: function () { var o = kids.hidden; kids.hidden = !o; lb.setAttribute("aria-expanded", o ? "true" : "false"); lb.firstChild.textContent = (o ? "▾ " : "▸ "); mark(L.r, lb); } },
          h("span", {}, open ? "▾ " : "▸ "), L.t);
        tree.appendChild(lb);
        L.f.forEach(function (fd) {
          var fb = h("button", { type: "button", class: "fld", "data-r": fd.r.join(","), onclick: function () { mark(fd.r, fb); } }, fd.t);
          kids.appendChild(fb);
        });
        tree.appendChild(kids);
      });
    }
    var hexSpans = [];
    function renderHex(F) {
      hex.innerHTML = ""; hexSpans = [];
      var b = F.b, ipEnd = 14;
      for (var row = 0; row < b.length; row += 16) {
        hex.appendChild(h("span", { class: "off" }, ("000" + row.toString(16)).slice(-4) + "  "));
        var asc = "";
        for (var i = row; i < row + 16; i++) {
          if (i < b.length) {
            var cls = "b" + (i < ipEnd ? " l2" : F.l7 && i >= F.l7[0] ? " l7" : "");
            var sp = h("span", { class: cls }, ("0" + b[i].toString(16)).slice(-2));
            hexSpans.push(sp); hex.appendChild(sp);
            asc += b[i] >= 32 && b[i] < 127 ? String.fromCharCode(b[i]) : ".";
          } else hex.appendChild(document.createTextNode("  "));
          hex.appendChild(document.createTextNode(i % 16 === 7 ? "  " : " "));
        }
        hex.appendChild(document.createTextNode(" " + asc + "\n"));
      }
      paintHex();
    }
    function paintHex() {
      hexSpans.forEach(function (sp, i) { sp.classList.toggle("on", !!selRange && i >= selRange[0] && i < selRange[0] + selRange[1]); });
    }
    flt.addEventListener("keydown", function (e) { if (e.key === "Enter") apply(); });
    modeSel.addEventListener("change", function () { S.info = modeSel.value; st.set(S); renderList(); });
    apply();
    if (ferr.textContent) { flt.value = ""; apply(); }
    pick(frames[sel - 1] ? sel : 4);
  });
})();
