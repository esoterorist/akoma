// Headless smoke run of the rack: node test/smoke.mjs [port]. Serves nothing itself: run `python3 -m http.server PORT` in the repo first.
import { chromium } from './pw.mjs';
const PORT = process.argv[2] || 8765, BASE = `http://127.0.0.1:${PORT}/`;
const errs = [];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
const page = await ctx.newPage();
const tag = { v: 'load' };
const hook = (p, where) => {
  p.on('pageerror', e => errs.push(`[${tag.v}] pageerror ${where}: ${e.message}`));
  p.on('console', m => { if (m.type() === 'error' && !/favicon/.test(m.location().url || '')) errs.push(`[${tag.v}] console ${where}: ${m.text().slice(0, 300)}`); });
  p.on('requestfailed', r => errs.push(`[${tag.v}] reqfail ${where}: ${r.url()} ${r.failure()?.errorText}`));
};
hook(page, 'rack');
page.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) errs.push(`[${tag.v}] HTTP ${r.status()} ${r.url()}`); });
page.on('frameattached', f => {});
await page.goto(BASE + 'index.html');
await page.waitForTimeout(2500);
const step = async (name, fn) => { tag.v = name; try { await fn(); } catch (e) { errs.push(`[${name}] THROW ${e.message.split('\n')[0]}`); } };
const ev = (s, a) => page.evaluate(s, a);
await step('ctx', () => ev(() => RACK_HOST._dbg().ensureCtx && RACK_HOST._dbg().ensureCtx()));
const ids = await ev(() => Object.keys(RACK_HOST._dbg().D));
console.log('D ids', ids.join(','));
const machines = process.env.ONLY ? process.env.ONLY.split(',') : ['dwennimmen','akoben','hextrig','nkonsonkonson','101','ananse','nkyinkyim','hyewonhye','mframadan','funtunfunefu','fawohodie','asaseyeduru','sesawosuban','matemasie','hwemudua','mmeredane','abusuapa','denkyem','wawaaba','oheneaniwa','audio1'];
for (const m of machines) await step('add:' + m, async () => {
  await ev(m => { const H = RACK_HOST._dbg(); H.addNode(m); if (!m.startsWith('audio')) H.connect('clock', m); }, m);
  const t0 = Date.now();
  while (Date.now() - t0 < 15000) { if (await ev(m => !!(RACK_HOST._dbg().D[m] && RACK_HOST._dbg().D[m].loaded), m)) break; await page.waitForTimeout(250); }
  const ok = await ev(m => !!(RACK_HOST._dbg().D[m] && RACK_HOST._dbg().D[m].loaded), m);
  if (!ok) errs.push(`[add:${m}] not loaded after 15s`);
});
for (const k of ['bus','duck','eq','sat','dst','cmp','ade','mst','verb','dub','lfo','rnd','env','mac','nt:tr','nt:ar','nt:cd']) await step('node:' + k, () => ev(k => RACK_HOST._dbg().addNode(k), k));
await step('play', async () => { await ev(() => RACK_HOST._dbg().play()); await page.waitForTimeout(4000); });
await step('tempo', async () => { await ev(() => RACK_HOST._dbg().setTempo(140)); await page.waitForTimeout(1500); });
for (const m of machines.slice(0, 4)) await step('open:' + m, async () => { await ev(m => RACK_HOST._dbg().openMachine(m), m); await page.waitForTimeout(800); await page.keyboard.press('Escape'); });
await step('stop', async () => { await ev(() => RACK_HOST._dbg().stop()); await page.waitForTimeout(800); });
await step('reload', async () => { await page.reload(); await page.waitForTimeout(6000); });
const st = await ev(() => ({ nodes: Object.keys(RACK_HOST._dbg().st.nodes).length, wires: RACK_HOST._dbg().st.wires.length }));
console.log('after reload', JSON.stringify(st));
await page.screenshot({ path: '/tmp/smoke.png' });
console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
await browser.close();
process.exit(errs.length ? 1 : 0);
