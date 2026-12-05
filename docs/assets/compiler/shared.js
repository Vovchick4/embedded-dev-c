/*
 * Copyright 2020 WebAssembly Community Group participants
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * ---------------------------------------------------------------------------
 * Адаптовано для курсу «Embedded Dev C» з https://github.com/binji/wasm-clang (shared.js).
 * Зміни (2026): лише мова C (-x c -std=c11 -Wall -Wextra -O0), лінкування тільки з libc
 * (math.h — у libc.a WASI, -lm не потрібен), stdout і stderr окремо, UTF-8, stdin з байтів,
 * код виходу програми, clock_time_get (time/clock), заглушки ENOSYS для решти WASI-функцій,
 * без canvas/6502/asm, завантаження .gz з Cache Storage і прогресом (EDCC.loadAsset).
 */
(function (root) {
  "use strict";

  const ESUCCESS = 0;
  const ENOSYS = 52;
  const enc = new TextEncoder();

  class ProcExit extends Error {
    constructor(code) { super("exit(" + code + ")"); this.code = code; }
  }
  class OutputLimit extends Error {
    constructor() { super("output limit"); }
  }

  class Memory {
    constructor(memory) { this.memory = memory; this.check(true); }
    check(force) {
      if (force || this.buffer !== this.memory.buffer) {
        this.buffer = this.memory.buffer;
        this.u8 = new Uint8Array(this.buffer);
        this.dv = new DataView(this.buffer);
      }
    }
    read32(o) { return this.dv.getUint32(o, true); }
    write32(o, v) { this.dv.setUint32(o, v >>> 0, true); }
    write64(o, big) { this.dv.setBigUint64(o, big, true); }
    bytes(o, len) { return this.u8.slice(o, o + len); }
    write(o, src) {
      const u = src instanceof Uint8Array ? src : new Uint8Array(src);
      this.u8.set(u, o);
      return u.length;
    }
    /** Рядок з нулем у кінці (UTF-8). Повертає кількість записаних байтів. */
    writeStr(o, str) {
      const b = enc.encode(str);
      this.u8.set(b, o);
      this.u8[o + b.length] = 0;
      return b.length + 1;
    }
  }

  // ---------------- In-memory файлова система (memfs.wasm від binji) ----------------
  class MemFS {
    constructor(module, hostWrite) {
      this.hostWrite = hostWrite;          // (fd, Uint8Array) => void
      this.stdin = new Uint8Array(0);
      this.stdinPos = 0;
      this.hostMem_ = null;
      const self = this;
      const env = {
        abort() { throw new Error("memfs abort"); },
        host_write(fd, iovs, n, nwritten) { return self.host_write(fd, iovs, n, nwritten); },
        host_read(fd, iovs, n, nread) { return self.host_read(fd, iovs, n, nread); },
        memfs_log(buf, len) { self.mem.check(); console.log(new TextDecoder().decode(self.mem.bytes(buf, len))); },
        copy_out(dst, src, size) {
          self.hostMem_.check(); self.mem.check();
          self.hostMem_.u8.set(self.mem.u8.subarray(src, src + size), dst);
        },
        copy_in(dst, src, size) {
          self.mem.check(); self.hostMem_.check();
          self.mem.u8.set(self.hostMem_.u8.subarray(src, src + size), dst);
        }
      };
      this.ready = WebAssembly.instantiate(module, { env }).then((instance) => {
        this.exports = instance.exports;
        this.mem = new Memory(this.exports.memory);
        this.exports.init();
      });
    }
    set hostMem(m) { this.hostMem_ = m; }
    setStdin(str) { this.stdin = enc.encode(str || ""); this.stdinPos = 0; }

    addDirectory(path) {
      this.mem.check();
      const n = this.mem.write(this.exports.GetPathBuf(), enc.encode(path));
      this.exports.AddDirectoryNode(n);
    }
    addFile(path, contents) {
      const data = typeof contents === "string" ? enc.encode(contents) : new Uint8Array(contents);
      this.mem.check();
      const n = this.mem.write(this.exports.GetPathBuf(), enc.encode(path));
      const inode = this.exports.AddFileNode(n, data.length);
      const addr = this.exports.GetFileNodeAddress(inode);
      this.mem.check();
      this.mem.write(addr, data);
    }
    getFileContents(path) {
      this.mem.check();
      const n = this.mem.write(this.exports.GetPathBuf(), enc.encode(path));
      const inode = this.exports.FindNode(n);
      const addr = this.exports.GetFileNodeAddress(inode);
      const size = this.exports.GetFileNodeSize(inode);
      this.mem.check();
      return this.mem.bytes(addr, size);
    }

    host_write(fd, iovs, iovs_len, nwritten_out) {
      const m = this.hostMem_;
      m.check();
      const parts = [];
      let size = 0;
      for (let i = 0; i < iovs_len; ++i) {
        const buf = m.read32(iovs + i * 8);
        const len = m.read32(iovs + i * 8 + 4);
        if (len) { parts.push(m.bytes(buf, len)); size += len; }
      }
      m.write32(nwritten_out, size);
      let all;
      if (parts.length === 1) all = parts[0];
      else { all = new Uint8Array(size); let o = 0; parts.forEach((p) => { all.set(p, o); o += p.length; }); }
      if (size) this.hostWrite(fd, all);
      return ESUCCESS;
    }

    host_read(fd, iovs, iovs_len, nread) {
      const m = this.hostMem_;
      m.check();
      let size = 0;
      for (let i = 0; i < iovs_len; ++i) {
        const buf = m.read32(iovs + i * 8);
        const len = m.read32(iovs + i * 8 + 4);
        const k = Math.min(len, this.stdin.length - this.stdinPos);
        if (k <= 0) break;
        m.u8.set(this.stdin.subarray(this.stdinPos, this.stdinPos + k), buf);
        this.stdinPos += k;
        size += k;
        if (k !== len) break;
      }
      m.write32(nread, size);
      return ESUCCESS;
    }
  }

  // ---------------- WASI-програма (clang, lld або програма слухача) ----------------
  class App {
    constructor(module, memfs, argv, tty) {
      this.module = module;
      this.memfs = memfs;
      this.argv = argv;
      this.environ = { USER: "student", LANG: "C.UTF-8" };
      this.t0 = (typeof performance !== "undefined" ? performance.now() : Date.now());
      const self = this;
      const wasi = {
        proc_exit(code) { throw new ProcExit(code); },
        environ_sizes_get(cnt, size) { return self.sizes(self.envList(), cnt, size); },
        environ_get(ptrs, buf) { return self.fill(self.envList(), ptrs, buf); },
        args_sizes_get(cnt, size) { return self.sizes(self.argv, cnt, size); },
        args_get(ptrs, buf) { return self.fill(self.argv, ptrs, buf); },
        random_get(buf, len) {
          self.mem.check();
          for (let i = 0; i < len; ++i) self.mem.u8[buf + i] = (Math.random() * 256) | 0;
          return ESUCCESS;
        },
        clock_time_get(id, precision, out) {
          self.mem.check();
          let ns;
          if (id === 0) ns = BigInt(Date.now()) * 1000000n;                      // REALTIME
          else {
            const now = (typeof performance !== "undefined" ? performance.now() : Date.now());
            ns = BigInt(Math.round((id === 1 ? now : now - self.t0) * 1e6));      // MONOTONIC / CPU time
          }
          self.mem.write64(out, ns);
          return ESUCCESS;
        },
        clock_res_get(id, out) { self.mem.check(); self.mem.write64(out, 1000n); return ESUCCESS; },
        sched_yield() { return ESUCCESS; }
      };
      // Файлові функції WASI реалізує memfs.
      Object.keys(memfs.exports).forEach((k) => {
        if (typeof memfs.exports[k] === "function" && !(k in wasi)) wasi[k] = memfs.exports[k];
      });
      if (tty && wasi.fd_fdstat_get) {
        // stdin/stdout/stderr — «термінал»: тоді libc буферизує stdout по рядках, як gcc-програма в терміналі,
        // і порядок рядків stdout/stderr збігається з тим, що слухач побачить у себе.
        const orig = wasi.fd_fdstat_get;
        wasi.fd_fdstat_get = function (fd, out) {
          const r = orig(fd, out);
          if (r === 0 && fd <= 2) {
            self.mem.check();
            self.mem.u8[out] = 2;                                   // FILETYPE_CHARACTER_DEVICE
            const rights = self.mem.dv.getBigUint64(out + 8, true);
            self.mem.write64(out + 8, rights & ~((1n << 2n) | (1n << 5n)));   // без FD_SEEK і FD_TELL
          }
          return r;
        };
      }
      const imports = {};
      // Усе, чого бракує, — заглушка «не підтримується» (ENOSYS), щоб модуль усе одно запустився.
      WebAssembly.Module.imports(module).forEach((imp) => {
        if (imp.kind !== "function") return;
        const ns = imports[imp.module] || (imports[imp.module] = {});
        if (imp.module.indexOf("wasi") === 0 && typeof wasi[imp.name] === "function") ns[imp.name] = wasi[imp.name];
        else ns[imp.name] = function () { return ENOSYS; };
      });
      this.ready = WebAssembly.instantiate(module, imports).then((instance) => {
        this.exports = instance.exports;
        this.mem = new Memory(this.exports.memory);
        memfs.hostMem = this.mem;
      });
    }
    envList() { return Object.keys(this.environ).map((k) => k + "=" + this.environ[k]); }
    sizes(list, cnt, size) {
      this.mem.check();
      let s = 0;
      list.forEach((x) => { s += enc.encode(x).length + 1; });
      this.mem.write32(cnt, list.length);
      this.mem.write32(size, s);
      return ESUCCESS;
    }
    fill(list, ptrs, buf) {
      this.mem.check();
      list.forEach((x) => { this.mem.write32(ptrs, buf); ptrs += 4; buf += this.mem.writeStr(buf, x); });
      return ESUCCESS;
    }
    /** Запускає _start; повертає код виходу. Інші винятки (trap) — прокидає далі. */
    async run() {
      await this.ready;
      this.memfs.hostMem = this.mem;
      try {
        this.exports._start();
        return 0;
      } catch (e) {
        if (e instanceof ProcExit) return e.code;
        throw e;
      }
    }
  }

  // ---------------- tar (GNU, лише файли й теки) ----------------
  function untar(buffer, memfs) {
    const u8 = new Uint8Array(buffer);
    const dec = new TextDecoder();
    const str = (o, len) => { let e = o; while (e < o + len && u8[e]) e++; return dec.decode(u8.subarray(o, e)); };
    let off = 0;
    while (off + 512 <= u8.length) {
      const name = str(off, 100);
      if (!name) break;
      const size = parseInt(str(off + 124, 12).trim() || "0", 8);
      const type = String.fromCharCode(u8[off + 156]);
      off += 512;
      if (type === "0" || type === "\0") memfs.addFile(name, u8.subarray(off, off + size));
      else if (type === "5") memfs.addDirectory(name);
      off += Math.ceil(size / 512) * 512;
    }
  }

  // ---------------- Компілятор C ----------------
  const CLANG_ARGS = [
    "clang", "-cc1", "-emit-obj", "-disable-free",
    "-isysroot", "/",
    "-internal-isystem", "/include",
    "-internal-isystem", "/lib/clang/8.0.1/include",
    "-ferror-limit", "19",
    "-fmessage-length", "0",
    "-fdiagnostics-show-option",
    "-O0", "-std=c11", "-Wall", "-Wextra",
    "-Wno-missing-braces",                 // clang 8 хибно лається на `= {0}` (gcc і новіші clang — ні)
    "-main-file-name", "main.c",
    "-o", "main.o", "-x", "c", "main.c"
  ];
  const LLD_ARGS = [
    "wasm-ld", "--no-threads",
    "--stack-first",                       // переповнення стеку -> помилка доступу, а не тихе псування даних
    "-z", "stack-size=1048576",            // 1 МБ стеку
    "--max-memory=268435456",              // не більше 256 МБ: malloc поверне NULL, а не з'їсть пам'ять браузера
    "-Llib/wasm32-wasi", "lib/wasm32-wasi/crt1.o", "main.o",
    "-lc", "lib/clang/8.0.1/lib/wasi/libclang_rt.builtins-wasm32.a",
    "-o", "main.wasm"
  ];

  class Compiler {
    /** mods: {memfs, clang, lld} — WebAssembly.Module; sysroot — ArrayBuffer (tar). */
    constructor(mods, sysroot) {
      this.mods = mods;
      this.log = [];
      const dec = new TextDecoder();
      this.memfs = new MemFS(mods.memfs, (fd, bytes) => { this.log.push(dec.decode(bytes, { stream: true })); });
      this.ready = this.memfs.ready.then(() => untar(sysroot, this.memfs));
    }
    async tool(module, argv) {
      const app = new App(module, this.memfs, argv);
      return app.run();
    }
    /** Повертає {ok, diagnostics (текст clang/lld), wasm (Uint8Array|null), stage}. */
    async compile(code) {
      await this.ready;
      this.log = [];
      this.memfs.addFile("main.c", code);
      let rc;
      try { rc = await this.tool(this.mods.clang, CLANG_ARGS); }
      catch (e) { return { ok: false, stage: "clang", diagnostics: this.log.join("") + "\nВнутрішня помилка clang: " + e.message, wasm: null }; }
      const clangOut = this.log.join("");
      if (rc !== 0) return { ok: false, stage: "clang", diagnostics: clangOut, wasm: null };
      this.log = [];
      try { rc = await this.tool(this.mods.lld, LLD_ARGS); }
      catch (e) { return { ok: false, stage: "lld", diagnostics: clangOut + this.log.join("") + "\nВнутрішня помилка lld: " + e.message, wasm: null }; }
      const lldOut = this.log.join("");
      if (rc !== 0) return { ok: false, stage: "lld", diagnostics: clangOut + lldOut, wasm: null };
      return { ok: true, stage: "done", diagnostics: clangOut + lldOut, wasm: this.memfs.getFileContents("main.wasm") };
    }
  }

  /**
   * Запуск зібраної програми. opts: {memfsModule, stdin, args, onWrite(fd, Uint8Array)}.
   * Повертає {exitCode, trap (рядок або null)}.
   */
  async function runProgram(wasmModule, opts) {
    const memfs = new MemFS(opts.memfsModule, opts.onWrite);
    await memfs.ready;
    memfs.setStdin(opts.stdin || "");
    const app = new App(wasmModule, memfs, ["main"].concat(opts.args || []), true);
    try {
      const code = await app.run();
      return { exitCode: code, trap: null };
    } catch (e) {
      if (e instanceof OutputLimit) return { exitCode: null, trap: "output" };
      return { exitCode: null, trap: String(e && e.message || e) };
    }
  }

  // ---------------- Завантаження .gz: Cache Storage + прогрес + DecompressionStream ----------------
  const CACHE_NAME = "edc-compiler-v1";
  async function cacheOpen() {
    try {
      if (typeof caches === "undefined") return null;
      return await caches.open(CACHE_NAME);
    } catch (e) { return null; }
  }
  /** Видалити старі версії кешу компілятора. */
  async function cacheCleanup() {
    try {
      if (typeof caches === "undefined") return;
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.indexOf("edc-compiler-") === 0 && k !== CACHE_NAME).map((k) => caches.delete(k)));
    } catch (e) { /* ок */ }
  }

  /**
   * Завантажити файл (url), повернути розпакований ArrayBuffer.
   * onProgress(loaded, total, fromCache). expectedSize — запасний розмір, якщо немає Content-Length.
   */
  async function loadAsset(url, onProgress, expectedSize) {
    const cache = await cacheOpen();
    let bytes = null, fromCache = false;
    if (cache) {
      try {
        const hit = await cache.match(url);
        if (hit) { bytes = new Uint8Array(await hit.arrayBuffer()); fromCache = true; }
      } catch (e) { bytes = null; }
    }
    if (!bytes) {
      const resp = await fetch(url);
      if (!resp.ok) throw new Error("HTTP " + resp.status + " для " + url);
      const total = +resp.headers.get("Content-Length") || expectedSize || 0;
      if (resp.body && resp.body.getReader) {
        const reader = resp.body.getReader();
        const chunks = [];
        let loaded = 0;
        for (;;) {
          const r = await reader.read();
          if (r.done) break;
          chunks.push(r.value);
          loaded += r.value.length;
          if (onProgress) onProgress(loaded, Math.max(total, loaded), false);
        }
        bytes = new Uint8Array(loaded);
        let o = 0;
        chunks.forEach((c) => { bytes.set(c, o); o += c.length; });
      } else {
        bytes = new Uint8Array(await resp.arrayBuffer());
      }
      if (cache) {
        try {
          await cache.put(url, new Response(bytes, { headers: { "Content-Type": "application/gzip", "Content-Length": String(bytes.length) } }));
        } catch (e) { /* квота або приватний режим — просто не кешуємо */ }
      }
    }
    if (onProgress) onProgress(bytes.length, bytes.length, fromCache);
    // Якщо сервер сам розпакував (Content-Encoding: gzip), магічних байтів gzip уже немає.
    if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
      const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
      return { buffer: await new Response(ds).arrayBuffer(), fromCache: fromCache };
    }
    return { buffer: bytes.buffer, fromCache: fromCache };
  }

  root.EDCC = { MemFS, App, Compiler, runProgram, untar, loadAsset, cacheCleanup, ProcExit, OutputLimit, CLANG_ARGS, LLD_ARGS };
})(typeof self !== "undefined" ? self : globalThis);
