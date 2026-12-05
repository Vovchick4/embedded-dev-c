Компілятор C у браузері для сайту курсу «Embedded Dev C»
=======================================================

Що це
-----
clang 8.0.1 і lld (wasm-ld), скомпільовані у WebAssembly (ціль wasm32-wasi), плюс in-memory файлова
система memfs і sysroot (заголовки та libc WASI). Код слухача компілюється і виконується прямо в браузері.

Звідки
------
https://github.com/binji/wasm-clang (Ben Smith, демо до доповіді CppCon 2019), гілка master.
Ліцензія: Apache-2.0 з винятком LLVM — див. LICENSE і LICENSE.llvm у цій папці.

Файли
-----
  clang.gz         gzip -9 файлу clang з репозиторію (31 МБ -> ~10.0 МБ)
  lld.gz           gzip -9 файлу lld (19 МБ -> ~6.4 МБ)
  memfs.gz         gzip -9 файлу memfs (345 КБ -> ~18 КБ)
  sysroot.tar.gz   sysroot.tar, з якого ВИДАЛЕНО все для C++ (include/c++, libc++.a, libc++abi.a,
                   canvas, ctre.hpp, share/), перепакований у формат GNU tar, gzip -9 (~0.55 МБ)
  shared.js        адаптований shared.js з репозиторію (режим C, stdout/stderr, код виходу, stdin, кеш)
  worker.js        власний Web Worker (ролі compiler і runner)
  LICENSE, LICENSE.llvm — ліцензії оригіналу

Чому .gz: GitHub Pages не стискає файли без розширення і не віддає для них application/wasm,
тому браузер завантажує .gz і сам розпаковує через DecompressionStream('gzip').
Файли кешуються в Cache Storage браузера (кеш "edc-compiler-v1"), другий запуск нічого не завантажує.
Усі файли значно менші за ліміт GitHub (100 МБ на файл).

Ключі компіляції (shared.js, CLANG_ARGS / LLD_ARGS)
--------------------------------------------------
  clang -cc1 -x c -std=c11 -Wall -Wextra -Wno-missing-braces -O0 ...
  wasm-ld --stack-first -z stack-size=1048576 --max-memory=268435456 crt1.o main.o -lc libclang_rt.builtins-wasm32.a
math.h працює без -lm (у WASI libm.a порожній, функції в libc.a).

Як оновити
----------
1. git clone https://github.com/binji/wasm-clang && cd wasm-clang
2. gzip -9 -c clang > clang.gz; gzip -9 -c lld > lld.gz; gzip -9 -c memfs > memfs.gz
3. sysroot:
     mkdir s && cd s && tar xf ../sysroot.tar
     rm -rf include/c++ share include/ctre.hpp include/canvas*.h lib/wasm32-wasi/libc++*.a lib/wasm32-wasi/libcanvas.*
     tar --format=gnu --owner=0 --group=0 -cf ../sysroot-c.tar include lib && cd ..
     gzip -9 -c sysroot-c.tar > sysroot.tar.gz
4. Скопіювати 4 файли .gz сюди, оновити SIZES у worker.js (розміри .gz у байтах).
5. Збільшити версію: V у worker.js і VERSION у ../runner.js (однакові) і CACHE_NAME у shared.js
   ("edc-compiler-v2"), щоб браузери слухачів завантажили нові файли, а старий кеш видалився.
6. Якщо змінилась версія clang — виправити шлях /lib/clang/8.0.1/ у shared.js.
7. Перевірити: python3 -m http.server у docs/ і відкрити pisochnytsia.html (file:// не працює).
