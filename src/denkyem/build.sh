#!/bin/sh
# Builds dsp.cc + Plaits to denkyem.wasm and writes it (base64) into ../../dev/denkyem.html.
# Needs: pip install ziglang; git clone https://github.com/pichenettes/eurorack and https://github.com/pichenettes/stmlib
# Usage: EURORACK=/path/to/eurorack STMLIB=/path/to/folder-holding-stmlib ./build.sh
set -e
cd "$(dirname "$0")"
E="${EURORACK:?set EURORACK}"; S="${STMLIB:?set STMLIB}"; P="$E/plaits"; OUT="${OUT:-/tmp/denkyem.wasm}"
python3 -m ziglang c++ -target wasm32-wasi -O3 -msimd128 -fno-exceptions -fno-rtti -ffast-math -fno-finite-math-only -DTEST -D_LIBCPP_DISABLE_AVAILABILITY \
  -mexec-model=reactor -Wl,--gc-sections -Wl,--strip-all -ffunction-sections -fdata-sections -w -I"$S" -I"$E" -o "$OUT" dsp.cc \
  $P/dsp/engine/chord_engine.cc $P/dsp/engine/fm_engine.cc $P/dsp/engine/grain_engine.cc $P/dsp/engine/modal_engine.cc \
  $P/dsp/engine/virtual_analog_engine.cc $P/dsp/engine/waveshaping_engine.cc $P/dsp/engine/wavetable_engine.cc \
  $P/dsp/chords/chord_bank.cc $P/dsp/physical_modelling/modal_voice.cc $P/dsp/physical_modelling/resonator.cc \
  $P/dsp/speech/lpc_speech_synth.cc $P/dsp/speech/lpc_speech_synth_controller.cc $P/dsp/speech/lpc_speech_synth_phonemes.cc \
  $P/dsp/speech/naive_speech_synth.cc $P/dsp/speech/sam_speech_synth.cc $P/resources.cc "$S/stmlib/dsp/units.cc" "$S/stmlib/utils/random.cc"
ls -l "$OUT"
python3 - "$OUT" ../../dev/denkyem.html <<'PY'
import sys, re, base64, os
if os.path.exists(sys.argv[2]):
    b = base64.b64encode(open(sys.argv[1], 'rb').read()).decode(); h = open(sys.argv[2], encoding='utf-8').read()
    h2, n = re.subn(r"const DSP64='[^']*'", lambda m: "const DSP64='" + b + "'", h); assert n == 1, 'DSP64 not found'
    open(sys.argv[2], 'w', encoding='utf-8').write(h2); print('wrote', len(b), 'chars into', sys.argv[2])
PY
