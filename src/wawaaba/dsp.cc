// WAW-64 (Wawa Aba): the oscillators, spectrum, filters and amp, compiled to WebAssembly. All of it is written for this machine.
// Envelope 2, the drawn envelope, LFOs, matrix, sequencer and effects are JavaScript in dev/wawaaba.html, which also makes the tables.
// Build with build.sh. The page carries the result as base64.
//
// A table is 2 to 64 frames of up to 1,023 partials. build() turns them into band-limited copies, two per octave; an oscillator plays the
// brightest copy whose top partial stays under Nyquist at the fastest speed the warp reads the table at.
#include <math.h>
#include <stdint.h>
#include <string.h>

#define EXPORT(n) __attribute__((export_name(#n))) extern "C"

typedef float f4 __attribute__((vector_size(16), aligned(4)));

namespace {
const int NV = 8, NU = 7, MAXN = 16, NP = 80, MAXF = 64, NH = 1024, NSLOT = 4, NLEV = 20;
const float PI = 3.14159265f, TAU = 6.283185307f;
float SR = 48000;
int LEAN = 0;

uint32_t rs = 0x1234567;
inline float rnd() { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (float)(int32_t)rs * 4.6566129e-10f; }
inline float cl(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
inline float sat(float x) { if (x > 3) return 1; if (x < -3) return -1; float q = x * x; return x * (27 + q) / (27 + 9 * q); }
inline float z0(float v) { return fabsf(v) < 1e-15f ? 0 : v; }   // WebAssembly has no flush-to-zero: tiny values cost ten times the CPU
inline float fr(float p) { return p - floorf(p); }
inline float smooth(float x) { return x * x * (3 - 2 * x); }
float ST[1026];
inline float sn(float p) { p = fr(p) * 1024; int i = (int)p; return ST[i] + (ST[i + 1] - ST[i]) * (p - i); }

/* ---------- tables ---------- */
struct Lev { int h, S, lg, off; };
Lev LV[NLEV]; int nLev = 0, frameLen = 0;      // the same layout for every table: frameLen floats for one frame over all copies
const int TABN = 1840128;                      // floats a full table takes (checked in init)
struct Tab { int F; float ratio; float d[TABN]; float pr[MAXF * NH * 2]; };
Tab T[NSLOT];
int cur[2] = { 0, 1 }, old[2] = { -1, -1 }; float xf[2] = { 1, 1 };

// inverse real FFT: partials (c cos + s sin) for k < h into N samples
float TWc[2049], TWs[2049], zr[2048], zi[2048];
void irfft(const float* cs, int h, int N, float* out) {
  int M = N / 2, st = 4096 / N, lg = 0; while ((1 << lg) < M) lg++;
  static uint16_t rev[2048]; static int revM = 0;
  if (revM != M) { revM = M; for (int i = 0; i < M; i++) { int r = 0; for (int b = 0; b < lg; b++) if (i >> b & 1) r |= 1 << (lg - 1 - b); rev[i] = r; } }
  for (int k = 0; k < M; k++) {
    int j = (M - k) & (M - 1); float a = 0, b = 0, c = 0, d = 0;
    if (k && k <= h) { a = cs[2 * k] * 0.5f; b = -cs[2 * k + 1] * 0.5f; }
    if (j && k && j <= h) { c = cs[2 * j] * 0.5f; d = cs[2 * j + 1] * 0.5f; }   // the conjugate of X[M - k]
    float er = a + c, ei = b + d, dr = a - c, di = b - d, wc = TWc[k * st], ws = TWs[k * st];
    float orr = dr * wc - di * ws, oi = dr * ws + di * wc; int r = rev[k];
    zr[r] = er - oi; zi[r] = ei + orr;
  }
  for (int i = 0; i < M; i += 2) { float a = zr[i + 1], b = zi[i + 1]; zr[i + 1] = zr[i] - a; zi[i + 1] = zi[i] - b; zr[i] += a; zi[i] += b; }
  for (int l = 4; l <= M; l <<= 1) {
    int hl = l / 2, ts = 4096 / l; static float wr[1024], wi[1024]; for (int k = 0; k < hl; k++) { wr[k] = TWc[k * ts]; wi[k] = TWs[k * ts]; }
    for (int i = 0; i < M; i += l) { float *ar = zr + i, *ai = zi + i, *br = ar + hl, *bi = ai + hl;
      if (hl >= 4) for (int k = 0; k < hl; k += 4) {
        f4 R = *(f4*)(br + k), I = *(f4*)(bi + k), W = *(f4*)(wr + k), V = *(f4*)(wi + k), x = R * W - I * V, y = R * V + I * W, p = *(f4*)(ar + k), q = *(f4*)(ai + k);
        *(f4*)(br + k) = p - x; *(f4*)(bi + k) = q - y; *(f4*)(ar + k) = p + x; *(f4*)(ai + k) = q + y; }
      else for (int k = 0; k < hl; k++) { float x = br[k] * wr[k] - bi[k] * wi[k], y = br[k] * wi[k] + bi[k] * wr[k]; br[k] = ar[k] - x; bi[k] = ai[k] - y; ar[k] += x; ai[k] += y; }
    }
  }
  for (int i = 0; i < M; i++) { out[2 * i] = zr[i]; out[2 * i + 1] = zi[i]; }
}
// every frame has one sample before it and three after, so a read never needs to wrap
inline void guard(float* p, int S) { p[-1] = p[S - 1]; p[S] = p[0]; p[S + 1] = p[1]; p[S + 2] = p[2]; }

/* ---------- reading: 4-point Hermite between samples, linear between two frames ---------- */
const f4 K0 = { 0, 1, 0, 0 }, K1 = { -.5f, 0, .5f, 0 }, K2 = { 1, -2.5f, 2, -.5f }, K3 = { -.5f, 1.5f, -1.5f, .5f };
inline float rd(const float* a, const float* b, float x, int i, float u) {
  f4 A = *(const f4*)(a + i - 1), B = *(const f4*)(b + i - 1), V = A + (B - A) * x, y = V * (((K3 * u + K2) * u + K1) * u + K0);
  return y[0] + y[1] + y[2] + y[3];
}

struct Copy { uint32_t ph, mp; int lv, A, B; float sx, inc, po, gl, gr, fb, sh, sht; int shc; bool z; };
struct Spec { float b[2][2][2052]; int now; float x, pos[2], a, bb; int ty, h; bool ok; };
struct Filt { float s[2][8]; float g, r, d, sh; int ty; int wi; };
const int CB = 8192; float comb[NV][2][2][CB];

struct Voice {
  Copy c[2][NU]; uint32_t mph[2]; float ma[2], mb[2], sa, l[2], ll[2];
  uint32_t sp, np; float nh, nl, ls, ln, cn, ts; Spec sx[2]; Filt f[2];
  int st; float e, w, s0, amp, pl, pr, dcl, dcr, lastL, lastR; bool jump, first; int os;
  float ha[2][2][6], hb[2][2][6];   // decimator: per side, last input and output of each all-pass
};
Voice V[NV];
float P[NV][NP], OL[128], OR_[128], ENV[NV], VIEW[2048];

enum { AMP, PANL, PANR, UC, UM, UA, UW, UB, SN, SL, STN, SD, NL, NC, NM, RT, AT, AC, DT, DC, SU, RT_, RC, O1 = 24, O2 = 40, F1 = 56, F2 = 64 };
enum { NOTE, LVL, POS, WT, WA, WB, ST_, SA, SB, STEP, EDGE, RATIO };
enum { FT, CUT, RES, DRV, SHP };
enum { WOFF, WFM, WCROSS, WPULSE, WSYNC, WBEND, WFOLD, WMIRROR, WCRUSH, WRING };
enum { UCLASSIC, ULOCK, USHIM, USPREAD, UFOURTH, UFIFTH, UOCT };

inline float hzOf(float note) { return 440.0f * exp2f((note - 69) / 12); }

// how much faster than the note the warp reads the table at its fastest: that picks the copy that cannot alias
float speed(int t, float a, float b, float r) {
  switch (t) {
    case WFM: return 1 + TAU * a * a * 1.2f * r;
    case WCROSS: return 1 + 14 * a * a * r + 2 * b;
    case WPULSE: return (1 / (1 - .97f * a)) * (1 + 1.2f * fabsf(2 * b - 1));
    case WSYNC: return 1 + 7 * a;
    case WBEND: { float k = .5f + .47f * (2 * a - 1), m = k < .5f ? k : 1 - k; return .5f / m; }
    case WFOLD: return 1 + 5 * a * a + a;
    case WMIRROR: { float c = .05f + .9f * b, m = c < .5f ? c : 1 - c; return 1 / m; }
    case WRING: return 1 + a * r;
    default: return 1;
  }
}
int pickLev(float cyc, float nyq) {   // cyc = table cycles per second at the fastest
  for (int i = 0; i < nLev; i++) if (LV[i].h * cyc <= nyq) return i;
  return nLev - 1;
}
inline const float* fptr(const Tab& t, const Lev& L, int f) { return t.d + L.off / MAXF * t.F + f * (L.S + 4) + 1; }   // L.off counts 64 frames; a shorter table is packed, so its floats are one piece

/* ---------- spectrum: a voice's own frame, made from the table's partials ---------- */
float LG2[NH];
inline float ex2(float x) { return x < -40 ? 0 : exp2f(x); }
const float VOW[5][3] = { { 730, 1090, 2440 }, { 530, 1840, 2480 }, { 270, 2290, 3010 }, { 570, 840, 2410 }, { 300, 870, 2240 } }, VG[3] = { 1, .6f, .3f };
void specFrame(const Tab& t, int ty, float pos, float a, float b, float cyc, int h, float* out) {
  static float cs[NH * 2], mg[NH]; int F = t.F; float fp = cl(pos, 0, 1) * (F - 1); int i = (int)fp; if (i > F - 2) i = F - 2; float x = fp - i;
  const float *p = t.pr + i * NH * 2, *q = p + NH * 2; if (h > 1023) h = 1023; if (h < 1) h = 1;
  float in = 0, ou = 0; bool nm = false; int hs = ty == 6 || ty == 7 ? 1023 : h;
  for (int k = 0; k < 2 * hs + 2; k++) cs[k] = p[k] + (q[k] - p[k]) * x;
  cs[0] = cs[1] = 0; for (int k = 1; k <= h; k++) in += cs[2 * k] * cs[2 * k] + cs[2 * k + 1] * cs[2 * k + 1];
  switch (ty) {
    case 1: case 2: { float c = a * 9, sl = 3 + b * b * 40; if (ty == 2) c = 9.99f * a; for (int k = 1; k <= h; k++) { float o = ty == 1 ? c - LG2[k] : LG2[k] - c, g = o > 0 ? ex2(-o * sl) : 1; cs[2 * k] *= g; cs[2 * k + 1] *= g; } break; }
    case 3: { float c = a * 9, w = .15f + (1 - b) * 3; for (int k = 1; k <= h; k++) { float o = (LG2[k] - c) / w, g = ex2(-o * o * 2); cs[2 * k] *= g; cs[2 * k + 1] *= g; } nm = true; break; }
    case 4: { float per = 2 + a * 14; for (int k = 1; k <= h; k++) { float g = 1 - b * (.5f - .5f * sn((k - 1) / per + .25f)); cs[2 * k] *= g; cs[2 * k + 1] *= g; } nm = true; break; }
    case 5: { float o = cl(2 - 2 * a, 0, 1), e = cl(2 * a, 0, 1), tl = (b - .5f) * 2; for (int k = 1; k <= h; k++) { float g = (k & 1 ? o : e) * ex2(tl * (LG2[k] - 3) * .8f); if (k == 1) g = g < .15f ? .15f : g; cs[2 * k] *= g; cs[2 * k + 1] *= g; } nm = true; break; }
    case 6: { // Stretch: partial k moves to k^(1 + s), shared between the two harmonics it falls between
      static float o[NH * 2]; memset(o, 0, (h + 2) * 8); float s = a * .9f, st = 1 + b * 15;
      for (int k = 1; k < 1023; k++) { float d = k <= st ? k : st * ex2((LG2[k] - log2f(st)) * (1 + s)); int j = (int)d; if (j > h) break; float u = d - j, m0 = sqrtf(1 - u), m1 = sqrtf(u); o[2 * j] += cs[2 * k] * m0; o[2 * j + 1] += cs[2 * k + 1] * m0; if (j < h) { o[2 * j + 2] += cs[2 * k] * m1; o[2 * j + 3] += cs[2 * k + 1] * m1; } }
      memcpy(cs + 2, o + 2, h * 8); nm = true; break; }
    case 7: { // Smear: magnitudes leak into their neighbours, phases drift apart
      float m = 0, c = .985f * sqrtf(a); for (int k = 1; k <= 1023; k++) { float y = sqrtf(cs[2 * k] * cs[2 * k] + cs[2 * k + 1] * cs[2 * k + 1]); m = y > m ? y : y + (m - y) * c; mg[k] = m; }
      uint32_t r = 77777; for (int k = 1; k <= h; k++) { r = r * 1664525u + 1013904223u; float y = sqrtf(cs[2 * k] * cs[2 * k] + cs[2 * k + 1] * cs[2 * k + 1]), n = y + (mg[k] - y) * a, u = (r >> 8) * 5.96e-8f, C, S; if (y > 1e-9f) { C = cs[2 * k] / y; S = cs[2 * k + 1] / y; } else { C = 0; S = 1; } float w = k == 1 ? 0 : b * (u - .5f), wc = sn(w + .25f), ws = sn(w); cs[2 * k] = n * (C * wc - S * ws); cs[2 * k + 1] = n * (C * ws + S * wc); }
      nm = true; break; }
    case 8: { float v = a * 4; int j = (int)v; if (j > 3) j = 3; v -= j; float F_[3]; for (int m = 0; m < 3; m++) F_[m] = log2f(VOW[j][m]) + (log2f(VOW[j + 1][m]) - log2f(VOW[j][m])) * v; float l0 = log2f(cyc), w = 14; 
      for (int k = 1; k <= h; k++) { float o = LG2[k] + l0, g = .02f; for (int m = 0; m < 3; m++) { float d = o - F_[m]; g += VG[m] * ex2(-d * d * w); } g = 1 + (g * 2.2f - 1) * b; cs[2 * k] *= g; cs[2 * k + 1] *= g; } nm = true; break; }
    case 9: { uint32_t r = 1 + (uint32_t)(b * 31.99f) * 7919u; for (int k = 1; k <= h; k++) { r = r * 1664525u + 1013904223u; float u = (r >> 8) * 5.96e-8f, g = 1 - a * (1 - u * u * 2.2f); if (g < 0) g = 0; cs[2 * k] *= g; cs[2 * k + 1] *= g; } nm = true; break; }
  }
  if (nm) { for (int k = 1; k <= h; k++) ou += cs[2 * k] * cs[2 * k] + cs[2 * k + 1] * cs[2 * k + 1]; float g = cl(sqrtf(in / (ou + 1e-12f)), .1f, 4); for (int k = 2; k < 2 * h + 2; k++) cs[k] *= g; }
  irfft(cs, h, 2048, out); guard(out, 2048);
}

/* ---------- one oscillator: up to seven copies of it, added into L and R ---------- */
float TI[2][NU], TP[2][NU], TGL[2][NU], TGR[2][NU];   // where every copy is heading in this block: speed, position, gains
const int MB = MAXN * 2 + 4;
// sin(2 pi p), written so that whole loops of it turn into SIMD
inline float vs(float p) { float x = p - floorf(p + .5f), a = fabsf(x), z = .25f - fabsf(a - .25f), q = z * z, y = z * (6.28318531f + q * (-41.341702f + q * (81.605249f + q * (-76.70586f + q * 42.0587f)))); return x < 0 ? -y : y; }
// where one copy reads from in this block: the table's band-limited copy, a second one while the pitch moves to another copy, or the voice's own spectrum frames
struct Src { const float *p, *p0; int s, s0, S, S0; bool two, one; const float *a, *b; float ma[MB]; int fa[MB], fb[MB]; float x[MB]; };
inline float rq(const float* p, int s, int S, int fa, int fb, float x, float q) { float z = q * S; int i = (int)z; float u = z - i; i &= S - 1; return rd(p + fa * s, p + fb * s, x, i, u); }
inline float at(const Src& k, int j, float q) {
  if (k.one) { float z = q * 2048; int i = (int)z; float u = z - i; i &= 2047; return rd(k.a, k.b, k.x[j], i, u); }
  float y = rq(k.p, k.s, k.S, k.fa[j], k.fb[j], k.x[j], q); if (k.two) { float y0 = rq(k.p0, k.s0, k.S0, k.fa[j], k.fb[j], k.x[j], q); y = y0 + (y - y0) * k.ma[j]; } return y;
}
// a whole block of reads; the common case (one place in the table all block long) keeps everything in registers
void ats(const Src& k, int N, const float* q, float* y) {
  if (k.one) { const float *a = k.a, *b = k.b; for (int j = 0; j < N; j++) { float z = q[j] * 2048; int i = (int)z; float u = z - i; y[j] = rd(a, b, k.x[j], i & 2047, u); } return; }
  auto go = [&](const float* p, int s, int S, float* o) { const float fS = S; const int m = S - 1;
    bool same = true; for (int j = 1; j < N; j++) same &= k.fa[j] == k.fa[0] && k.fb[j] == k.fb[0];
    if (same) { const float *a = p + k.fa[0] * s, *b = p + k.fb[0] * s; const float x = k.x[0]; bool st = x == k.x[N - 1] && x == k.x[N >> 1];
      if (st && (x == 0 || x == 1)) { if (x == 1) a = b; for (int j = 0; j < N; j++) { float z = q[j] * fS; int i = (int)z; float u = z - i; f4 V = *(const f4*)(a + (i & m) - 1), h = V * (((K3 * u + K2) * u + K1) * u + K0); o[j] = h[0] + h[1] + h[2] + h[3]; } }
      else for (int j = 0; j < N; j++) { float z = q[j] * fS; int i = (int)z; float u = z - i; o[j] = rd(a, b, k.x[j], i & m, u); } }
    else for (int j = 0; j < N; j++) o[j] = rq(p, s, S, k.fa[j], k.fb[j], k.x[j], q[j]); };
  go(k.p, k.s, k.S, y); if (k.two) { float y0[MB]; go(k.p0, k.s0, k.S0, y0); for (int j = 0; j < N; j++) y[j] = y0[j] + (y[j] - y0[j]) * k.ma[j]; }
}
void copies(int W, Voice& v, int o, const Tab& t, const float* p, int N, float osr, float* L, float* R, const float* M, int nc, bool adv, bool spec) {
  const float A1 = p[WA], B1 = p[WB], r = p[RATIO], A0 = adv ? v.ma[o] : A1, B0 = adv ? v.mb[o] : B1, in = 1.0f / N;
  float nyq = SR * .5f, spd = speed(W, A0 > A1 ? A0 : A1, B1, r); if (W == WBEND) { float s0 = speed(W, A0, B1, r); if (s0 > spd) spd = s0; }
  const int F = t.F, step = (int)p[STEP]; const float fm1 = F - 1, xs = step == 2 ? 1 : 1000 / osr;
  Spec& S = v.sx[o]; static Src K; float a[MB], b[MB], q0[MB], q[MB], y[MB], w[MB];
  for (int j = 0; j < N; j++) { a[j] = A0 + (A1 - A0) * in * (j + 1); b[j] = B0 + (B1 - B0) * in * (j + 1); }
  for (int k = 0; k < nc; k++) {
    Copy& c = v.c[o][k]; const float i1 = TI[o][k], p1 = TP[o][k] * fm1;
    int want = pickLev((i1 > c.inc ? i1 : c.inc) * osr * spd, nyq), was = c.lv < 0 ? want : c.lv; const Lev &L1 = LV[want], &L0 = LV[was];
    K.p = fptr(t, L1, 0); K.p0 = fptr(t, L0, 0); K.s = L1.S + 4; K.s0 = L0.S + 4; K.S = L1.S; K.S0 = L0.S; K.two = want != was && !spec; K.one = spec;
    if (K.two) for (int j = 0; j < N; j++) K.ma[j] = in * (j + 1);
    // position
    int fa = c.A, fb = c.B; float x = c.sx;
    if (spec) { int u = k * 2 >= nc && nc > 1 && TP[o][0] != TP[o][nc - 1]; K.a = S.b[u][S.now ^ 1] + 1; K.b = S.b[u][S.now] + 1; const float d = 1 / (osr / SR * (LEAN ? 1024 : 256)); for (int j = 0; j < N; j++) { float m = S.x + d * (j + 1); K.x[j] = m > 1 ? 1 : m; } }
    else if (step) { const float dp = (p1 - c.po) * in; for (int j = 0; j < N; j++) { if (x >= 1) { int n = (int)(c.po + dp * (j + 1) + .5f); if (n != fb) { fa = fb; fb = n; x = 0; } } x += xs; if (x > 1) x = 1; K.fa[j] = fa; K.fb[j] = fb; K.x[j] = x; } }
    else { const float dp = (p1 - c.po) * in; for (int j = 0; j < N; j++) { float z = c.po + dp * (j + 1); int f = (int)z; f = f > F - 2 ? F - 2 : f; f = f < 0 ? 0 : f; K.fa[j] = f; K.fb[j] = f + 1; K.x[j] = z - f; } }
    // phase
    uint32_t ph = c.ph, inc = (uint32_t)(int64_t)(c.inc * 4294967296.0f); const int32_t di = (int32_t)((i1 - c.inc) * in * 4294967296.0f);
    if ((W == WOFF || W == WFOLD || W == WRING) && !spec && !K.two) {   // straight from the integer phase: exact, and the cheapest
      const int sh = 32 - L1.lg, lg = L1.lg; for (int j = 0; j < N; j++) { inc += di; ph += inc; y[j] = rd(K.p + K.fa[j] * K.s, K.p + K.fb[j] * K.s, K.x[j], ph >> sh, (float)(ph << lg) * 2.3283064e-10f); }
    } else {
      for (int j = 0; j < N; j++) { inc += di; ph += inc; q0[j] = (float)(int)(ph >> 8) * 5.9604645e-8f; }   // 24 bits: always under 1
      const float ic = (c.inc + i1) * .5f;
      switch (W) {
        case WFM: { const float im = ic * r; const float m0 = c.mp * 2.3283064e-10f; for (int j = 0; j < N; j++) { float z = q0[j] + a[j] * a[j] * 1.2f * vs(m0 + im * (j + 1)); q[j] = z - floorf(z); } c.mp += adv ? (uint32_t)(int64_t)((double)im * N * 4294967296.0) : 0; ats(K, N, q, y); break; }
        case WCROSS: if (B0 > .002f || B1 > .002f) { float f = c.fb; for (int j = 0; j < N; j++) { y[j] = at(K, j, fr(q0[j] + a[j] * a[j] * 1.6f * M[j] + b[j] * .3f * f)); f = .5f * (f + y[j]); } if (adv) c.fb = z0(f); }
          else { for (int j = 0; j < N; j++) { float z = q0[j] + a[j] * a[j] * 1.6f * M[j]; q[j] = z - floorf(z); } ats(K, N, q, y); } break;
        case WPULSE: for (int j = 0; j < N; j++) { float z = q0[j] / (1 - .97f * a[j]); z = z > 1 ? 1 : z; z += (b[j] - .5f) * 1.2f * z * (1 - z); q[j] = z >= .9999999f || z < 0 ? 0 : z; } ats(K, N, q, y); break;
        case WSYNC: { const float k6 = 1 / (ic * 6); for (int j = 0; j < N; j++) { float z = q0[j] * (1 + 7 * a[j]); q[j] = z - floorf(z); }
          ats(K, N, q, y); for (int j = 0; j < N; j++) { float e = q0[j] * k6; if (e < 1) { float rr = 1 + 7 * a[j], y0 = at(K, j, fr(q0[j] * rr + rr)); y[j] = y0 + (y[j] - y0) * smooth(e); } }   // the reset is spread over six samples
          if (B0 > .002f || B1 > .002f) for (int j = 0; j < N; j++) { float s = b[j] > .001f ? b[j] : .001f, e = (1 - q0[j]) / (s * .9f), f = q0[j] / (s * .12f); e = e > 1 ? 1 : e; f = f > 1 ? 1 : f; y[j] *= smooth(e) * smooth(f); } break; }
        case WBEND: for (int j = 0; j < N; j++) { float kn = .5f + .47f * (2 * a[j] - 1), z = q0[j] + b[j]; z -= floorf(z); float lo = .5f * z / kn, hi = .5f + .5f * (z - kn) / (1 - kn); z = (z < kn ? lo : hi) - b[j] + 1; q[j] = z - floorf(z); } ats(K, N, q, y); break;
        case WMIRROR: for (int j = 0; j < N; j++) { float cn = .05f + .9f * b[j], z = q0[j] < cn ? q0[j] / cn : (1 - q0[j]) / (1 - cn); q[j] = z - floorf(z); } ats(K, N, q, y);
          if (A0 < .999f || A1 < .999f) { ats(K, N, q0, w); for (int j = 0; j < N; j++) y[j] = w[j] + (y[j] - w[j]) * a[j]; } break;
        case WCRUSH: if (A0 < .01f && A1 < .01f) memcpy(q, q0, sizeof(q)); else { float n0 = exp2f(7 - 5.4f * A0), n1 = exp2f(7 - 5.4f * A1); for (int j = 0; j < N; j++) { float n = n0 + (n1 - n0) * in * (j + 1); q[j] = floorf(q0[j] * n) / n; } } ats(K, N, q, y);
          if (B1 > .01f) { const float l = exp2f(7.5f * (1 - B1) + .6f), il = 1 / l; for (int j = 0; j < N; j++) y[j] = floorf(y[j] * l + .5f) * il; } break;
        default: ats(K, N, q0, y);
      }
    }
    if (W == WFOLD) for (int j = 0; j < N; j++) { float g = 1 + 7 * a[j] * a[j], bi = (b[j] - .5f) * 2, f = (vs(.25f * (y[j] * g * 1.6f + bi)) - vs(.25f * bi)) * .75f, m = a[j] < .1f ? a[j] * 10 : 1; y[j] += (f - y[j]) * m; }
    else if (W == WRING) for (int j = 0; j < N; j++) y[j] *= 1 - a[j] + a[j] * 2.6f * M[j];
    const float g0 = c.gl, h0 = c.gr, dg = (TGL[o][k] - g0) * in, dh = (TGR[o][k] - h0) * in;
    for (int j = 0; j < N; j++) { L[j] += y[j] * (g0 + dg * (j + 1)); R[j] += y[j] * (h0 + dh * (j + 1)); }
    if (adv) { c.ph = ph; c.inc = i1; c.po = p1; c.gl = TGL[o][k]; c.gr = TGR[o][k]; c.lv = want; c.A = fa; c.B = fb; c.sx = x; if (!step && !spec) { c.A = K.fa[N - 1]; c.B = c.A; c.sx = 1; } }
  }
}
void osc(int vi, int o, int n, int N, float osr, float* L, float* R) {
  Voice& v = V[vi]; const float *G = P[vi], *p = G + (o ? O2 : O1), *op = G + (o ? O1 : O2);
  Tab& t = T[cur[o]]; int nc = (int)G[UC], um = (int)G[UM], W = (int)p[WT]; nc = nc < 1 ? 1 : nc > NU ? NU : nc; if (LEAN && nc > 3) nc = 3;
  const float ua = G[UA], hz = hzOf(p[NOTE]) * t.ratio; float g2 = 0, w[NU], top = 0;
  for (int k = 0; k < nc; k++) {
    Copy& c = v.c[o][k]; float u = nc > 1 ? 2.0f * k / (nc - 1) - 1 : 0, ct = 0, st = 0, ps = p[POS], g = fabsf(u) < .01f || (nc % 2 == 0 && k == nc / 2) ? 1 : G[UB];
    if (um == USHIM) { if (--c.shc <= 0) { c.sht = rnd(); c.shc = (int)((.08f + .25f * (rnd() * .5f + .5f)) * SR / 16); } c.sh += (c.sht - c.sh) * (16 / (SR * .09f)); ct = nc > 1 ? c.sh * ua * ua * 120 + u * ua * 5 : 0; }
    else if (um == USPREAD) { ps += u * ua * .5f; ct = u * ua * 9; }
    else if (um >= UFOURTH) { if (k & 1) st = um == UFOURTH ? 5 : um == UFIFTH ? 7 : -12; if (nc == 2) g = k ? G[UB] : 1; ct = u * ua * ua * 60; }
    else ct = u * ua * ua * 120;
    if (p[EDGE] > .5f) { ps = fabsf(ps); ps = fmodf(ps, 2); if (ps > 1) ps = 2 - ps; } else ps = cl(ps, 0, 1);
    float f = hz * (ct || st ? exp2f((st + ct * .01f) / 12) : 1), pan = cl(u * G[UW], -1, 1), an = (pan + 1) * .25f * PI;
    if (nc == 1) an = .25f * PI;
    w[k] = g; g2 += g * g; TI[o][k] = cl(f / osr, 1e-7f, .45f); TP[o][k] = ps; TGL[o][k] = cosf(an) * 1.41421356f * g; TGR[o][k] = sinf(an) * 1.41421356f * g; if (f > top) top = f;
  }
  const float lv = p[LVL] / sqrtf(g2); for (int k = 0; k < nc; k++) { TGL[o][k] *= lv; TGR[o][k] *= lv; }
  for (int k = 0; k < NU; k++) { Copy& c = v.c[o][k]; if (c.z || v.first) { c.z = false; if (k < nc) { c.inc = TI[o][k]; c.po = TP[o][k] * (t.F - 1); c.gl = v.first ? TGL[o][k] : 0; c.gr = v.first ? TGR[o][k] : 0; c.lv = -1; c.A = c.B = (int)(c.po + .5f); c.sx = 1; } } if (k >= nc) c.z = true; }
  if (v.first) { v.ma[o] = p[WA]; v.mb[o] = p[WB]; }
  bool quiet = p[LVL] < .0005f; if (quiet) { bool still = true; for (int k = 0; k < nc; k++) if (fabsf(v.c[o][k].gl) + fabsf(v.c[o][k].gr) > 1e-5f) still = false; if (still) { for (int k = 0; k < nc; k++) { Copy& c = v.c[o][k]; c.ph += (uint32_t)(int64_t)(TI[o][k] * N * 4294967296.0f); c.inc = TI[o][k]; c.po = TP[o][k] * (t.F - 1); } return; } }
  float M[MAXN * 2]; if (W == WCROSS || W == WRING) {   // the other oscillator's table, plain, as the modulator
    const Tab& u = T[cur[o ^ 1]]; float f = hzOf(op[NOTE]) * u.ratio * (W == WRING ? p[RATIO] : 1), inc = f / osr, fp = cl(op[POS], 0, 1) * (u.F - 1); int i = (int)fp; if (i > u.F - 2) i = u.F - 2;
    if (W == WRING) inc = f / osr; int l = pickLev(f, W == WCROSS ? (f * 8 > 5000 ? 5000 : f * 8) : SR * .25f); const Lev& Z = LV[l]; const float *a = fptr(u, Z, i), *b = fptr(u, Z, i + 1);
    if (v.first) v.mph[o] = 0; for (int j = 0; j < N; j++) { v.mph[o] += (uint32_t)(int64_t)(inc * 4294967296.0f); M[j] = rd(a, b, fp - i, v.mph[o] >> (32 - Z.lg), (float)(v.mph[o] << Z.lg) * 2.3283064e-10f); }
  }
  bool spec = p[ST_] > .5f; Spec& S = v.sx[o];
  if (spec) {
    int ty = (int)p[ST_], h = (int)(SR * .5f / (top * speed(W, p[WA], p[WB], p[RATIO]))); h = h > 1023 ? 1023 : h < 1 ? 1 : h; float ps[2] = { TP[o][0], TP[o][nc - 1] }; bool sp2 = nc > 1 && ps[0] != ps[1], fresh = !S.ok || v.first || S.ty != ty;
    if (!fresh) { S.x += (S.x < 1 ? n / (LEAN ? 1024.0f : 256.0f) : 0); }
    if (fresh || (S.x >= 1 && (fabsf(ps[0] - S.pos[0]) > .0008f || fabsf(ps[1] - S.pos[1]) > .0008f || fabsf(p[SA] - S.a) > .0008f || fabsf(p[SB] - S.bb) > .0008f || h < S.h || h > S.h * 1.3f))) {
      S.now ^= 1; for (int i = 0; i < (sp2 ? 2 : 1); i++) { specFrame(t, ty, ps[i], p[SA], p[SB], top, h, S.b[i][S.now] + 1); if (fresh) memcpy(S.b[i][S.now ^ 1], S.b[i][S.now], sizeof(S.b[0][0])); }
      S.x = fresh ? 1 : 0; S.pos[0] = ps[0]; S.pos[1] = ps[1]; S.a = p[SA]; S.bb = p[SB]; S.h = h; S.ty = ty; S.ok = true; }
    if (S.x > 1) S.x = 1;
  } else S.ok = false;
  if (old[o] >= 0 && !spec) {   // a new table fades in over the old one
    float a[MAXN * 2] = { 0 }, b[MAXN * 2] = { 0 }, c[MAXN * 2] = { 0 }, d[MAXN * 2] = { 0 }; const Tab& u = T[old[o]]; float keep[2][NU]; float q = xf[o], dq = n / (SR * .01f) / N;
    float fo = (float)(u.F - 1) / (t.F - 1); for (int k = 0; k < nc; k++) { keep[0][k] = v.c[o][k].po; keep[1][k] = TI[o][k]; v.c[o][k].po *= fo; if (v.c[o][k].A > u.F - 1) v.c[o][k].A = u.F - 1; if (v.c[o][k].B > u.F - 1) v.c[o][k].B = u.F - 1; TI[o][k] *= u.ratio / t.ratio; }
    copies(W, v, o, u, p, N, osr, a, b, M, nc, false, false);
    for (int k = 0; k < nc; k++) { v.c[o][k].po = keep[0][k]; TI[o][k] = keep[1][k]; }
    copies(W, v, o, t, p, N, osr, c, d, M, nc, true, false);
    for (int j = 0; j < N; j++) { q += dq; float m = q > 1 ? 1 : q; L[j] += a[j] + (c[j] - a[j]) * m; R[j] += b[j] + (d[j] - b[j]) * m; }
  } else copies(W, v, o, t, p, N, osr, L, R, M, nc, true, spec);
  v.ma[o] = p[WA]; v.mb[o] = p[WB];
}

/* ---------- filters ---------- */
enum { FOFF, LP12, LP24, BP12, HP12, HP24, NOTCH, MORPH, LADDER, DIRTLP, DIRTHP, COMBP, COMBM, VOWEL, LAD_END };
void filt(int vi, int fi, const float* p, float* L, float* R, int N, float osr, bool first) {
  Filt& f = V[vi].f[fi]; int ty = (int)p[FT]; if (ty <= FOFF || ty >= LAD_END) { f.ty = 0; return; }
  float hz = cl(p[CUT], 16, .45f * osr), r = cl(p[RES], 0, 1), g = ty == COMBP || ty == COMBM ? osr / cl(hz, 22, osr * .25f) : tanf(PI * hz / osr), d = 1 + p[DRV] * p[DRV] * 11, sh = cl(p[SHP], 0, 1);
  if (first || f.ty != ty) { memset(f.s, 0, sizeof(f.s)); f.g = g; f.r = r; f.d = d; f.sh = sh; f.ty = ty; if (ty == COMBP || ty == COMBM) memset(comb[vi][fi], 0, sizeof(comb[vi][fi])); f.wi = 0; }
  const float in = 1.0f / N, dg = (g - f.g) * in, dr = (r - f.r) * in, dd = (d - f.d) * in, ds = (sh - f.sh) * in; float* X[2] = { L, R }; int wi0 = f.wi;
  float vf[3], vq = 0; if (ty == VOWEL) { float v = sh * 4; int j = (int)v; if (j > 3) j = 3; v -= j; for (int m = 0; m < 3; m++) vf[m] = tanf(PI * cl((VOW[j][m] + (VOW[j + 1][m] - VOW[j][m]) * v) * hz / 1000, 40, .45f * osr) / osr); vq = 1 / (3 + r * r * 22); }
  for (int ch = 0; ch < 2; ch++) {
    float G = f.g, Q = f.r, D = f.d, H = f.sh, *s = f.s[ch], *x = X[ch], *cb = comb[vi][fi][ch]; int wi = wi0;
    for (int i = 0; i < N; i++) {
      G += dg; Q += dr; D += dd; H += ds; float in_ = x[i]; if (D > 1.001f) in_ = 1.6f * sat(in_ * D * .625f) * (.35f + .65f / D) * (1 + .12f * (D - 1)) / (1 + .06f * (D - 1)); float y;
      if (ty <= MORPH) {
        float kb = 2 * (1 - Q) * (1 - .35f * Q) - .03f * Q * Q * Q * Q, K = kb + .055f * s[0] * s[0], h = (in_ - (K + G) * s[0] - s[1]) / (1 + G * (G + K)), bp = G * h + s[0], lp = G * bp + s[1]; s[0] = G * h + bp; s[1] = G * bp + lp;
        float k1 = kb < 1 ? kb : 1;
        switch (ty) { case LP12: case LP24: y = lp; break; case BP12: y = bp * (.6f + .4f * k1); break; case HP12: case HP24: y = h; break; case NOTCH: y = lp + h; break;
          default: y = H < .5f ? lp + (bp - lp) * 2 * H : bp + (h - bp) * (2 * H - 1); }
        if (ty == LP24 || ty == HP24) { const float K2 = 1.1f; h = (y - (K2 + G) * s[2] - s[3]) / (1 + G * (G + K2)); bp = G * h + s[2]; lp = G * bp + s[3]; s[2] = G * h + bp; s[3] = G * bp + lp; y = ty == LP24 ? lp : h; }
      } else if (ty == LADDER) {
        float k = Q * 4.15f, g1 = G / (1 + G), be = 1 / (1 + G), S = be * (g1 * g1 * g1 * s[0] + g1 * g1 * s[1] + g1 * s[2] + s[3]), u = (in_ * (1 + k * .5f * H) - k * S) / (1 + k * g1 * g1 * g1 * g1);
        u = 1.5f * sat(u * .6667f); for (int m = 0; m < 4; m++) { float v = (u - s[m]) * g1; u = v + s[m]; s[m] = u + v; } y = u * (1 + .25f * k * (1 - H) * .5f);
      } else if (ty == DIRTLP || ty == DIRTHP) {
        // the resonance path clips, so it growls and chokes instead of ringing cleanly
        float a = s[0], w = a * (1.6f + H * 3), c = w > .01f || w < -.01f ? sat(w + .15f * w * w) / w : 1, K = 2 - 2.18f * Q * c, h = (in_ - (K + G) * a - s[1]) / (1 + G * (G + K)), bp = G * h + a, lp = G * bp + s[1]; s[0] = G * h + bp; s[1] = G * bp + lp;
        y = ty == DIRTLP ? lp : h; y = 1.25f * sat(y * (.85f + H) + .08f * H) - 1.25f * sat(.08f * H);
      } else if (ty == VOWEL) {
        y = in_ * .06f; for (int m = 0; m < 3; m++) { float *z = s + 2 * m, g_ = vf[m], h = (in_ - (vq + g_) * z[0] - z[1]) / (1 + g_ * (g_ + vq)), bp = g_ * h + z[0], lp = g_ * bp + z[1]; z[0] = g_ * h + bp; z[1] = g_ * bp + lp; y += bp * vq * VG[m] * (2.2f + 1.5f * Q); }
      } else {
        float dl = G - 1 - (.9f * H); if (dl < 2) dl = 2; float q = wi - dl; if (q < 0) q += CB; int i0 = (int)q; float u = q - i0, t = cb[i0] + (cb[(i0 + 1) & (CB - 1)] - cb[i0]) * u;
        s[0] += (t - s[0]) * (1 - .85f * H); float fbk = (.25f + .742f * Q) * (ty == COMBP ? 1 : -1); y = in_ + fbk * s[0]; y = fabsf(y) > 1 ? 3 * sat(y / 3) : y; cb[wi] = z0(y); wi = (wi + 1) & (CB - 1); y *= 1 - .55f * Q;
      }
      x[i] = y;
    }
    bool bad = false; for (int m = 0; m < 8; m++) { if (!(s[m] == s[m]) || fabsf(s[m]) > 1e4f) bad = true; s[m] = z0(s[m]); } if (bad) { memset(s, 0, sizeof(f.s[0])); for (int i = 0; i < N; i++) x[i] = 0; }
    f.wi = wi;
  }
  f.g = g; f.r = r; f.d = d; f.sh = sh;
}

// half-band decimator: two all-pass chains (12th order, from the public musicdsp.org polyphase filters)
const float HA[6] = { .036681502163648017f, .2746317593794541f, .56109896978791948f, .769741833862266f, .8922608180038789f, .962094548378084f },
            HB[6] = { .13654762463195771f, .42313861743656667f, .6775400499741616f, .839889624849638f, .9315419599631839f, .9878163707328971f };
inline float ap(const float* c, float* x1, float* y1, float x) { for (int i = 0; i < 6; i++) { float y = c[i] * (x - y1[i]) + x1[i]; x1[i] = x; y1[i] = y; x = y; } return x; }
}

EXPORT(init) int init(float sr) {
  SR = sr; for (int i = 0; i <= 1025; i++) ST[i] = sinf(TAU * i / 1024); for (int i = 0; i <= 2048; i++) { TWc[i] = cosf(TAU * i / 4096); TWs[i] = sinf(TAU * i / 4096); }
  LG2[0] = 0; for (int i = 1; i < NH; i++) LG2[i] = log2f((float)i);
  nLev = 0; int off = 0; for (int i = 0; i < NLEV; i++) { int h = (int)(1023 / exp2f(i * .5f)); if (h < 1) break; int S = 256, lg = 8; while (S < (h < 100 ? 16 : 8) * h && S < 4096) { S *= 2; lg++; } LV[nLev++] = { h, S, lg, off }; off += (S + 4) * MAXF; }
  memset(V, 0, sizeof(V)); for (int i = 0; i < NSLOT; i++) { T[i].F = 2; T[i].ratio = 1; }
  cur[0] = 0; cur[1] = 1; old[0] = old[1] = -1; return off <= TABN ? off : -off;
}
EXPORT(params) float* params() { return &P[0][0]; }
EXPORT(outL) float* outL() { return OL; }
EXPORT(outR) float* outR() { return OR_; }
EXPORT(envs) float* envs() { return ENV; }
EXPORT(view) float* view() { return VIEW; }
EXPORT(tabData) float* tabData(int s) { return T[s].d; }
EXPORT(tabParts) float* tabParts(int s) { return T[s].pr; }
EXPORT(tabMeta) void tabMeta(int s, int F, float ratio) { T[s].F = F < 2 ? 2 : F > MAXF ? MAXF : F; T[s].ratio = ratio; }
// the page builds (partials -> copies) in an instance of its own; the audio thread only ever receives the finished floats
EXPORT(build) void build(int s) { Tab& t = T[s]; for (int l = 0; l < nLev; l++) for (int f = 0; f < t.F; f++) { float* o = (float*)fptr(t, LV[l], f); irfft(t.pr + f * NH * 2, LV[l].h, LV[l].S, o); guard(o, LV[l].S); } }
EXPORT(use) void use(int o, int s, int fade) { old[o] = fade ? cur[o] : -1; cur[o] = s; xf[o] = fade ? 0 : 1; if (old[o] == s) old[o] = -1; for (int i = 0; i < NV; i++) { V[i].sx[o].ok = false; if (!fade) for (int k = 0; k < NU; k++) V[i].c[o][k].z = true; else for (int k = 0; k < NU; k++) { float q = (float)(T[s].F - 1); Copy& c = V[i].c[o][k]; if (old[o] >= 0) c.po *= q / (T[old[o]].F - 1); if (c.A > q) c.A = (int)q; if (c.B > q) c.B = (int)q; } } }
EXPORT(slotOf) int slotOf(int o) { return cur[o]; }
EXPORT(busy) int busy(int o) { return old[o] >= 0; }
EXPORT(adv) void adv(int n) { for (int o = 0; o < 2; o++) if (old[o] >= 0) { xf[o] += n / (SR * .01f); if (xf[o] >= 1) { xf[o] = 1; old[o] = -1; } } }
EXPORT(lean) void lean(int on) { LEAN = on; }
EXPORT(clearOut) void clearOut(int n) { for (int i = 0; i < n; i++) OL[i] = OR_[i] = 0; }
// stage: 0 = silent now, 1 = attack, 2 = decay, 3 = sustain, 4 = release
EXPORT(gate) void gate(int v, int st) { Voice& q = V[v]; if (!st) { q.st = 0; q.e = 0; ENV[v] = 0; return; } q.st = st; q.w = 0; q.s0 = q.e; }
// a voice starts (or is taken over): everything from zero; what it was sounding fades out under the new note
EXPORT(fresh) void fresh(int vi, int locked) {
  Voice& v = V[vi]; v.jump = v.st != 0; v.first = true; v.e = 0; memset(v.ha, 0, sizeof(v.ha)); memset(v.hb, 0, sizeof(v.hb));
  for (int o = 0; o < 2; o++) for (int k = 0; k < NU; k++) { Copy& c = v.c[o][k]; c.ph = locked ? 0 : (uint32_t)(int64_t)((rnd() * .5f + .5f) * 4294967000.0f); c.mp = 0; c.fb = 0; c.z = true; c.sh = rnd(); c.sht = rnd(); c.shc = 0; }
  v.sp = 0; v.np = 0; v.nh = 0; v.nl = 0;
}
EXPORT(kill) void kill(int vi) { V[vi].lastL = V[vi].lastR = V[vi].dcl = V[vi].dcr = 0; }

EXPORT(render) int render(int vi, int n, int at) {
  Voice& v = V[vi]; const float* p = P[vi]; const int f1 = (int)p[F1], f2 = (int)p[F2], rt = (int)p[RT];
  bool hot = p[O1 + WT] > .5f || p[O2 + WT] > .5f || p[F1 + DRV] > .02f || p[F2 + DRV] > .02f || (f1 >= LADDER && f1 <= DIRTHP) || (f2 >= LADDER && f2 <= DIRTHP);
  int os = hot && !LEAN ? 2 : 1; if (os != v.os) { if (!v.first) { v.jump = true; for (int o = 0; o < 2; o++) for (int k = 0; k < NU; k++) v.c[o][k].inc *= (float)v.os / os; } v.os = os; v.f[0].ty = v.f[1].ty = 0; memset(v.ha, 0, sizeof(v.ha)); memset(v.hb, 0, sizeof(v.hb)); }
  const int N = n * os; const float osr = SR * os, in = 1.0f / N;
  float A[2][MAXN * 2] = { { 0 } }, B[2][MAXN * 2] = { { 0 } }, D[MAXN * 2], Z[MAXN * 2]; const bool split = rt == 2;
  osc(vi, 0, n, N, osr, A[0], A[1]); osc(vi, 1, n, N, osr, split ? B[0] : A[0], split ? B[1] : A[1]);
  if (v.first) { v.ls = p[SL]; v.ts = p[STN]; v.ln = p[NL]; v.cn = p[NC]; }
  // sub: a sine that Tone pushes into odd, then even harmonics. Always mono
  bool sub = p[SL] > .0005f || v.ls > .0005f, noi = p[NL] > .0005f || v.ln > .0005f;
  if (sub) { uint32_t inc = (uint32_t)(hzOf(p[SN]) / osr * 4294967296.0); float l = v.ls, dl = (p[SL] - l) * in, t = v.ts, dt = (p[STN] - t) * in;
    for (int j = 0; j < N; j++) { v.sp += inc; l += dl; t += dt; float s = sn((float)(v.sp >> 8) * 5.9604645e-8f), g = 1 + t * t * 9, y = sat(s * g + t * .35f) - sat(t * .35f); D[j] = (s + (y * (.95f - .25f * t) - s) * (t < .1f ? t * 10 : 1)) * l * .8f; } }
  if (noi) { float l = v.ln, dl = (p[NL] - l) * in, c = p[NC], kc = 1 - expf(-TAU * 200 * exp2f(6.5f * (c < .5f ? 2 * c : 2 - 2 * c)) / osr); int m = (int)p[NM]; uint32_t inc = (uint32_t)(cl(hzOf(p[O1]) * 8 / osr, 0, .49f) * 4294967296.0);
    for (int j = 0; j < N; j++) { l += dl; float w; if (m) { uint32_t was = v.np; v.np += inc; if (v.np < was) v.nh = rnd(); w = v.nh; } else w = rnd() * (os == 2 ? 1.2f : 1); v.nl += (w - v.nl) * kc; Z[j] = (c < .5f ? v.nl * (1 + 2 * (.5f - c)) : w - v.nl * (2 * c - 1)) * l * .45f; } v.nl = z0(v.nl); }
  v.ls = p[SL]; v.ts = p[STN]; v.ln = p[NL];
  const bool dir = p[SD] > .5f;
  for (int j = 0; j < N; j++) { float s = (sub && !dir ? D[j] : 0), z = noi ? Z[j] : 0; if (split) { A[0][j] += s * .5f; A[1][j] += s * .5f; B[0][j] += s * .5f + z; B[1][j] += s * .5f + z; } else { A[0][j] += s + z; A[1][j] += s + z; } }
  if (rt == 0) { filt(vi, 0, p + F1, A[0], A[1], N, osr, v.first); filt(vi, 1, p + F2, A[0], A[1], N, osr, v.first); }
  else { if (rt == 1) { if (f2 > 0) { memcpy(B, A, sizeof(A)); if (f1 <= 0) memset(A, 0, sizeof(A)); } }
    filt(vi, 0, p + F1, A[0], A[1], N, osr, v.first); if (split || f2 > 0) { filt(vi, 1, p + F2, B[0], B[1], N, osr, v.first); for (int j = 0; j < N; j++) { A[0][j] += B[0][j]; A[1][j] += B[1][j]; } } }
  if (sub && dir) for (int j = 0; j < N; j++) { A[0][j] += D[j]; A[1][j] += D[j]; }
  if (os == 2) for (int c = 0; c < 2; c++) { for (int j = 0; j < n; j++) A[c][j] = .5f * (ap(HA, v.ha[c][0], v.ha[c][1], A[c][2 * j + 1]) + ap(HB, v.hb[c][0], v.hb[c][1], A[c][2 * j])); for (int i = 0; i < 6; i++) for (int k = 0; k < 2; k++) { v.ha[c][k][i] = z0(v.ha[c][k][i]); v.hb[c][k][i] = z0(v.hb[c][k][i]); } }
  // amp: each stage runs 0 to 1 along its own curve (curve 0 = straight)
  auto kof = [](float t, float c, float& m, float& a) { if (t < 1) t = 1; if (fabsf(c) < .01f) { m = 1; a = 1 / t; } else { m = expf(-c / t); a = (1 - m) / (1 - expf(-c)); } };
  float ma, aa, md, ad, mr, ar; kof(p[AT], p[AC], ma, aa); kof(p[DT], p[DC], md, ad); kof(p[RT_], p[RC], mr, ar);
  if (v.first) { v.amp = p[AMP]; v.pl = p[PANL]; v.pr = p[PANR]; }
  const float i1 = 1.0f / n, dam = (p[AMP] - v.amp) * i1, dpl = (p[PANL] - v.pl) * i1, dpr = (p[PANR] - v.pr) * i1, su = p[SU], ks = 1 - expf(-1 / (SR * .005f)), kd = expf(-1 / (SR * .0012f)); int st = v.st; float e = v.e, w = v.w;
  for (int i = 0; i < n; i++) {
    if (st == 1) { w = w * ma + aa; if (w >= 1) { e = 1; st = 2; w = 0; v.s0 = 1; } else e = v.s0 + (1 - v.s0) * w; }
    else if (st == 2) { w = w * md + ad; if (w >= 1) { e = su; st = 3; } else e = v.s0 + (su - v.s0) * w; }
    else if (st == 3) e += (su - e) * ks;
    else if (st == 4) { w = w * mr + ar; if (w >= .9999f) { e = 0; st = 0; } else e = v.s0 * (1 - w); }
    v.amp += dam; v.pl += dpl; v.pr += dpr; const float g = e * v.amp; float l = A[0][i] * g * v.pl, r = A[1][i] * g * v.pr;
    if (v.jump) { v.dcl += v.lastL - l; v.dcr += v.lastR - r; v.jump = false; }
    l += v.dcl; r += v.dcr; v.dcl *= kd; v.dcr *= kd; v.lastL = l - v.dcl; v.lastR = r - v.dcr; OL[at + i] += l; OR_[at + i] += r;
  }
  v.lastL += v.dcl; v.lastR += v.dcr; v.dcl = z0(v.dcl); v.dcr = z0(v.dcr); v.e = e; v.w = w; v.st = st; v.first = false; ENV[vi] = e; if (!st) { v.lastL = v.lastR = v.dcl = v.dcr = 0; } return st;
}
// for the panel: one cycle of oscillator o of voice 0's controls after warp and spectrum, n samples into view()
EXPORT(look) void look(int o, float pos, int n) {
  Voice& v = V[0]; float keep[NP]; memcpy(keep, P[0], sizeof(keep)); float* p = P[0] + (o ? O2 : O1); P[0][UC] = 1; P[0][UM] = ULOCK; p[LVL] = 1; p[POS] = pos; p[STEP] = 0; const float hz = hzOf(p[NOTE]) * T[cur[o]].ratio, sr = SR; SR = hz * n;
  int l = LEAN; LEAN = 0; fresh(0, 1); static float L[32], R[32]; int at = -n; while (at < n) { memset(L, 0, sizeof(L)); memset(R, 0, sizeof(R)); osc(0, o, 16, 16, SR, L, R); v.first = false; for (int j = 0; j < 16; j++) if (at + j >= 0) VIEW[at + j] = L[j]; at += 16; }
  SR = sr; LEAN = l; memcpy(P[0], keep, sizeof(keep)); v.st = 0; v.sx[o].ok = false;
}
