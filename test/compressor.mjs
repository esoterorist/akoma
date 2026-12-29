// Headless check of the Compressor node in the rack: node test/compressor.mjs (serve the repo on :8765 first). Prints gain reduction for Sum / Each / Glue / sidechain, chain order, reload and removal.
import { chromium } from './pw.mjs';
const BASE = `http://127.0.0.1:${process.argv[2] || 8765}/`;
const errs = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
const page = await ctx.newPage();
page.on('pageerror', e => errs.push('pageerror ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push('console ' + m.text().slice(0, 300)); });
await page.goto(BASE + 'index.html'); await page.waitForTimeout(2500);
const ev = (s, a) => page.evaluate(s, a);
await ev(() => RACK_HOST._dbg().ensureCtx());
const addM = async m => { await ev(m => { const H = RACK_HOST._dbg(); H.addNode(m); H.connect('clock', m); }, m); for (let i = 0; i < 60; i++) { if (await ev(m => !!RACK_HOST._dbg().D[m].loaded, m)) return; await page.waitForTimeout(250); } throw new Error(m + ' not loaded'); };
await addM('akoben'); await addM('ananse');
await ev(() => { const H = RACK_HOST._dbg(); H.addNode('cmp'); H.connect('akoben', 'cmp1'); });
await page.waitForTimeout(600); await ev(() => RACK_HOST._dbg().play()); await page.waitForTimeout(2500);
const play = (m, ms = 1500) => ev(async ({ m, ms }) => { const H = RACK_HOST._dbg(), d = H.D[m], c = H.M && (d.adapter); const ctx = d.ch.pan.context; const t0 = ctx.currentTime + 0.05; for (let i = 0; i < ms / 125; i++) { d.adapter.noteIn('on', 45 + (i % 4) * 3, 1, t0 + i * 0.125); d.adapter.noteIn('off', 45 + (i % 4) * 3, 0, t0 + i * 0.125 + 0.1); } await new Promise(r => setTimeout(r, ms + 100)); }, { m, ms });
const grNow = () => ev(() => { const s = RACK_HOST._dbg().CMP.cmp1, now = performance.now(); let g = 1; for (const k of [s, ...s.copies]) if (now - k.grT < 600 && k.gr < g) g = k.gr; return { db: +(-20 * Math.log10(g)).toFixed(2), copies: s.copies.size, how: s.how, sum: !!s.wk }; });
const vis = () => ev(() => { const s = RACK_HOST._dbg().CMP.cmp1; for (const w of [s.wk, ...[...s.copies].map(c => c.wk)]) if (w) w.port.postMessage({ c: 'vis', on: true }); });
const setC = o => ev(o => { const H = RACK_HOST._dbg(); Object.assign(H.st.cmp.cmp1, o); H.syncEqs(); const s = H.CMP.cmp1; const m = H.cmpMsg('cmp1'); for (const w of [s.wk, ...[...s.copies].map(c => c.wk)]) if (w) w.port.postMessage(m); }, o);
const r = {};
await setC({ thr: -30, rt: 0.5 }); await vis();
const pk = ev(() => { const s = RACK_HOST._dbg().CMP.cmp1; const a = new Float32Array(s.an.fftSize); let p = 0; const id = setInterval(() => { s.an.getFloatTimeDomainData(a); for (const v of a) p = Math.max(p, Math.abs(v)); }, 20); return new Promise(res => setTimeout(() => { clearInterval(id); res(+(20 * Math.log10(p || 1e-9)).toFixed(1)); }, 1500)); });
await play('akoben'); r.sum = await grNow(); r.outPk = await pk;
await setC({ sum: false }); await page.waitForTimeout(300); await vis();
await play('akoben'); r.each = await grNow();
await setC({ m: 1, prs: 0.7 }); await vis(); await play('akoben'); r.glueEach = await grNow();
await setC({ m: 0, sum: true }); await page.waitForTimeout(300);
// sidechain: 101 is the key; 101 silent → no reduction, 101 playing → reduction
await ev(() => { RACK_HOST._dbg().connect('akoben', 'cmp1', 'key'); RACK_HOST._dbg().connect('ananse', 'cmp1'); }); await page.waitForTimeout(300); await vis();
await play('ananse'); r.keySilent = await grNow();
await Promise.all([play('akoben'), play('ananse')]); r.keyPlaying = await grNow();
await ev(() => { const H = RACK_HOST._dbg(); H.removeWire(H.st.wires.find(w => w.k === 'key' && w.b === 'cmp1')); }); await page.waitForTimeout(300); await vis(); await play('ananse'); r.unkeyedAnanse = await grNow();
r.kd = await ev(() => RACK_HOST._dbg().cmpMsg('cmp1').kd);
r.keyLvl = await ev(async () => { const H = RACK_HOST._dbg(), s = H.CMP.cmp1, an = s.key.context.createAnalyser(); s.key.connect(an); const a = new Float32Array(2048); let p = 0; const d = H.D['akoben']; const t0 = s.key.context.currentTime + 0.05; for (let i = 0; i < 8; i++) { d.adapter.noteIn('on', 40 + i, 110, t0 + i * 0.15); d.adapter.noteIn('off', 40 + i, 0, t0 + i * 0.15 + 0.1); } for (let i = 0; i < 70; i++) { await new Promise(r => setTimeout(r, 20)); an.getFloatTimeDomainData(a); for (const v of a) p = Math.max(p, Math.abs(v)); } return { keys: [...s.keys], p }; });
// insert after it, Sum mode: cmp1 → eq1 → out; eq should sit on cmp's own chain, not on akoben's
await ev(() => { const H = RACK_HOST._dbg(); H.addNode('eq'); H.connect('cmp1', 'eq1'); }); await page.waitForTimeout(400);
r.chains = await ev(() => { const H = RACK_HOST._dbg(); return { akoben: H.D.akoben.ch.eqc.sig, cmp: H.CMP.cmp1.eqc.sig }; });
await setC({ sum: false }); await page.waitForTimeout(300);
r.chainsEach = await ev(() => { const H = RACK_HOST._dbg(); return { akoben: H.D.akoben.ch.eqc.sig, cmp: H.CMP.cmp1.eqc.sig }; });
// reload keeps it
await ev(() => RACK_HOST._dbg().st.cmp.cmp1.thr = -22.5); await ev(() => { const H = RACK_HOST._dbg(); H.connect('akoben','cmp1'); });
await page.waitForTimeout(1200);
await page.reload(); await page.waitForTimeout(3000);
r.reload = await ev(() => { const H = RACK_HOST._dbg(); return { cfg: H.st.cmp.cmp1, keys: H.st.wires.filter(w => w.b === 'cmp1') }; });
await ev(() => RACK_HOST._dbg().ensureCtx()); await page.waitForTimeout(2500);
await ev(() => RACK_HOST._dbg().removeNode('cmp1')); await page.waitForTimeout(500);
r.removed = await ev(() => { const H = RACK_HOST._dbg(); return { cmp: !!H.CMP.cmp1, st: !!H.st.cmp.cmp1, akobenTo: H.st.wires.filter(w => w.a === 'akoben' && !w.k).map(w => w.b), keys: H.st.wires.filter(w => w.k === 'key').length }; });
console.log(JSON.stringify(r, null, 1)); console.log('errors', errs);
await browser.close();
if (errs.length || r.removed.cmp || r.removed.st || !r.removed.akobenTo.length) { console.log('FAILED'); process.exit(1); }
