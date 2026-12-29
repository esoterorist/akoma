#!/bin/sh
# Builds dsp.cc to wawaaba.wasm and writes it (base64) into ../../dev/wawaaba.html. Needs: pip install ziglang
set -e
cd "$(dirname "$0")"
OUT="${OUT:-/tmp/wawaaba.wasm}"
python3 -m ziglang c++ -target wasm32-wasi -O3 -msimd128 -mnontrapping-fptoint -fno-exceptions -fno-rtti -ffast-math -fno-finite-math-only \
  -mexec-model=reactor -Wl,--gc-sections -Wl,--strip-all -Wl,--initial-memory=50331648 -ffunction-sections -fdata-sections -o "$OUT" dsp.cc
ls -l "$OUT"
python3 - "$OUT" ../../dev/wawaaba.html <<'PY'
import sys, re, base64, os
if os.path.exists(sys.argv[2]):
    b = base64.b64encode(open(sys.argv[1], 'rb').read()).decode(); h = open(sys.argv[2], encoding='utf-8').read()
    h2, n = re.subn(r"const DSP64='[^']*'", lambda m: "const DSP64='" + b + "'", h); assert n == 1, 'DSP64 not found'
    open(sys.argv[2], 'w', encoding='utf-8').write(h2); print('wrote', len(b), 'chars into', sys.argv[2])
PY
