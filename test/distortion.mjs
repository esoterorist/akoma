// Headless check of the Distortion node: node test/distortion.mjs (serve the repo on :8765 first). Renders the worklet
// offline (loudness, aliasing, dry path, Lows, model changes, CPU), then uses the node in the rack. Exit code 1 = a check failed.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const BASE = 'http://127.0.0.1:8765/', errs = [], bad = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
page.on('pageerror', e => errs.push('pageerror ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console ' + m.text().slice(0, 300)); });
await page.goto(BASE + 'index.html'); await page.waitForTimeout(2500);
const ev = (s, a) => page.evaluate(s, a), ok = (n, c, v) => { console.log((c ? 'ok   ' : 'FAIL ') + n, v === undefined ? '' : JSON.stringify(v)); if (!c) bad.push(n); };
await ev(() => RACK_HOST._dbg().ensureCtx());
await ev(() => { const H = RACK_HOST._dbg(); H.addNode('dst'); }); await page.waitForTimeout(300);
await ev(() => {
  const H = RACK_HOST._dbg(), D0 = { ...H.st.dst.dst1, inp: 0 };
  const url = URL.createObjectURL(new Blob([H.DST_SRC], { type: 'application/javascript' }));
  // render mono input x through the worklet with settings o (moves: [[seconds, settings]…])
  window.rend = async (x, o, moves = []) => {
    const c = new OfflineAudioContext(2, x.length, 48000); await c.audioWorklet.addModule(url);
    const b = c.createBuffer(1, x.length, 48000); b.copyToChannel(Float32Array.from(x), 0);
    const s = c.createBufferSource(); s.buffer = b;
    const w = new AudioWorkletNode(c, 'ant-dst', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
    const msg = o => { Object.assign(H.st.dst.dst1, D0, o); const m = H.dstMsg('dst1'); Object.assign(H.st.dst.dst1, D0); return m; };
    w.port.postMessage(msg(o)); for (const [t, p] of moves) w.port.postMessage({ ...msg({ ...o, ...p }), at: Math.round(t * 48000) });
    c.suspend(0).then(async () => { await new Promise(r => setTimeout(r, 30)); c.resume(); });
    s.connect(w); w.connect(c.destination); s.start(); const t0 = performance.now(); const r = await c.startRendering(); window.ms = performance.now() - t0 - 30; return r.getChannelData(0);
  };
  window.saw = (n, f, a) => Float64Array.from({ length: n }, (_, i) => a * (2 * ((i * f / 48000) % 1) - 1));
  window.sin = (n, f, a) => Float64Array.from({ length: n }, (_, i) => a * Math.sin(2 * Math.PI * f * i / 48000));
  window.rms = (x, a, b) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return 10 * Math.log10(s / (b - a) + 1e-20); };
  window.at = (x, f, a, n) => { let r = 0, m = 0, w = 0; for (let i = 0; i < n; i++) { const h = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), p = 2 * Math.PI * f * i / 48000; r += x[a + i] * h * Math.cos(p); m += x[a + i] * h * Math.sin(p); w += h; } return 20 * Math.log10(2 * Math.hypot(r, m) / w + 1e-12); };
});
const N = 48000;
const M = ['Desk', 'Tube', 'Grind', 'Fold', 'Crush'];
const lev = await ev(async N => { const o = []; for (let m = 0; m < 5; m++) for (const drv of [0, 0.35, 0.7, 1]) { const x = saw(N, 110, 0.25), y = await rend(x, { m, drv }); o.push([m, drv, +(rms(y, 24000, N) - rms(x, 24000, N)).toFixed(1), y.every(isFinite)]); } return o; }, N);
ok('Match keeps a −12 dBFS saw within 2 dB on every model and Drive', lev.every(l => Math.abs(l[2]) < 2 && l[3]), lev.map(l => M[l[0]] + ' ' + l[1] + ': ' + l[2]));
const lev2 = await ev(async N => { const o = []; for (let m = 0; m < 5; m++) { const x = saw(N, 110, 0.0625), y = await rend(x, { m, inp: 12 }); o.push(+(rms(y, 24000, N) - rms(x, 24000, N)).toFixed(1)); } return o; }, N);
ok('and a −24 dBFS saw at the default Input', lev2.every(l => Math.abs(l) < 2), lev2);
const ali = await ev(async N => { const o = []; for (let m = 0; m < 4; m++) for (const hq of [true, false]) { const y = await rend(sin(N, 5000, 0.5), { m, drv: 0.35, hq, match: false }); const f0 = at(y, 5000, 16000, 24000); let w = -200; for (let f = 500; f < 20000; f += 500) if (f % 5000 && f !== 24000) w = Math.max(w, at(y, f, 16000, 24000)); o.push([m, hq ? 4 : 2, +(w - f0).toFixed(0)]); } return o; }, N);
ok('worst alias of 5 kHz at −6 dBFS, 35% Drive, under −45 dB at 4×', ali.every(a => a[1] === 2 || a[2] < -45), ali.map(a => M[a[0]] + ' ' + a[1] + '×: ' + a[2]));
const dry = await ev(async N => { const o = []; for (const f of [50, 1000, 10000, 18000]) { const y = await rend(sin(N, f, 0.3), { m: 2, mix: 0, lo: f === 1000 ? 0.5 : 0 }); o.push(+(rms(y, 24000, N) - rms(sin(N, f, 0.3), 24000, N)).toFixed(2)); } const x = saw(N, 110, 0.4), y = await rend(x, { on: false }); let d = 0; for (let i = 0; i < N; i++) d = Math.max(d, Math.abs(y[i] - Math.fround(x[i]))); return { dry: o, bypass: d }; }, N);
ok('dry path flat, bypass bit-exact', dry.dry.every(v => Math.abs(v) < 0.1) && dry.bypass === 0, dry);
const lows = await ev(async N => { const o = {}; for (const lo of [0, 0.6]) { const y = await rend(sin(N, 50, 0.5), { m: 2, drv: 0.35, lo, match: false }); o[lo] = +(at(y, 150, 16000, 24000) - at(y, 50, 16000, 24000)).toFixed(1); } return o; }, N);
ok('Lows keeps a 50 Hz sine cleaner (3rd harmonic)', lows[0.6] < lows[0] - 20, lows);
const clk = await ev(async N => { const o = []; for (let a = 0; a < 5; a++) { const b = (a + 1) % 5, y = await rend(sin(N, 60, 0.4), { m: a, lo: 0, drv: 0.35, rt: 1, bt: 16 }, [[0.5, { m: b }]]); const st = (p, q) => { let m = 0; for (let i = p; i < q; i++) m = Math.max(m, Math.abs(y[i] - 2 * y[i - 1] + y[i - 2])); return m; }; o.push([a + '→' + b, +(st(23900, 25200) / Math.max(st(12000, 23000), st(36000, 47000), 0.002)).toFixed(2)]); } return o; }, N);
ok('model changes do not click', clk.every(c => c[1] < 4), clk);
const wild = await ev(async N => { const o = []; for (let m = 0; m < 5; m++) { const x = saw(N, 97, 8); for (let i = 30000; i < N; i++) x[i] = 0; const y = await rend(x, { m, drv: 1, wm: 1, au: 1, lp: 1, fs: 8, bt: 1, rt: 0.08, match: false, tone: 1 }); let p = 0; for (const v of y) p = Math.max(p, Math.abs(v)); o.push([m, +p.toFixed(1), y.every(isFinite), rms(y, 47000, N) < -100]); } return o; }, N);
ok('everything at its maximum, +18 dBFS in: finite, bounded, silent after', wild.every(w => w[2] && w[3] && w[1] < 40), wild);
const cpu = await ev(async () => { const o = {}; for (let m = 0; m < 5; m++) for (const hq of [true, false]) { await rend(saw(480000, 110, 0.4), { m, hq, lo: 0.3, drv: 0.6 }); o[m + (hq ? ' 4×' : ' 2×')] = +(ms / 100).toFixed(1); } return o; });
console.log('CPU, % of a core per stereo copy:', JSON.stringify(cpu));

