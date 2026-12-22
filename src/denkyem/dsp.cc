// DENKYEM DNK-22: the oscillators, analogue-style filter and VCA, compiled to WebAssembly.
//
// Eight of the oscillator types are Emilie Gillet's Plaits (Mutable Instruments, MIT), used as they are from
// https://github.com/pichenettes/eurorack: the open-source models the MicroFreak also uses.
// Everything in the DNK namespace is written for this instrument from the published descriptions of what each knob does.
// Build with build.sh. The page (dev/denkyem.html) carries the result as base64.
#include <math.h>
#include <string.h>
#include <new>

#include "plaits/dsp/engine/chord_engine.h"
#include "plaits/dsp/engine/fm_engine.h"
#include "plaits/dsp/engine/grain_engine.h"
// WebAssembly has no flush-to-zero, so the resonator's dying modes are zeroed from here (see calm()): that needs its state
#include "plaits/dsp/engine/engine.h"
#define private public
#include "plaits/dsp/engine/modal_engine.h"
#undef private
#include "plaits/dsp/engine/virtual_analog_engine.h"
#include "plaits/dsp/engine/waveshaping_engine.h"
#include "plaits/dsp/engine/wavetable_engine.h"
#include "plaits/dsp/speech/lpc_speech_synth_controller.h"
#include "plaits/dsp/speech/naive_speech_synth.h"
#include "plaits/dsp/speech/sam_speech_synth.h"

#define EXPORT(n) __attribute__((export_name(#n)))

