// Render (render.js): node test/render.mjs [port] (serve the repo with python3 -m http.server PORT first). About a minute.
// A live take and a render of the same bars must line up on the sample and have the same level; a render must not write to
// storage, must follow the song (sections, a Tempo lane, the tail) and must load every machine type.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const PORT = process.argv[2] || 8765;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
async function rack() {
  const c = await browser.newContext({ viewport: { width: 1600, height: 1000 } }), p = await c.newPage(), errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(`http://127.0.0.1:${PORT}/index.html`); await p.waitForTimeout(3000);
  const ev = (f, a) => p.evaluate(f, a);
  return { p, ev, errs, take: async (n, s) => { const t = Date.now(); let r = ''; while (Date.now() - t < s * 1000) { await p.waitForTimeout(200); const q = await ev(() => [RACK_HOST._dbg().rec.takes.length, RACK_HOST._dbg().RND.t]); r = q[1] || r; if (q[0] >= n) return { s: (Date.now() - t) / 1000, r }; } return { s: 0, r: 'no take: ' + await ev(() => document.querySelector('#toast').textContent) }; } };
}
async function live() {
  const X = await rack();
  await X.p.frames().find(f => f.url().includes('/dev/dwennimmen.html')).evaluate(() => { for (const i of [0, 4, 7]) randomTrack(i); }); await X.p.waitForTimeout(1000);
  await X.ev(() => { const G = RACK_HOST._dbg(); G.st.recLen = 4; G.recButton(); G.play(); });
  const a = await X.take(1, 25); await X.ev(() => RACK_HOST._dbg().stop()); await X.p.waitForTimeout(800);
  await X.ev(() => { RACK_HOST._dbg().renderTake(); window.__k0 = JSON.stringify(Object.entries(localStorage)); });   // renderTake saves the session first
  const b = await X.take(2, 25);
  ok(a.s && b.s, `live take in ${a.s.toFixed(1)} s, render in ${b.s.toFixed(1)} s with loading (${b.r})`);
  const same = await X.ev(() => { const o = Object.fromEntries(JSON.parse(__k0)), n = Object.fromEntries(Object.entries(localStorage)); return [...new Set([...Object.keys(o), ...Object.keys(n)])].filter(k => o[k] !== n[k]); });
  ok(!same.length, 'the render writes nothing to storage ' + same.join(' '));
  const r = await X.ev(async () => {
    const wav = async tk => { const u = new Uint8Array(await tk.blob.arrayBuffer()), v = new DataView(u.buffer); let o = 0; while (v.getUint32(o, true) === 0x04034b50) { const n = v.getUint16(o + 26, true), x = v.getUint16(o + 28, true), nm = new TextDecoder().decode(u.subarray(o + 30, o + 30 + n)), sz = v.getUint32(o + 18, true), d = o + 30 + n + x; if (/mix\.wav$/.test(nm)) { const N = (sz - 44) / 6, y = new Float32Array(N); for (let i = 0; i < N; i++) { const q = d + 44 + i * 6; y[i] = ((u[q] << 8 | u[q + 1] << 16 | u[q + 2] << 24) >> 8) / 8388608; } return y; } o = d + sz; } };
    const T = RACK_HOST._dbg().rec.takes, a = await wav(T[1]), b = await wav(T[0]), n = Math.min(a.length, b.length), E = x => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
    let best = -1, lag = 0; for (let l = -40; l <= 40; l++) { let s = 0; for (let i = 100; i < n - 100; i += 3) s += a[i] * b[i + l]; if (s > best) { best = s; lag = l; } }
    return { len: [a.length, b.length], db: 20 * Math.log10(E(b) / E(a)), lag, rms: E(a) };
  });
  ok(r.rms > 0.001 && r.len[0] === r.len[1] && r.lag === 0 && Math.abs(r.db) < 0.3, 'live and rendered mix: same length, same sample, same level ' + JSON.stringify(r));
  await X.ev(() => { RACK_HOST._dbg().renderTake(); }); await X.p.waitForTimeout(400); await X.ev(() => RACK_HOST._dbg().renderTake()); await X.p.waitForTimeout(300);
  ok(await X.ev(() => !RACK_HOST._dbg().RND.f && !document.querySelector('iframe[title=Render]') && !RACK_HOST.playing), 'cancel takes the hidden rack away');
  ok(!X.errs.length, 'no page errors ' + X.errs.join(' | '));
}
async function song() {
  const X = await rack();
  const ids = await X.ev(() => { const G = RACK_HOST._dbg(); for (const id of Object.keys(G.D)) if (!G.D[id].aud && !G.st.nodes[id]) { G.addNode(id); G.connect('clock', id); } G.addNode('dub'); return Object.keys(G.D).filter(k => G.st.nodes[k]).length; });
  await X.p.waitForTimeout(9000);
  await X.ev(() => {
    const G = RACK_HOST._dbg(), A = G.ensureArr(), s = A.secs[0]; A.scenes.forEach(c => { for (const k in G.D) if (G.st.nodes[k]) c.pat[k] = -2; });
    A.secs = [Object.assign({}, s, { id: 'a', bars: 4 }), Object.assign({}, s, { id: 'b', bars: 4, au: { tempo: [[0, 0.4], [4, 0.6]] } })]; A.lanes = [{ k: 'tempo' }]; A.sel = 0; A.tail = 1; A.loop = 'off'; G.setSong(true); G.st.stems = false; G.renderTake();
  });
  const t = await X.take(1, 60), k = await X.ev(() => { const k = RACK_HOST._dbg().rec.takes[0]; return k && [k.bars, k.dur]; });
  ok(k && k[0] === 9, `song with ${ids} machines, a Tempo lane and a tail: ${k && k[0]} bars, ${k && k[1].toFixed(1)} s, made in ${t.s.toFixed(1)} s (${t.r})`);
  ok(!X.errs.length, 'no page errors ' + X.errs.join(' | '));
}
await live(); await song();
console.log(fail ? fail + ' FAILED' : 'ALL OK'); await browser.close(); process.exit(fail ? 1 : 0);
