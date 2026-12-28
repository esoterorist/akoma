// The Distortion's kernels (DstK in index.html) against the original Airwindows C++: node test/distortion-ref.mjs <dir>
// <dir> holds the five plug-ins built as command line programs (Mackity, HardVacuum, Edge, Fracture2, DeRez3), each taking
// <in.f64> <out.f64> <params 0–1…> and running processDoubleReplacing at 48 kHz in blocks of 128.
import fs from 'fs'; import os from 'os'; import path from 'path'; import { execFileSync } from 'child_process';
const dir = path.resolve(process.argv[2] || '.'), src = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const a = src.indexOf('const sinQ = '), DstK = new Function(src.slice(a, src.indexOf('\nconst DST = {}', a)) + '\nreturn DstK')();
const N = 48000, x = new Float64Array(N), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dst-'));
let s = 1; for (let i = 0; i < N; i++) { s = (s * 16807) % 2147483647; x[i] = 0.6 * Math.sin(2 * Math.PI * (40 * i / N + 300 * i * i / N / N)) * (i % 12000 < 8000 ? 1 : 0.02) + 0.1 * (s / 1073741823.5 - 1); }
fs.writeFileSync(path.join(tmp, 'in'), Buffer.from(x.buffer));
const P0 = { wm: 0, au: 0, lp: 1, hp: 0, fs: 0, ft: 1, rt: 1, bt: 16 };
const T = [];
for (const d of [0, 0.35, 1]) {
  T.push([0, 'Mackity', d, {}, [0.1 + 0.9 * d, 1]]);
  for (const [wm, au] of [[0, 0], [0.3, 0.1], [1, 1]]) T.push([1, 'HardVacuum', d, { wm, au }, [d, wm, au, 1, 1]]);
  for (const lp of [0.1, 0.4, 1]) T.push([2, 'Edge', d, { lp }, [0.125 + 0.875 * d, lp, 0, 1, 1]]);
  for (const [f, ft] of [[0, 1], [2, 0.5], [3, 1]]) T.push([3, 'Fracture2', d, { fs: f, ft }, [0.1 + 0.9 * d, f / 8, ft, 1, 1]]);
}
for (const [rt, b] of [[1, 1], [0.6, 7 / 15], [0.3, 0]]) T.push([4, 'DeRez3', 0, { rt, bt: b * 15 + 1 }, [rt, b, 1]]);
let bad = 0;
for (const [m, name, d, p, args] of T) {
  // parameters are 32-bit floats in the plug-ins: give the port the same rounding
  const f = Math.fround, P = { ...P0, ...p }, dd = m === 0 || m === 3 ? (f(args[0]) - 0.1) / 0.9 : m === 2 ? (f(args[0]) - 0.125) / 0.875 : f(d);
  for (const k of ['wm', 'au', 'lp', 'ft', 'rt']) P[k] = f(P[k]); if (m === 4) P.bt = f(args[1]) * 15 + 1;
  execFileSync(path.join(dir, name), [path.join(tmp, 'in'), path.join(tmp, 'out'), ...args.map(String)]);
  const o = new Float64Array(new Uint8Array(fs.readFileSync(path.join(tmp, 'out'))).buffer), y = x.slice(), k = new DstK(48000, 1);
  // Fracture2 and DeRez3 glide their knobs over the first block (compared from 0.5 s on); DeRez3's sample clock starts in that glide, so it is followed here
  let from = 0;
  if (m === 4) { from = 128; for (let i = 0; i < 128; i++) { const t = 1 - (127 - i) / 128; k.run(4, y.subarray(i, i + 1), 1, 0, 0, { ...P, rt: Math.cbrt(P.rt ** 3 * t + (1 - t) * 48000 / 44100), bt: P.bt * t + 1 - t }); } }
  for (let i = from; i < N; i += 128) k.run(m, y.subarray(i, i + 128), Math.min(128, N - i), dd, dd, P);
  if (m === 1) for (let i = 0; i < N; i++) o[i] = Math.max(-4, Math.min(4, o[i]));   // the port stops at ±4, where the original runs away
  let e = 0, r = 0, pk = 0; for (const v of o) pk = Math.max(pk, Math.abs(v)); for (let i = N / 2; i < N; i++) { e += (y[i] - o[i]) ** 2; r += o[i] ** 2; }
  const db = 10 * Math.log10((e + 1e-30) / (r + 1e-30)); if (!(db < -80)) bad++;
  console.log(name.padEnd(11), 'drive', d, JSON.stringify(p), 'difference', db.toFixed(0), 'dB', 'peak', pk.toFixed(1));
}
console.log(bad ? bad + ' differ' : 'all match'); process.exit(bad ? 1 : 0);