namespace DNK {

const int NV = 6, MAXN = 16;
const float PI2 = 6.283185307f;
float SR = 48000.0f, NOTE_FIX = 0.0f;

enum { BASIC, SUPER, TABLE, HARMO, STRING, VA, FOLD, FM, GRAIN, CHORD, SPEECH, MODAL, NOISE, QUAD, SAWX, HARM,
       CROSS, MULTI, STEEP, COMB, PHASER, CRUSH, NTYPES };

uint32_t rs = 0x1234567;
inline float rnd() { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (float)(int32_t)rs * 4.6566129e-10f; }
inline float cl(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
inline float mixf(float a, float b, float x) { return a + (b - a) * x; }
inline float sat(float x) { if (x > 3) return 1; if (x < -3) return -1; float x2 = x * x; return x * (27 + x2) / (27 + 9 * x2); }
inline float z0(float v) { return fabsf(v) < 1e-15f ? 0 : v; }  // no denormals: they cost ten times the CPU here
inline float wrap(float p) { return p - floorf(p); }
inline float blep(float t, float dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
inline float saw(float p, float dt) { return 2 * p - 1 - blep(p, dt); }
// sine from phase in cycles: a table read is plenty here and far cheaper than sinf
float ST[1025];
inline float sn(float p) { p = wrap(p) * 1024; int i = (int)p; return ST[i] + (ST[i + 1] - ST[i]) * (p - i); }
inline float tri(float p) { return 1 - 4 * fabsf(wrap(p + 0.25f) - 0.5f); }
inline float freqOf(float note) { return cl(440.0f * exp2f((note - 69) / 12) / SR, 1e-6f, 0.45f); }

// two-pole state variable filter, zero delay (used by the processors)
struct Svf {
  float a, b;
  void z() { a = b = 0; }
  inline void run(float x, float g, float k, float& lp, float& bp, float& hp) {
    float h = (x - (k + g) * a - b) / (1 + g * (g + k));
    bp = g * h + a; a = g * h + bp; lp = g * bp + b; b = g * bp + lp; hp = h;
  }
};

const int DL = 4096;

struct Slot {
  int type, pend;
  float w, t, s;      // smoothed knobs
  float ph[8], x[8];  // phases and one-sample memories for the types below
  float dec, decN;    // sample-rate reduction
  float dly[DL]; int di;
  int burst; float bLp, lp1, dcx, dcy;
  Svf f[4];
  float amp[48], ampT[48]; float hw, ht;
  plaits::VirtualAnalogEngine va; plaits::WaveshapingEngine ws; plaits::FMEngine fm; plaits::GrainEngine gr;
  plaits::ChordEngine ch; plaits::ModalEngine mo; plaits::WavetableEngine wt;
  plaits::NaiveSpeechSynth nsp; plaits::SAMSpeechSynth sam; plaits::LPCSpeechSynthController lpc;
  char ram[4096];

  void init() {
    stmlib::BufferAllocator al; al.Init(ram, sizeof(ram));
    va.Init(&al); ws.Init(&al); fm.Init(&al); gr.Init(&al); ch.Init(&al); ch.Reset(); mo.Init(&al); wt.Init(&al); wt.LoadUserData(0);
    nsp.Init(); sam.Init(); lpc.Init(0);
    type = -1; pend = 0; w = t = s = 0.5f; clear();
    for (int i = 0; i < 8; i++) ph[i] = 0.5f + 0.5f * rnd();
  }
  void clear() {
    for (int i = 0; i < 8; i++) x[i] = 0;
    dec = 1; decN = 0; memset(dly, 0, sizeof(dly)); di = 0; burst = 0; bLp = lp1 = dcx = dcy = 0;
    for (int i = 0; i < 4; i++) f[i].z();
    memset(amp, 0, sizeof(amp)); hw = ht = -1;
  }

  // a new sound source starts from silence, so what rang in the last one can't leak in
  void setType(int ty) {
    if (ty == type) return;
    type = ty; clear(); mo.Reset();
    // these two differentiate a stored wave, so their first samples jump: let that pass unheard
    if (ty == TABLE || ty == CHORD) settle(48, 0.5f, 0.5f, 0.5f, 6);
  }
  // modes that have died away would sink into denormals, which cost ten times the CPU
  void calm() {
    plaits::Resonator& r = mo.voice_.resonator_; auto& e = mo.voice_.excitation_filter_;
    if (fabsf(e.state_1_[0]) < 1e-12f) e.state_1_[0] = 0;
    if (fabsf(e.state_2_[0]) < 1e-12f) e.state_2_[0] = 0;
    for (auto& f : r.mode_filters_) for (int i = 0; i < plaits::kModeBatchSize; i++) {
      if (fabsf(f.state_1_[i]) < 1e-12f) f.state_1_[i] = 0;
      if (fabsf(f.state_2_[i]) < 1e-12f) f.state_2_[i] = 0;
    }
  }
  void settle(float note, float a1, float b1, float c1, int k) {
    plaits::EngineParameters p; p.note = note; p.harmonics = a1; p.timbre = b1; p.morph = c1; p.accent = 0.8f; p.trigger = 4; float a[24], b[24]; bool e;
    while (k--) if (type == TABLE) wt.Render(p, a, b, 12, &e); else ch.Render(p, a, b, 12, &e);
  }

  /* ---- square, saw and double saw are one formula: a saw plus a shifted copy of itself at -1, 0 or +1 ---- */
  void basic(float dt, float* o, int n, float w1, float t1, float s1) {
    float k = 2 * w1 - 1, off = 0.5f + t1 * 0.48f, g = 1.0f / (1 + 0.35f * fabsf(k));
    for (int i = 0; i < n; i++) {
      ph[0] = wrap(ph[0] + dt); ph[1] = wrap(ph[1] + dt * 0.5f);
      float p2 = wrap(ph[0] + off);
      o[i] = (saw(ph[0], dt) + k * saw(p2, dt)) * g * 0.75f + sn(ph[1]) * s1 * 0.8f;
    }
  }
  static inline float shape4(float p, float dt, int k) {
    if (k == 0) return saw(p, dt);
    if (k == 1) return saw(p, dt) - saw(wrap(p + 0.5f), dt);
    return k == 2 ? tri(p) * 1.2f : sn(p) * 1.2f;
  }
  void super(float dt, float* o, int n, float w1, float t1, float s1) {
    static const float D[7] = {0, -0.0196f, 0.0204f, -0.0628f, 0.0634f, -0.1103f, 0.1080f};
    int k = (int)cl(w1 * 4, 0, 3);
    float det = t1 * t1 * 0.6f + t1 * 0.12f, cen = 1 - s1 * 0.35f, cp = s1 * 0.62f, g = 0.62f;
    for (int i = 0; i < n; i++) o[i] = 0;
    for (int v = 0; v < 7; v++) {
      float d = dt * (1 + D[v] * det), a = (v ? cp : cen) * g; if (d > 0.45f) d = 0.45f;
      if (a < 1e-4f) { ph[v] = wrap(ph[v] + d * n); continue; }
      float p = ph[v];
      for (int i = 0; i < n; i++) { p += d; if (p >= 1) p -= 1; o[i] += shape4(p, d, k) * a; }
      ph[v] = p;
    }
    // the copies' beating can reach below the note: a gentle high-pass under it keeps the bottom steady
    float c = PI2 * dt * 0.4f; if (c > 0.5f) c = 0.5f;
    for (int i = 0; i < n; i++) { lp1 += (o[i] - lp1) * c; o[i] -= lp1; }
  }
  /* ---- 40 partials from eight spectra; Timbre turns each partial from a sine into a triangle ---- */
  void harmo(float dt, float* o, int n, float w1, float t1, float s1) {
    const int K = 40;
    if (fabsf(w1 - hw) > 1e-3f || fabsf(t1 - ht) > 1e-3f) {
      hw = w1; ht = t1;
      float z = w1 * 6.999f; int zi = (int)z; float zf = z - zi, a[48];
      for (int k = 0; k < K; k++) { a[k] = mixf(spec(zi, k + 1), spec(zi + 1, k + 1), zf); ampT[k] = 0; }
      float e = 0;
      for (int k = 0; k < K; k++) {
        ampT[k] += a[k]; float sg = -1;
        for (int m = 3; m <= 9 && (k + 1) * m <= K; m += 2, sg = -sg) ampT[(k + 1) * m - 1] += sg * t1 * a[k] / (m * 0.9f);
      }
      for (int k = 0; k < K; k++) e += ampT[k] * ampT[k];
      e = 0.62f / sqrtf(e + 1e-9f); for (int k = 0; k < K; k++) ampT[k] *= e;
    }
    float inv = 1.0f / n, d[48];
    for (int k = 0; k < K; k++) { float g = cl((0.46f - dt * (k + 1)) * 14, 0, 1), tg = ampT[k] * g; d[k] = (tg - amp[k]) * inv; }
    for (int i = 0; i < n; i++) {
      ph[0] = wrap(ph[0] + dt);
      float c2 = 2 * sn(ph[0] + 0.25f), y1 = sn(ph[0]), y0 = 0, y = 0;
      for (int k = 0; k < K; k++) { amp[k] += d[k]; y += amp[k] * y1; float y2 = c2 * y1 - y0; y0 = y1; y1 = y2; }
      dly[di] = y;
      if (s1 > 0.001f) {
        x[0] = wrap(x[0] + 0.55f / SR);
        float a = 0.0045f * SR * (1 + 0.45f * sn(x[0])), b = 0.0062f * SR * (1 - 0.38f * sn(x[0] + 0.3f));
        y = y * (1 - 0.3f * s1) + (rd(a) - rd(b)) * 0.6f * s1;
      }
      di = (di + 1) & (DL - 1); o[i] = y;
    }
  }
  static float spec(int z, int h) {
    switch (z) {
      case 0: return h == 1 ? 1 : 0;
      case 1: return h <= 3 ? 1.0f / (h * h) : 0;
      case 2: return h & 1 ? 1.0f / (h * h) * (h < 16 ? 1 : 0) + (h == 5 ? 0.12f : 0) : 0;
      case 3: return h == 1 || h == 2 || h == 3 || h == 4 || h == 6 || h == 8 ? 0.8f / sqrtf(h) : 0;
      case 4: return h & 1 ? 1.0f / h : 0;
      case 5: return 1.0f / h;
      case 6: { float d = (h - 7) * 0.45f; return expf(-d * d) + (h == 1 ? 0.7f : 0) + 0.25f / h; }
      default: { float d = (h - 18) * 0.16f; return 0.9f / h + 0.45f * expf(-d * d); }
    }
  }
  inline float rd(float d) { float p = di - d; if (p < 0) p += DL; int i = (int)p; float f1 = p - i; return dly[i & (DL - 1)] + (dly[(i + 1) & (DL - 1)] - dly[i & (DL - 1)]) * f1; }
  inline float rdh(float d) {  // four-point read: the string's tuning and top end depend on it
    float p = di - d; if (p < 0) p += DL; int i = (int)p; float f1 = p - i;
    float a = dly[(i - 1) & (DL - 1)], b = dly[i & (DL - 1)], c = dly[(i + 1) & (DL - 1)], e = dly[(i + 2) & (DL - 1)];
    float c1 = 0.5f * (c - a), c2 = a - 2.5f * b + 2 * c - 0.5f * e, c3 = 0.5f * (e - a) + 1.5f * (b - c);
    return ((c3 * f1 + c2) * f1 + c1) * f1 + b;
  }
  /* ---- a struck string with a bow: a tuned loop, a loss filter, a noise strike at a point along it, stick-slip friction ---- */
  void string(float dt, float* o, int n, float w1, float t1, float s1) {
    float len = 1.0f / dt; if (len > DL - 8) len = DL - 8;
    float t60 = 0.05f * exp2f(s1 * 8.6f), g = powf(10, -3.0f * len / (t60 * SR));
    float c = 0.5f + 0.48f * s1;
    // the loss filter's own delay at the note's frequency comes off the loop, so the string stays in tune
    float om = PI2 * dt, q = 1 - c, fd = atan2f(q * sinf(om), 1 - q * cosf(om)) / om;
    float L = len - fd + atanf(0.0008f / om) / om; if (L < 3) L = 3;  // and what the DC block below leads by goes back on
    float pos = 0.04f + 0.46f * t1, bw = w1 * w1, sk = cl(0.12f + 1.1f * t1, 0, 1);
    for (int i = 0; i < n; i++) {
      float ex = 0;
      if (burst > 0) { burst--; bLp += (rnd() - bLp) * sk; ex = bLp * (0.6f + 0.6f * (1 - t1)); }
      float y = rdh(L);
      x[1] = z0(x[1] + (y - x[1]) * c);
      float v = x[1] * g;
      x[2] = z0(x[2] + (v - x[2]) * 0.0008f); v -= x[2];
      if (bw > 0) {  // friction pulls the string toward the bow's speed, and lets go when it slips
        x[4] += (bw - x[4]) * 0.0008f;
        float dv = 0.32f * x[4] * (1 + 0.12f * rnd()) - v, fr = fabsf(dv) * (5.2f - 3.0f * x[4]) + 0.75f; fr *= fr; fr = 1 / (fr * fr); if (fr > 0.98f) fr = 0.98f;
        v += dv * fr * 0.55f;
      } else x[4] = 0;
      dly[di] = z0(cl(v + ex, -2, 2));
      o[i] = (dly[di] - 0.6f * rd(L * pos + 1)) * 1.25f;
      di = (di + 1) & (DL - 1);
    }
  }
  void noise(float dt, float* o, int n, float w1, float t1, float s1) {
    static const float R[6] = {1, 1.4471f, 1.6170f, 1.9265f, 2.5028f, 2.6637f};
    float rate = t1 < 0.02f ? 1 : exp2f(-t1 * 7.0f), dens = 0.0006f + 0.02f * w1, m1 = cl(1 - fabsf(w1 - 0.5f) * 2, 0, 1), pA = w1 < 0.5f ? 1 - m1 : 0, mA = w1 > 0.5f ? 1 - m1 : 0;
    float gp = tanf(PI2 * 0.5f * cl(dt * 8, 0.0005f, 0.3f));
    for (int i = 0; i < n; i++) {
      dec += rate;
      float hit = 0.5f + 0.5f * rnd() < dens ? rnd() * 9 : 0, lp, bp, hp; f[0].run(hit, gp, 0.25f, lp, bp, hp);
      float me = 0; for (int k = 0; k < 6; k++) { float d = dt * 5.4f * R[k]; ph[k + 1] = wrap(ph[k + 1] + (d > 0.45f ? 0.45f : d)); me += ph[k + 1] < 0.5f ? 1 : -1; }
      if (dec >= 1) { dec -= 1; if (dec > 1) dec = 0; x[0] = rnd() * 0.8f * m1 + bp * pA + me * 0.24f * mA; }
      ph[0] = wrap(ph[0] + dt);
      float z = s1 * 3, to = z < 1 ? sn(ph[0]) : z < 2 ? mixf(sn(ph[0]), tri(ph[0]), z - 1) : mixf(tri(ph[0]), (saw(ph[0], dt) - saw(wrap(ph[0] + 0.5f), dt)) * 0.8f, z - 2);
      float a = cl(s1 * 1.6f, 0, 1); o[i] = x[0] * (1 - a * 0.65f) + to * a * 0.75f;
    }
  }
  static inline float fold1(float v) { return sn(v * 0.25f); }  // a sine folder: +-1 is one full quarter turn, more folds back
  /* ---- sine and saturated cosine multiplied together, then two uneven folders with noise between them ---- */
  void quad(float dt, float* o, int n, float w1, float t1, float s1) {
    float g = 0.3f + w1 * w1 * 9, f1 = 1 + t1 * 3.2f, nz = s1 * s1 * 0.35f, bias = t1 * 0.45f;
    for (int i = 0; i < n; i++) {
      float y = 0;
      for (int j = 0; j < 2; j++) {
        ph[0] = wrap(ph[0] + dt * 0.5f); if (nz > 0) x[0] += (rnd() - x[0]) * 0.35f; else x[0] = 0;
        float si = sn(ph[0] + x[0] * nz), co = sat(sn(ph[0] + 0.25f - x[0] * nz) * g);
        float v = si * (0.75f + 0.55f * co) - 0.2f * co * w1;
        v = fold1(v * f1 + bias) + x[0] * s1 * 0.35f; v = fold1(v * (1 + t1 * 1.6f) - bias * 0.7f);
        y += v;
      }
      y *= 0.5f; dcx += (y - dcx) * 0.002f; o[i] = (y - dcx) * 0.95f;
    }
  }
  static inline float modSaw(float p, float dt, float G) {
    // a saw through a gain and a modulus: inside one cycle it runs G times, with both kinds of edge rounded off
    float q = p * G, qi = floorf(q), qf = q - qi, d = dt * G, e = G - floorf(G); if (e < 1e-4f) e = 1;
    float y = 2 * qf - 1;
    float outer = p < dt || p > 1 - dt;
    if (!outer) { if (qf < d) { if (p > d) { float u = qf / d; y -= u + u - u * u - 1; } } else if (qf > 1 - d && (G - q) > d) { float u = (qf - 1) / d; y -= u * u + u + u + 1; } }
    y -= blep(p, dt) * e;
    return y - (e < 1 ? (e * e - e) / G : 0);
  }
  void sawx(float dt, float* o, int n, float w1, float t1, float s1) {
    float G = 1 + w1 * w1 * 5, nz = s1 * s1 * 0.12f, step = cl(dt * 24, 0.02f, 1);
    float a = t1 * 0.6f, r1 = 1 + 0.0065f * t1, r2 = 1 - 0.0058f * t1;
    for (int i = 0; i < n; i++) {
      dec += step; if (dec >= 1) { dec -= 1; x[0] = rnd(); } x[1] += (x[0] - x[1]) * 0.6f;
      float jd = x[1] * nz, y = 0;
      ph[0] = wrap(ph[0] + dt); y = modSaw(wrap(ph[0] + jd), dt, G);
      if (a > 0) { ph[1] = wrap(ph[1] + dt * r1); ph[2] = wrap(ph[2] + dt * r2); y += (modSaw(wrap(ph[1] - jd), dt, G) + modSaw(wrap(ph[2] + jd), dt, G)) * a; }
      o[i] = y * 0.72f / (1 + a * 0.7f);
    }
  }
  void harm(float dt, float* o, int n, float w1, float t1, float s1) {
    float sp = 2 * w1 - 1, r[6], a = fabsf(sp), nz = s1 * s1 * 0.4f, cg = 1 + s1 * 3.5f;
    for (int k = 0; k < 6; k++) { float oc = exp2f(sp < 0 ? -(k * 0.5f) : k); r[k] = dt * (1 + a * (oc - 1)); }
    for (int i = 0; i < n; i++) {
      x[0] += (rnd() - x[0]) * 0.5f; float y = 0;
      for (int k = 0; k < 6; k++) {
        if (r[k] > 0.45f) continue;
        ph[k] = wrap(ph[k] + r[k]);
        float v = sn(ph[k] + x[0] * nz), u = 2 * fabsf(v) - 1.0f, lvl = 1.0f / (1 + k * 0.55f);
        y += mixf(v, u, t1 * (k & 1 ? 1 : 0.85f)) * lvl;
      }
      y = sat(y * 0.42f * cg) / (1 + s1 * 0.6f); dcx += (y - dcx) * 0.002f; o[i] = (y - dcx) * 1.1f;
    }
  }
  void speech(float note, bool trig, float* o, int n, float w1, float t1, float s1) {
    float f0 = plaits::NoteToFrequency(note), gr2 = w1 * 1.9999f, b = gr2, A[24], B[24], C[24], E[24]; float* T[2] = {C, E};
    if (gr2 <= 1) { nsp.Render(trig, f0, s1, t1, C, A, B, n); }
    else { lpc.Render(false, trig, -1, f0, 0, 0, s1, t1, 1.0f, A, B, n); b = 2 - b; }
    sam.Render(trig, f0, s1, t1, C, E, n); (void)T;
    b *= b * (3 - 2 * b); b *= b * (3 - 2 * b);
    for (int i = 0; i < n; i++) o[i] = B[i] + (E[i] - B[i]) * b;
  }

  /* ---- slot 2 only: things done to oscillator 1 ---- */
  void cross(float dt, const float* in, float* o, int n, float w1, float t1, float s1) {
    float ix = t1 * t1 * 3.5f;
    for (int i = 0; i < n; i++) {
      float y = 0;
      for (int j = 0; j < 2; j++) {
        float m = j ? in[i] : 0.5f * (in[i] + x[0]);
        float d = dt * (1 + ix * m * 2) * 0.5f; d = cl(d, -0.24f, 0.24f); ph[0] = wrap(ph[0] + d);
        float ad = fabsf(d) + 1e-5f, z = w1 * 3, si = sn(ph[0]), tr = tri(ph[0]);
        float v = z < 1 ? mixf(si, tr, z) : z < 2 ? mixf(tr, saw(ph[0], ad), z - 1) : mixf(saw(ph[0], ad), saw(ph[0], ad) - saw(wrap(ph[0] + 0.5f), ad), z - 2);
        y += v;
      }
      x[0] = in[i]; y *= 0.45f; o[i] = mixf(y, y * in[i] * 2.0f, s1);
    }
  }
  static inline float cutG(float v) { float fc = 20 * exp2f(v * 9.97f) / SR; if (fc > 0.45f) fc = 0.45f; return tanf(PI2 * 0.5f * fc); }
  void multi(const float* in, float* o, int n, float w1, float t1, float s1) {
    int m = (int)cl(s1 * 14, 0, 13); float g = cutG(w1);
    if (m >= 12) { float G = g / (1 + g); for (int i = 0; i < n; i++) { float v = (in[i] - x[0]) * G, l = v + x[0]; x[0] = l + v; o[i] = m == 12 ? l : in[i] - l; } return; }
    int kind = m / 3, st = m % 3 + 1; float k = 2 - 1.96f * t1, kr = st > 1 ? 1.25f : k;
    for (int i = 0; i < n; i++) {
      float v = in[i];
      for (int j = 0; j < st; j++) {
        float lp, bp, hp, q = j == st - 1 ? k : kr; f[j].run(v, g, q, lp, bp, hp); f[j].a = 4 * sat(f[j].a * 0.25f);
        v = kind == 0 ? lp : kind == 1 ? bp * (j ? 1.3f : fminf(k, 1.4f) + 0.35f) : kind == 2 ? hp : lp + hp;
      }
      o[i] = v;
    }
  }
  void steep(const float* in, float* o, int n, float w1, float t1, float s1) {
    static const float Q[4] = {1.9616f, 1.6629f, 1.1111f, 0.3902f};  // 8th-order Butterworth, 48 dB/oct
    int m = (int)cl(s1 * 4, 0, 3); float wd = 0.02f + t1 * 0.3f, g = cutG(w1), gl = cutG(w1 - wd), gh = cutG(w1 + wd);
    for (int i = 0; i < n; i++) {
      float v = in[i], u = v, lp, bp, hp;
      if (m == 0 || m == 2) for (int j = 0; j < 4; j++) { f[j].run(v, g, Q[j], lp, bp, hp); v = m == 0 ? lp : hp; }
      else if (m == 1) { for (int j = 0; j < 2; j++) { f[j].run(v, gl, j ? 0.7654f : 1.8478f, lp, bp, hp); v = hp; } for (int j = 2; j < 4; j++) { f[j].run(v, gh, j == 3 ? 0.7654f : 1.8478f, lp, bp, hp); v = lp; } }
      else { for (int j = 0; j < 2; j++) { f[j].run(v, gl, j ? 0.7654f : 1.8478f, lp, bp, hp); v = lp; } for (int j = 2; j < 4; j++) { f[j].run(u, gh, j == 3 ? 0.7654f : 1.8478f, lp, bp, hp); u = hp; } v += u; }
      o[i] = v;
    }
  }
  void comb(float dt, const float* in, float* o, int n, float w1, float t1, float s1) {
    float fr = dt * exp2f((w1 - 0.5f) * 8), L = 1 / cl(fr, 1.0f / (DL - 8), 0.3f), fb = (2 * t1 - 1) * 0.985f, c = 1 - 0.93f * s1;
    if (x[3] <= 0) x[3] = L;
    for (int i = 0; i < n; i++) {
      x[3] += (L - x[3]) * 0.004f; float y = rdh(x[3] < 3 ? 3 : x[3]); x[0] = z0(x[0] + (y - x[0]) * c);
      float v = in[i] + x[0] * fb; dly[di] = z0(2 * sat(v * 0.5f)); di = (di + 1) & (DL - 1);
      o[i] = (in[i] * (1 - 0.4f * fabsf(fb)) + x[0] * fb) * (1 - 0.25f * fabsf(fb));
    }
  }
  float ap[12];
  void phaser(const float* in, float* o, int n, float w1, float t1, float s1) {
    int P = 2 * (1 + (int)cl(s1 * 6, 0, 5)); float g = cutG(w1), a = (1 - g) / (1 + g), fb = t1 * 0.93f;
    for (int i = 0; i < n; i++) {
      float v = in[i] + sat(x[0]) * fb;
      for (int k = 0; k < P; k++) { float y = -a * v + ap[k]; ap[k] = v + a * y; if (fabsf(ap[k]) < 1e-15f) ap[k] = 0; v = y; }
      x[0] = v; o[i] = (in[i] + v) * 0.5f * (1 + 0.3f * t1);
    }
  }
  void crush(float dt, const float* in, float* o, int n, float w1, float t1, float s1) {
    float g = 1 + w1 * w1 * 9, rate = t1 < 0.01f ? 1 : cl(dt * exp2f(7.5f * (1 - t1)), 0.0005f, 1), lv = exp2f(15 - 13.6f * s1);
    for (int i = 0; i < n; i++) {
      float v = in[i]; if (w1 > 0) v = mixf(v, fold1(v * g), cl(w1 * 6, 0, 1));
      dec += rate; if (dec >= 1) { dec -= floorf(dec); x[0] = s1 > 0.005f ? floorf(v * lv + 0.5f) / lv : v; }
      o[i] = x[0];
    }
  }

  // knob values glide over a couple of ms; ty is the type, in is oscillator 1's output for slot 2
  void render(int ty, float note, float W, float T, float S, bool trig, float acc, const float* in, float* o, int n) {
    setType(ty);
    float k = 1 - expf(-n / (0.0025f * SR)); if (trig) k = 1;
    w += (cl(W, 0, 1) - w) * k; t += (cl(T, 0, 1) - t) * k; s += (cl(S, 0, 1) - s) * k;
    float dt = freqOf(note);
    if (trig) { if (ty == STRING) { burst = (int)cl(1 / dt, 24, 1500); x[4] *= 0.3f; } if (ty >= CROSS) {} else if (ty == BASIC || ty == HARM || ty == QUAD) { ph[0] = 0; ph[1] = 0; } }
    switch (ty) {
      case BASIC: basic(dt, o, n, w, t, s); return;
      case SUPER: super(dt, o, n, w, t, s); return;
      case HARMO: harmo(dt, o, n, w, t, s); return;
      case STRING: string(dt, o, n, w, t, s); return;
      case NOISE: noise(dt, o, n, w, t, s); return;
      case QUAD: quad(dt, o, n, w, t, s); return;
      case SAWX: sawx(dt, o, n, w, t, s); return;
      case HARM: harm(dt, o, n, w, t, s); return;
      case CROSS: cross(dt, in, o, n, w, t, s); return;
      case MULTI: multi(in, o, n, w, t, s); return;
      case STEEP: steep(in, o, n, w, t, s); return;
      case COMB: comb(dt, in, o, n, w, t, s); return;
      case PHASER: phaser(in, o, n, w, t, s); return;
      case CRUSH: crush(dt, in, o, n, w, t, s); return;
    }
    // Plaits: Wave = Harmonics, Timbre = Timbre, Shape = Morph (V.Analog, as on the MicroFreak: Wave detunes, Timbre = square, Shape = saw)
    plaits::EngineParameters p; p.note = note + NOTE_FIX; p.harmonics = w; p.timbre = t; p.morph = s; p.accent = acc; p.trigger = trig ? 5 : 4;
    if (trig && (ty == TABLE || ty == CHORD)) settle(p.note, w, t, s, 6);  // a struck note may jump far: same reason as in setType
    float aux[24]; bool env = false, lim = false; float g = 1;
    // the rising edge flag is 1 and the held flag 4; the unpatched flag 2 never set, so struck models are struck
    switch (ty) {
      case VA: va.Render(p, o, aux, n, &env); g = 0.8f; break;
      case FOLD: ws.Render(p, o, aux, n, &env); g = 0.7f; break;
      case FM: fm.Render(p, o, aux, n, &env); g = 0.6f; break;
      case GRAIN: gr.Render(p, o, aux, n, &env); g = 0.7f; break;
      case TABLE: wt.Render(p, o, aux, n, &env); g = 0.6f; break;
      case CHORD: ch.Render(p, o, aux, n, &env); g = 0.8f; break;
      case SPEECH: speech(p.note, trig, o, n, w, t, s); g = 0.7f; lim = true; break;
      case MODAL: mo.Render(p, o, aux, n, &env); calm(); g = 1; lim = true; break;
      default: for (int i = 0; i < n; i++) o[i] = 0;
    }
    float dck = PI2 * 6 / SR; dcx = z0(dcx);  // narrow pulses and some FM ratios carry DC
    for (int i = 0; i < n; i++) { float v = o[i] * g; dcx += (v - dcx) * dck; v -= dcx; if (lim) { float a = fabsf(v); if (a > x[7]) x[7] += (a - x[7]) * 0.05f; else x[7] += (a - x[7]) * 0.00002f; v *= x[7] > 1 ? 1 / x[7] : 1; v = 1.4f * sat(v * 0.72f); } o[i] = v; }
  }
};

// level match between the types: the page sends measured values at start
float LV[NTYPES] = {1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1};

struct Voice {
  Slot s1, s2;
  float a, b, lg, lk;   // filter state, last coefficients
  float e; int st;      // amp envelope
  float l1, l2, pl, pr;
};
alignas(16) char VM[sizeof(Voice) * NV];
Voice* V = (Voice*)VM;

const int NP = 32;
float P[NV][NP];        // one row of controls per voice, written by the page before each render
float OL[MAXN * 8], OR_[MAXN * 8], ENV[NV];

}  // namespace DNK
using namespace DNK;

extern "C" {
EXPORT(init) void init(float sr) {
  SR = sr; NOTE_FIX = 12 * log2f(47872.34f / sr);
  for (int i = 0; i <= 1024; i++) ST[i] = sinf(PI2 * i / 1024);
  for (int v = 0; v < NV; v++) { new (&V[v]) Voice(); V[v].s1.init(); V[v].s2.init(); memset(V[v].s1.ap, 0, sizeof(V[v].s1.ap)); memset(V[v].s2.ap, 0, sizeof(V[v].s2.ap)); V[v].a = V[v].b = V[v].e = V[v].l1 = V[v].l2 = 0; V[v].lg = 0.1f; V[v].lk = 1; V[v].st = 0; V[v].pl = V[v].pr = 0.7f; }
}
EXPORT(params) float* params() { return &P[0][0]; }
EXPORT(outL) float* outL() { return OL; }
EXPORT(outR) float* outR() { return OR_; }
EXPORT(envs) float* envs() { return ENV; }
EXPORT(level) void level(int t, float g) { if (t >= 0 && t < NTYPES) LV[t] = g; }
EXPORT(clearOut) void clearOut(int n) { for (int i = 0; i < n; i++) OL[i] = OR_[i] = 0; }
// 1 = attack (from where it is), 3 = release, 0 = off now
EXPORT(gate) void gate(int v, int st) { V[v].st = st; if (!st) { V[v].e = 0; V[v].a = V[v].b = 0; ENV[v] = 0; } }
// a voice that was silent starts clean
EXPORT(fresh) void fresh(int v) { V[v].e = 0; V[v].a = V[v].b = 0; V[v].l1 = V[v].l2 = 0; V[v].s1.clear(); V[v].s2.clear(); memset(V[v].s2.ap, 0, sizeof(V[v].s2.ap)); V[v].s1.mo.Reset(); V[v].s2.mo.Reset(); V[v].lg = -1; }

/* P: 0 type1, 1 note1, 2-4 wave timbre shape, 5 level1, 6 type2, 7 note2, 8-10, 11 level2, 12 filter mode (0 LP 1 BP 2 HP),
   13 cutoff Hz, 14 resonance, 15 drive, 16 trig (consumed), 17 accent, 18 attack k, 19 decay k, 20 sustain, 21 release k, 22 gain, 23 left, 24 right,
   25 gate-only VCA (the envelope is a plain on/off) */
EXPORT(render) int render(int vi, int n, int at) {
  Voice& v = V[vi]; float* p = P[vi]; float A[24], B[24]; int t1 = (int)p[0], t2 = (int)p[6]; bool tr = p[16] > 0; p[16] = 0;
  bool proc = t2 >= CROSS;
  if (p[5] > 0.0005f || v.l1 > 0.0005f || proc) v.s1.render(t1, p[1], p[2], p[3], p[4], tr, p[17], 0, A, n); else for (int i = 0; i < n; i++) A[i] = 0;
  float g1 = LV[t1]; for (int i = 0; i < n; i++) A[i] *= g1;
  if (p[11] > 0.0005f || v.l2 > 0.0005f) v.s2.render(t2, p[7], p[8], p[9], p[10], tr, p[17], A, B, n); else for (int i = 0; i < n; i++) B[i] = 0;
  float g2 = LV[t2]; for (int i = 0; i < n; i++) B[i] *= g2;
  // SEM-type two-pole state variable filter. Damping falls to just under zero at full resonance; the squared term is the
  // circuit's own limiting, so it sings at a fixed level instead of growing
  float fc = cl(p[13] / SR, 0.0003f, 0.46f), g = tanf(PI2 * 0.5f * fc), r = cl(p[14], 0, 1), k = 2 * (1 - r) * (1 - 0.35f * r) - 0.03f * r * r * r * r;
  if (v.lg < 0) { v.lg = g; v.lk = k; v.l1 = p[5]; v.l2 = p[11]; v.pl = p[23]; v.pr = p[24]; }
  float in = 1.0f / n, dg = (g - v.lg) * in, dk = (k - v.lk) * in, d1 = (p[5] - v.l1) * in, d2 = (p[11] - v.l2) * in, dl = (p[23] - v.pl) * in, dr = (p[24] - v.pr) * in;
  int m = (int)p[12]; float drv = p[15], a = v.a, b = v.b, e = v.e, gn = p[22], dc = 1 / drv; int st = v.st;
  for (int i = 0; i < n; i++) {
    v.lg += dg; v.lk += dk; v.l1 += d1; v.l2 += d2; v.pl += dl; v.pr += dr;
    float x = A[i] * v.l1 + B[i] * v.l2; x = 1.6f * sat(x * drv * 0.625f) * (0.35f + 0.65f * dc);
    float G = v.lg, K = v.lk + 0.055f * a * a;
    float h = (x - (K + G) * a - b) / (1 + G * (G + K)), bp = G * h + a, lp = G * bp + b; a = G * h + bp; b = G * bp + lp;
    float y = m == 0 ? lp : m == 1 ? bp * (0.6f + 0.4f * (K < 1 ? K : 1)) : h;
    if (st == 1) { e += (1.25f - e) * p[18]; if (e >= 1) { e = 1; st = 2; } }
    else if (st == 2) e += (p[20] - e) * p[19];
    else if (st == 3) { e -= (e + 0.0004f) * p[21]; if (e < 0) { e = 0; st = 0; } }
    y *= e * gn; OL[at + i] += y * v.pl; OR_[at + i] += y * v.pr;
  }
  if (!(a == a) || !(b == b) || fabsf(a) > 1e4f) a = b = 0;
  v.a = z0(a); v.b = z0(b); v.e = e; v.st = st; ENV[vi] = e; return st;
}
// one slot on its own, no filter or envelope: for tests and for the panel's wave picture
EXPORT(probe) void probe(int t, float note, float w, float ti, float s, int trig, int n) {
  float A[24]; Slot& q = V[0].s1; for (int at = 0; at < n; at += 12) { int m = n - at < 12 ? n - at : 12; q.render(t, note, w, ti, s, trig && at == 0, 0.8f, A, A, m); for (int i = 0; i < m; i++) OL[at + i] = A[i] * LV[t]; }
}
}
