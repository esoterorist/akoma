// Channel low cut: node test/lowcut.mjs [port] (serve the repo with python3 -m http.server PORT first).
// Checks the per-machine defaults, the filter's response (sines through a channel, read after the fader),
// switching it off, Duplicate copying it, the canvas and Mixer controls, and that it survives a reload.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const PORT = process.argv[2] || 8765, BASE = `http://127.0.0.1:${PORT}/`;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1600, height: 1000 } })).newPage();
const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
const ev = (f, a) => page.evaluate(f, a);
let fail = 0; const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fail++; };
await page.goto(BASE + 'index.html'); await page.waitForTimeout(2500);
await ev(() => { const H = RACK_HOST._dbg(); H.ensureCtx && H.ensureCtx(); for (const m of ['ananse', 'akoben', 'dwennimmen']) { H.addNode(m); H.connect('clock', m); } });
const t0 = Date.now(); while (Date.now() - t0 < 20000 && !(await ev(() => ['ananse', 'akoben', 'dwennimmen'].every(m => RACK_HOST._dbg().D[m].ch)))) await page.waitForTimeout(250);
const lc = await ev(() => Object.fromEntries(['ananse', 'akoben', 'dwennimmen'].map(m => [m, RACK_HOST._dbg().D[m].c.lc])));
ok(lc.ananse === 100 && lc.akoben === 0 && lc.dwennimmen === 0, 'defaults ' + JSON.stringify(lc));
// level of a sine through Ananse's channel, read at the channel's output (after fader and pan), relative to the filter off
const meas = async (hz) => ev(async hz => {
  const { D } = RACK_HOST._dbg(), d = D.ananse, ctx = d.ch.lc.context;
  await ctx.resume();
  const o = ctx.createOscillator(); o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = 0.25; const mg = ctx.createChannelMerger(2); o.connect(mg, 0, 0); o.connect(mg, 0, 1); mg.connect(g); g.connect(d.ch.lc); o.start();   // stereo, so the panner's mono law can't change the reading
  await new Promise(r => setTimeout(r, 600));
  const a = d.ch.an, buf = new Float32Array(a.fftSize); let s = 0, n = 0;
  for (let k = 0; k < 8; k++) { a.getFloatTimeDomainData(buf); for (const v of buf) { s += v * v; n++; } await new Promise(r => setTimeout(r, 30)); }
  o.stop(); o.disconnect(); g.disconnect(); await new Promise(r => setTimeout(r, 200));
  return 10 * Math.log10(s / n + 1e-20);
}, hz);
const setLc = v => ev(v => { const H = RACK_HOST._dbg(); H.D.ananse.c.lc = v; H.applyMix ? H.applyMix() : null; }, v);
// applyMix isn't in _dbg: nudge it through the canvas fader instead
const setLcUI = n => ev(n => { const r = document.getElementById('lc-ananse'); r.value = n; r.oninput(); }, n);
const hasUI = await ev(() => !!document.getElementById('lc-ananse'));
ok(hasUI, 'canvas node has a Low cut fader');
await ev(() => { const r = document.getElementById('lc-ananse'); r.value = 0; r.oninput(); }); await page.waitForTimeout(100);
ok(await ev(() => RACK_HOST._dbg().D.ananse.c.lc) === 0, 'fader at the left end = off');
const off = {}; for (const f of [40, 100, 1000]) off[f] = await meas(f);
await setLcUI(Math.log(100 / 20) / Math.log(25)); await page.waitForTimeout(100);
ok(await ev(() => RACK_HOST._dbg().D.ananse.c.lc) === 100, 'fader in the middle = 100 Hz');
const on = {}; for (const f of [40, 100, 1000]) on[f] = await meas(f);
const dlt = f => +(on[f] - off[f]).toFixed(1);
console.log('response at 100 Hz cut (dB vs off): 40 Hz', dlt(40), '· 100 Hz', dlt(100), '· 1 kHz', dlt(1000));
ok(dlt(40) < -28 && dlt(40) > -36, '40 Hz down about 32 dB (24 dB/oct)');
ok(Math.abs(dlt(100) + 3) < 0.7, '100 Hz down 3 dB (Butterworth corner)');
ok(Math.abs(dlt(1000)) < 0.2, '1 kHz untouched');
// Duplicate copies it
await ev(() => { const r = document.getElementById('lc-ananse'); r.value = Math.log(150 / 20) / Math.log(25); r.oninput(); });
await page.click('.node[data-id="ananse"] .nh', { button: 'right' }); await page.waitForTimeout(300);
const dup = page.getByText('Duplicate', { exact: false }).first();
if (await dup.count()) { await dup.click(); await page.waitForTimeout(2500); const cp = await ev(() => RACK_HOST._dbg().D.ananse_2 && RACK_HOST._dbg().D.ananse_2.c.lc); ok(cp === 150, 'Duplicate copies the low cut (' + cp + ')'); }
else ok(false, 'no Duplicate item on the machine menu');
await page.keyboard.press('Escape');
// Mixer strip
await ev(() => RACK_HOST._dbg().openMix ? RACK_HOST._dbg().openMix() : document.querySelector('[title^="Open the Mixer"]').click()); await page.waitForTimeout(800);
const mx = await ev(() => [...document.querySelectorAll('.mxsl label')].filter(l => l.textContent === 'Cut').length);
ok(mx >= 3, 'Mixer has a Cut slider on each machine strip (' + mx + ')');
await page.screenshot({ path: '/tmp/lowcut-mixer.png' });
// reload keeps it
await page.reload(); await page.waitForTimeout(5000);
const after = await ev(() => RACK_HOST._dbg().st.ch.ananse.lc);
ok(after === 150, 'kept after reload (' + after + ')');
ok(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.join(' | ') : ''));
await browser.close(); process.exit(fail ? 1 : 0);
