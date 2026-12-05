/* Embedded Dev C — Web Worker компілятора C (clang 8 -> WebAssembly) і запуску програм.
 * Один файл, дві ролі (задаються повідомленням init):
 *   role "compiler": завантажує memfs, clang, lld, sysroot; на {type:"compile", id, code} відповідає
 *                    {type:"compiled", id, ok, diagnostics, wasm}.
 *   role "runner":   завантажує лише memfs; на {type:"run", id, wasm, stdin, args} виконує програму,
 *                    шле {type:"out", fd, text} і наприкінці {type:"done", id, exitCode, trap, timeMs}.
 * Зупинка програми — worker.terminate() з головного потоку (runner.js), тому програма живе в окремому воркері,
 * а компілятор лишається «теплим».
 * На основі binji/wasm-clang (Apache-2.0), див. LICENSE і README.txt поруч. */
"use strict";
var V = "1";                          // версія файлів компілятора (змінити разом з runner.js при оновленні)
self.importScripts("shared.js?v=" + V);

// Запасні розміри (байти .gz), якщо сервер не віддав Content-Length.
var SIZES = { "clang.gz": 10519136, "lld.gz": 6705467, "memfs.gz": 18558, "sysroot.tar.gz": 555177 };
var OUT_LIMIT = 1 << 20;              // 1 МБ виводу — далі програму зупиняємо

var role = null, mods = {}, compiler = null, readyP = null;

function load(name) {
  return EDCC.loadAsset(name + "?v=" + V, function (loaded, total, fromCache) {
    self.postMessage({ type: "progress", file: name, loaded: loaded, total: total, fromCache: fromCache });
  }, SIZES[name]);
}
function compileMod(name) {
  return load(name).then(function (r) { return WebAssembly.compile(r.buffer); });
}

function init(r) {
  role = r;
  if (role === "compiler") {
    EDCC.cacheCleanup();
    return Promise.all([compileMod("memfs.gz"), compileMod("clang.gz"), compileMod("lld.gz"), load("sysroot.tar.gz")])
      .then(function (a) {
        mods = { memfs: a[0], clang: a[1], lld: a[2] };
        compiler = new EDCC.Compiler(mods, a[3].buffer);
        return compiler.ready;
      });
  }
  return compileMod("memfs.gz").then(function (m) { mods.memfs = m; });
}

function run(msg) {
  var decoders = [null, new TextDecoder(), new TextDecoder()];
  var buf = [], bufLen = 0, total = 0, writes = 0, lastFlush = Date.now();
  function flush() {
    if (!buf.length) return;
    // Склеюємо сусідні шматки одного потоку, щоб не слати тисячі повідомлень.
    var merged = [];
    buf.forEach(function (p) {
      var last = merged[merged.length - 1];
      if (last && last.fd === p.fd) last.text += p.text; else merged.push({ fd: p.fd, text: p.text });
    });
    merged.forEach(function (p) { self.postMessage({ type: "out", fd: p.fd, text: p.text }); });
    buf = []; bufLen = 0; lastFlush = Date.now();
  }
  function onWrite(fd, bytes) {
    total += bytes.length;
    if (total > OUT_LIMIT) { flush(); throw new EDCC.OutputLimit(); }
    var d = decoders[fd === 2 ? 2 : 1];
    var text = d.decode(bytes, { stream: true });
    buf.push({ fd: fd === 2 ? 2 : 1, text: text });
    bufLen += text.length;
    // Перші 200 записів шлемо одразу (щоб вивід перед нескінченним циклом не «застряг» у буфері),
    // далі — пачками не частіше ніж раз на 50 мс.
    if (++writes <= 200 || bufLen > 8192 || Date.now() - lastFlush > 50) flush();
  }
  var t0 = performance.now();
  return WebAssembly.compile(msg.wasm).then(function (m) {
    t0 = performance.now();
    return EDCC.runProgram(m, { memfsModule: mods.memfs, stdin: msg.stdin, args: msg.args, onWrite: onWrite });
  }).then(function (res) {
    flush();
    self.postMessage({ type: "done", id: msg.id, exitCode: res.exitCode, trap: res.trap, timeMs: Math.round(performance.now() - t0) });
  });
}

self.onmessage = function (e) {
  var msg = e.data;
  if (msg.type === "init") {
    readyP = init(msg.role).then(function () {
      self.postMessage({ type: "ready", role: role });
    }, function (err) {
      self.postMessage({ type: "error", message: String(err && err.message || err) });
      throw err;
    });
    readyP.catch(function () { /* повідомлено вище */ });
    return;
  }
  if (!readyP) return;
  readyP.then(function () {
    if (msg.type === "compile") {
      return compiler.compile(msg.code).then(function (r) {
        var wasm = r.wasm ? r.wasm.buffer : null;
        self.postMessage({ type: "compiled", id: msg.id, ok: r.ok, stage: r.stage, diagnostics: r.diagnostics, wasm: wasm }, wasm ? [wasm] : []);
      });
    }
    if (msg.type === "run") return run(msg);
  }).catch(function (err) {
    self.postMessage({ type: "error", id: msg.id, message: String(err && err.message || err) });
  });
};