// ---- in the rack
const addM = async m => { await ev(m => { const H = RACK_HOST._dbg(); H.addNode(m); H.connect('clock', m); }, m); for (let i = 0; i < 60; i++) { if (await ev(m => !!RACK_HOST._dbg().D[m].loaded, m)) return; await page.waitForTimeout(250); } throw new Error(m + ' not loaded'); };
await addM('akoben'); await addM('ananse');
await ev(() => { const H = RACK_HOST._dbg(); H.connect('akoben', 'dst1'); H.connect('ananse', 'dst1'); H.play(); }); await page.waitForTimeout(1500);
const set = o => ev(o => { const H = RACK_HOST._dbg(); Object.assign(H.st.dst.dst1, o); H.dstChanged('dst1', true); }, o);
const peak = () => ev(async () => { const H = RACK_HOST._dbg(), s = H.DST.dst1, a = new Float32Array(1024); let p = 0; for (const m of ['akoben', 'ananse']) { const d = H.D[m], t0 = s.an.context.currentTime + 0.05; for (let i = 0; i < 8; i++) { d.adapter.noteIn('on', 45, 1, t0 + i * 0.125); d.adapter.noteIn('off', 45, 0, t0 + i * 0.125 + 0.1); } } for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 20)); s.an.getFloatTimeDomainData(a); for (const v of a) p = Math.max(p, Math.abs(v)); } return { p: +p.toFixed(3), copies: s.copies.size, how: s.how }; });
let r = await peak(); ok('Each: two copies, sound comes through', r.copies === 2 && r.how === 'thru' && r.p > 0.01, r);
await set({ sum: true }); await page.waitForTimeout(300); r = await peak(); ok('Sum: runs once at the node', r.copies === 0 && r.how === 'sum' && r.p > 0.01, r);
await ev(() => { const H = RACK_HOST._dbg(); H.addNode('eq'); H.connect('dst1', 'eq1'); }); await page.waitForTimeout(300);
r = await ev(() => { const H = RACK_HOST._dbg(); return [H.D.akoben.ch.eqc.sig, H.DST.dst1.eqc.sig]; }); ok('Sum: the EQ after it sits on its own chain', r[0] === '' && r[1] === 'eq1', r);
await set({ sum: false }); await page.waitForTimeout(300);
r = await ev(() => { const H = RACK_HOST._dbg(); return [H.D.akoben.ch.eqc.sig, H.DST.dst1.eqc.sig]; }); ok('Each: the channel runs through both', r[0] === 'dst1,eq1' && r[1] === '', r);
r = await ev(async () => { const H = RACK_HOST._dbg(), o = []; for (let m = 0; m < 5; m++) { Object.assign(H.st.dst.dst1, { m }); H.dstChanged('dst1', true); await new Promise(r => setTimeout(r, 200)); const e = document.querySelector('[data-id=dst1]'); o.push([...e.querySelectorAll('.fd')].filter(f => !f.hidden).map(f => f.querySelector('label').textContent + ' ' + f.querySelector('output').textContent).join(', ')); } return o; });
ok('each model shows its own knobs', new Set(r).size === 5, r);
r = await ev(() => { const H = RACK_HOST._dbg(), o = {}; for (const k of ['drv', 'wm', 'au', 'lp', 'fs', 'ft', 'rt', 'bt', 'tone', 'mix']) { const s = H.AUS('ds:dst1:' + k); o[k] = s && s.on() ? s.fmt(s.den(0.5)) : null; } return o; });
ok('every knob has a lane', Object.values(r).every(Boolean), r);
r = await ev(() => { const H = RACK_HOST._dbg(); H.addNode('lfo'); const id = Object.keys(H.st.nodes).find(k => /^mod/.test(k)); H.st.wires.push({ a: id, b: 'dst1', k: 'mod', p: 'ds:dst1:drv', d: 0.5 }); H.modSync(); return H.st.wires.filter(w => w.k === 'mod').map(w => [w.b, w.p]); });
ok('a mod node can drive it', r.some(w => w[0] === 'dst1' && /^ds:/.test(w[1] || '')), r);
await page.waitForTimeout(500);
const seen = await ev(async () => { const H = RACK_HOST._dbg(), v = new Set(); for (let i = 0; i < 30; i++) { v.add(H.dstMsg('dst1').d.toFixed(3)); await new Promise(r => setTimeout(r, 60)); } return v.size; }); ok('and Drive moves with it', seen > 3, seen);
await set({ m: 2, drv: 0.62, lp: 0.4, lo: 0.3 }); await page.waitForTimeout(1500);
await page.reload(); await page.waitForTimeout(4000);
r = await ev(() => { const H = RACK_HOST._dbg(); return { c: H.st.dst.dst1, mod: H.st.wires.filter(w => w.k === 'mod').length, ins: H.st.wires.filter(w => w.b === 'dst1' && !w.k).length }; });
ok('reload keeps settings and wires', r.c && r.c.m === 2 && r.c.drv === 0.62 && r.mod === 1 && r.ins === 2, r);
await ev(() => RACK_HOST._dbg().ensureCtx()); await page.waitForTimeout(2500);
await ev(() => { const H = RACK_HOST._dbg(); H.st.dst.dst1.on = true; H.flyTo && H.flyTo('dst1'); }); await page.waitForTimeout(800);
if (process.argv[2]) { const e = await page.$('[data-id=dst1]'); await e.screenshot({ path: process.argv[2] }).catch(() => {}); }
await ev(() => RACK_HOST._dbg().removeNode('dst1')); await page.waitForTimeout(500);
r = await ev(() => { const H = RACK_HOST._dbg(); return { node: !!H.DST.dst1, st: !!H.st.dst.dst1, to: H.st.wires.filter(w => w.a === 'akoben' && !w.k).map(w => w.b), mod: H.st.wires.filter(w => w.k === 'mod').length }; });
ok('remove hands its inputs on', !r.node && !r.st && r.to[0] === 'eq1' && r.mod === 0, r);
ok('no page errors', !errs.length, errs);
await browser.close(); console.log(bad.length ? bad.length + ' failed' : 'all passed'); process.exit(bad.length ? 1 : 0);
