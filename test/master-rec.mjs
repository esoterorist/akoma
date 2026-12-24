// Master Match, meters, Rec and song start: node test/master-rec.mjs [port] (serve the repo with python3 -m http.server PORT first).
// About a minute. Four racks run side by side: Match on a synthetic mix, a machine whose page loads late (canvas and song),
// a machine that prepares slowly, and Rec / Write / takes / Open session.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const PORT = process.argv[2] || 8765, URL0 = `http://127.0.0.1:${PORT}/index.html`;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function rack(late) {
  const c = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
  if (late) await c.route(/akoben\.html/, async r => { await sleep(late); r.continue(); });
  await p.goto(URL0, { waitUntil: 'commit' }); await sleep(3500);
  return { p, ev: (f, a) => p.evaluate(f, a), done: async n => { ok(!errs.length, n + ': no page errors ' + errs.join(' | ')); await c.close(); } };
}
async function match() {
  const X = await rack();
  // kick, sub, chord and hats at about −18 LUFS, straight into the mix bus
  await X.ev(async () => {
    const G = RACK_HOST._dbg(); for (const d of Object.values(G.D)) d.c.arm = false; await G.play();
    const c = RACK_HOST.ctx, sr = c.sampleRate, n = sr * 4, b = c.createBuffer(2, n, sr); let sd = 1; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 1073741823.5 - 1; };
    for (let ch = 0; ch < 2; ch++) { const x = b.getChannelData(ch); for (let i = 0; i < n; i++) { const t = i / sr, k = t % 0.5, h = (t + 0.25) % 0.5, S = f => Math.sin(2 * Math.PI * f * t + (f > 300 ? ch : 0));
      x[i] = 0.5 * (0.5 * Math.exp(-k * 7) * Math.sin(2 * Math.PI * (48 * k + (1 - Math.exp(-k * 40)) * 3)) + 0.12 * S(55) + 0.1 * (S(220) + S(330) + S(523)) + 0.15 * Math.exp(-h * 40) * rn()); } }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.connect(G.M.bus); s.start();
  });
  await sleep(4500);
  const rd = () => X.ev(() => { const G = RACK_HOST._dbg(), L = G.LU; return { g: G.st.mst.out, S: G.Gate.L(L.g.sE), n: L.g.nB }; });
  const tgt = t => X.ev(t => [...document.querySelectorAll('.n-mst .seg[aria-label="Target loudness"] button')].find(b => b._v === t).click(), t);
  await X.ev(() => RACK_HOST._dbg().matchTarget());
  let n0 = 0;
  for (const [t, tol] of [[-14, 0.5], [-11, 0.5], [-9, 1.2]]) {
    if (t !== -14) await tgt(t);   // a new target is heard without pressing Match
    let mx = -99; for (let i = 0; i < 8; i++) { await sleep(1000); mx = Math.max(mx, (await rd()).S); }
    const r = await rd(); ok(Math.abs(r.S - t) <= tol && mx < t + 0.5, `target ${t}: ${r.S.toFixed(1)} LUFS at Gain ${r.g}, loudest on the way ${mx.toFixed(1)}`);
    ok(r.n > n0 + 60, `integrated meter keeps running (${r.n} blocks)`); n0 = r.n;
  }
  await X.ev(() => RACK_HOST._dbg().stop()); await sleep(600);
  const held = await X.ev(() => document.querySelector('.n-mst .lurow').textContent); ok(/I held/.test(held), 'after Stop: ' + held);
  await X.done('match');
}
async function late(mode) {
  const X = await rack(mode === 'prep' ? 0 : 7000);
  const was = await X.ev(m => {
    const G = RACK_HOST._dbg(); G.D.akoben.c.arm = true;
    if (m !== 'canvas') { const A = G.ensureArr(); A.secs = A.secs.slice(0, 1); A.secs[0].bars = 32; A.scenes.forEach(c => { c.pat.akoben = -2; c.pat.dwennimmen = -2; }); G.setSong(true); }
    if (m === 'prep') { const d = G.D.akoben, a = d.adapter, o = a.prepare; d.ready = false; d.prepP = null; a.prepare = async () => { await new Promise(r => setTimeout(r, 6000)); return o && o.call(a); }; }
    const w = !!G.D.akoben.adapter; G.play(); return w;
  }, mode);
  await sleep(11000);
  ok(was === (mode === 'prep') && await X.ev(() => !!RACK_HOST._dbg().D.akoben.adapter.playing()), 'late machine joins inside the section: ' + mode);
  await X.done('late ' + mode);
}
async function takes() {
  const X = await rack();
  await X.ev(() => { const G = RACK_HOST._dbg(); const A = G.ensureArr(); A.sel = 2; G.setSong(true); document.querySelector('#bMix').click(); }); await sleep(400);
  await X.ev(() => { RACK_HOST._dbg().recButton(); return RACK_HOST._dbg().play(); }); await sleep(1500);
  const wr = await X.ev(() => [...document.querySelectorAll('.recbtn')].filter(b => /^Write/.test(b.textContent)).map(b => b.getAttribute('aria-pressed') === 'true' || b.dataset.st === 'rec'));
  ok(await X.ev(() => RACK_HOST._dbg().rec.state) === 'rec' && wr.length === 3 && !wr.some(Boolean), 'Rec leaves every Write switch off');
  ok(/section 3 of/.test(await X.ev(() => document.querySelector('#toast').textContent)), 'Play says the song starts at section 3');
  await sleep(1000); await X.ev(() => RACK_HOST._dbg().stop()); await sleep(3500);
  // a session with hand-written send wires, listed before the audio wires
  const sess = JSON.stringify({ app: 'akoma-ntoaso', ls: { 'ant07.v1': JSON.stringify({ nodes: { clock: { x: 0, y: 0 }, ananse: { x: 300, y: 0 }, dub: { x: 600, y: 400 }, out: { x: 900, y: 0 }, rec: { x: 1200, y: 0 } }, wires: [{ a: 'clock', b: 'ananse' }, { a: 'ananse', b: 'dub', k: 'snd' }, { a: 'ananse', b: 'out' }] }) }, idb: {} });
  const [fc] = await Promise.all([X.p.waitForEvent('filechooser'), X.ev(() => { document.querySelector('#bSess').click(); [...document.querySelectorAll('.menu button')].find(b => /^Open session/.test(b.textContent)).click(); })]);
  await fc.setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(sess) }); await sleep(500);
  const menu = () => X.ev(() => document.querySelector('.menu:not([hidden])').textContent);
  ok(/not been downloaded/.test(await menu()), 'Open session warns about the take');
  const [dl] = await Promise.all([X.p.waitForEvent('download'), X.p.click('text=Download the take first')]); await sleep(600);
  ok(/\.zip$/.test(dl.suggestedFilename()) && !/not been downloaded/.test(await menu()), 'downloaded: ' + dl.suggestedFilename());
  await X.p.click('text=/^Open it/'); await sleep(3500);
  const w = await X.ev(() => { const s = RACK_HOST._dbg().st; return { snd: s.wires.some(w => w.b === 'dub'), out: s.wires.some(w => w.a === 'ananse' && w.b === 'out'), dl: s.ch.ananse.dl }; });
  ok(!w.snd && w.out && w.dl > 0, 'a send wire in a file sets the send, the dry sound stays: ' + JSON.stringify(w));
  await X.done('takes');
}
await Promise.all([match(), late('canvas'), late('song'), late('prep'), takes()]);
console.log(fail ? fail + ' FAILED' : 'ALL OK'); await browser.close(); process.exit(fail ? 1 : 0);
