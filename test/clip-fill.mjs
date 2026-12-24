// The Master's clipper (offline, against the limiter alone) and the Arranger's fills: node test/clip-fill.mjs [port]
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const PORT = process.argv[2] || 8765;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 } })).newPage(), errs = [];
page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/index.html`); await page.waitForTimeout(3000);
const ev = (f, a) => page.evaluate(f, a);
const run = (sr, clip, sig) => ev(async ([sr, clip, sig]) => {
  const { MST_SRC, luMeter } = RACK_HOST._dbg(), n = sr * 4, ctx = new OfflineAudioContext(2, n, sr);
  await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([MST_SRC], { type: 'application/javascript' })));
  const b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) { const x = b.getChannelData(c); if (sig === 'imp') x[1000] = 0.25; else for (let i = 0; i < n; i++) { const t = i / sr, k = t % 0.5; x[i] = 0.9 * Math.exp(-k * 25) * Math.sin(2 * Math.PI * (50 * k + 3 * (1 - Math.exp(-k * 40)))) + 0.08 * Math.sin(2 * Math.PI * 220 * t); } }
  const s = ctx.createBufferSource(); s.buffer = b;
  const w = new AudioWorkletNode(ctx, 'ant-master', { numberOfInputs: 1, numberOfOutputs: 2, outputChannelCount: [2, 1], channelCount: 2, channelCountMode: 'explicit' });
  const P = sig === 'imp' ? { cOn: false, tOn: false, mono: 0, out: 0 } : { cOn: false, tOn: false, out: 8 };
  w.port.postMessage({ c: 'set', p: Object.assign(P, { clip }) }); await new Promise(r => setTimeout(r, 100));
  s.connect(w); w.connect(ctx.destination, 0); s.start(); const o = await ctx.startRendering(), L = o.getChannelData(0), R = o.getChannelData(1);
  let at = 0; for (let i = 0; i < n; i++) if (Math.abs(L[i]) > Math.abs(L[at])) at = i;
  // the quiet tone just after each kick: how far the limiter still holds it down
  let e = 0; for (let k = 2; k < 7; k++) for (let i = 0; i < sr * 0.03; i++) { const v = L[Math.round((k * 0.5 + 0.25) * sr) + i]; e += v * v; }
  const m = luMeter(sr), buf = new Float32Array(2 * n); buf.set(L); buf.set(R, n); m.feed(buf, 0, n, n); const q = m.result();
  return { at: at - 1000, i: q.i, tp: q.tp, nan: L.some(v => v !== v), mid: 10 * Math.log10(e) };
}, [sr, clip, sig]);
for (const sr of [44100, 48000, 96000]) { const a = await run(sr, 'off', 'imp'), b = await run(sr, 'hard', 'imp'); ok(a.at === 100 && b.at === 100, `${sr}: delay ${a.at} off, ${b.at} on (100 frames, as before)`); }
const O = await run(48000, 'off', 'kick'), S = await run(48000, 'soft', 'kick'), H = await run(48000, 'hard', 'kick');
for (const [n, x] of [['off', O], ['+2', S], ['0', H]]) ok(!x.nan && x.tp <= -0.95, `clipper ${n}: ${x.i.toFixed(2)} LUFS, true peak ${x.tp.toFixed(2)} dBTP, tone after the kick ${x.mid.toFixed(1)} dB`);
ok(H.i > O.i && H.mid > O.mid, 'the clipper is louder than the limiter alone and pumps less');
// fills: section 1 (4 bars, pattern 1) ends with one bar of a fill scene (pattern 2, Akoben left out)
await ev(() => {
  const G = RACK_HOST._dbg(), A = G.ensureArr(), sc = A.scenes[0]; G.setTempo(240);
  sc.pat = { dwennimmen: 0, akoben: 0 }; const f = Object.assign({}, sc, { id: 'fillx', name: 'Fill', pat: { dwennimmen: 1 } }); A.scenes.push(f);
  A.secs = [Object.assign({}, A.secs[0], { id: 's1', sc: sc.id, bars: 4, fl: { sc: 'fillx', n: 1 } }), Object.assign({}, A.secs[0], { id: 's2', sc: sc.id, bars: 4, fl: undefined })]; A.sel = 0; G.setSong(true);
  window.__cues = []; for (const m of ['dwennimmen', 'akoben']) { const a = G.D[m].adapter, c = a.cue, st = a.stop; a.cue = function (i, t) { __cues.push([m, i, Math.round(RACK_HOST.map.posAt(t) / 16 * 1000) / 1000]); return c.call(this, i, t); }; a.stop = function (t) { if (t) __cues.push([m, 'stop', Math.round(RACK_HOST.map.posAt(t) / 16 * 1000) / 1000]); return st.call(this, t); }; }
  G.play();
});
await page.waitForTimeout(7500);
const cues = await ev(() => JSON.stringify(__cues.filter(x => x[2] < 8)));
ok(cues === JSON.stringify([['dwennimmen', 1, 3], ['dwennimmen', 0, 4]]), 'fill on bar 4, back on bar 5, the bass carries on: ' + cues);
await ev(() => { RACK_HOST._dbg().stop(); document.querySelector('#bArr').click(); }); await page.waitForTimeout(500);
await page.click('.sh'); await page.waitForTimeout(300); await page.screenshot({ path: '/tmp/fill.png' });
ok(await ev(() => document.querySelector('[aria-label="Fill at the end of this section"]').value) === 'fillx', 'the section menu shows its fill');
await page.reload(); await page.waitForTimeout(2500);
ok(await ev(() => JSON.stringify(RACK_HOST._dbg().st.arr.secs[0].fl)) === '{"sc":"fillx","n":1}', 'the fill survives a reload');
ok(!errs.length, 'no page errors ' + errs.join(' | '));
console.log(fail ? fail + ' FAILED' : 'ALL OK'); await browser.close(); process.exit(fail ? 1 : 0);
