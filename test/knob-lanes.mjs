// Machine knob lanes and mods end to end: node test/knob-lanes.mjs [port]. Checks a lane lands on the bar as heard, that Stop, a hand on the
// knob and removing a mod wire give the knob back, that Rec writes a lane, and that lanes and wires survive a reload.
import { chromium } from '/opt/node-tools/node_modules/playwright/index.mjs';
const PORT = process.argv[2] || 8765, M = process.env.ONLY || 'fawohodie', KN = process.env.KNOB || 'cut';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 950 } })).newPage(), errs = [];
page.on('pageerror', e => errs.push(e.message)); page.on('console', x => { if (x.type() === 'error' && !/404/.test(x.text())) errs.push(x.text()); });
let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + (x !== undefined ? '  ' + JSON.stringify(x) : '')); };
await page.goto(`http://127.0.0.1:${PORT}/index.html`); await page.waitForTimeout(1200);
await page.evaluate(m => { const R = RACK_HOST._dbg(); R.addNode(m); R.connect('clock', m); }, M);
const ready = () => page.waitForFunction(m => { const d = RACK_HOST._dbg().D[m]; return d.adapter && d.knobs && d.knobs.size; }, M, { timeout: 15000 });
await ready();
// a song: 1 bar with a ramp 0 -> 1, then 1 bar with no points (carries on), written into storage and opened by a reload
await page.evaluate(({ m, kn }) => { const st = RACK_HOST._dbg().st, k = 'm:' + m + ':k.' + kn;
  st.arr = { v: 2, on: true, view: 'song', scenes: [{ id: 'sc1', name: 'A', col: 0, pat: { [m]: 0 } }], lanes: [{ k }], sel: 0, loop: 'off', tail: 1, clips: [],
    secs: [{ id: 's1', name: 'One', bars: 1, sc: 'sc1', au: { [k]: [[0, 0], [16, 1]] } }, { id: 's2', name: 'Two', bars: 1, sc: 'sc1' }] };
  addEventListener('beforeunload', () => localStorage.setItem('ant07.v1', JSON.stringify(st))); addEventListener('pagehide', () => localStorage.setItem('ant07.v1', JSON.stringify(st))); }, { m: M, kn: KN });
await page.reload(); await ready(); await page.waitForTimeout(500);
ok('lane survives a reload', await page.evaluate(({ m, kn }) => { const a = RACK_HOST._dbg().st.arr, k = 'm:' + m + ':k.' + kn; return a.lanes.some(l => l.k === k) && a.secs[0].au[k].length === 2; }, { m: M, kn: KN }));
const r = await page.evaluate(async ({ m, kn }) => {
  const R = RACK_HOST._dbg(), H = RACK_HOST, d = R.D[m], wait = t => new Promise(r => setTimeout(r, t)), log = [], x = d.knobs.get(kn), g0 = x.get();
  const send = d.adapter.autoSend; d.adapter.autoSend = L => { log.push(...L.map(o => o.slice())); send.call(d.adapter, L); };
  R.st.arr.sel = 0; await R.play(); await wait(200);
  const t1 = H.map.timeAt(0), sr = H.ctx.sampleRate; let maxLag = 0;
  const until = async p => { while (H.map.posAt(H.ctx.currentTime) < p) await wait(10); };
  await until(24); const pts = log.filter(o => o[1] != null && !(o[3] & 1)), inv = v => x.to ? null : v; let err = 0, n = 0;
  const lat = ['sesawosuban', 'matemasie'].includes(m) ? H.outDelay() : 0;   // a machine others play through gets its frames as heard
  for (const [, f, v] of pts) { const p = H.map.posAt(f / sr - lat), want = Math.min(1, Math.max(0, p / 16)); if (p < 0.3) continue; const w = x.to ? x.to(want) : want; err = Math.max(err, Math.abs(v - w)); n++; }
  R.stop(); await wait(200);
  const freed = log.length && log[log.length - 1][1] == null, same = x.get() === g0;
  // a mod: LFO on the knob, then its wire off
  log.length = 0; R.addNode('lfo'); const mod = Object.keys(R.st.nodes).filter(k => /^mod/.test(k)).pop(); const w = { a: mod, b: m, k: 'mod', p: 'm:' + m + ':k.' + kn, d: 0.3 };
  R.st.wires.push(w); R.modSync(); await R.play(); await wait(2500); const mv = log.filter(o => o[1] != null && !(o[3] & 1)).map(o => o[2]), lo = Math.min(...mv), hi = Math.max(...mv);
  const late = log.filter(o => o[1] != null).length; R.removeWire(w); await wait(150); const freed2 = log.some(o => o[1] == null) || R.AU.act.has(w.p); R.stop(); await wait(150);
  const freed3 = log[log.length - 1][1] == null;
  // a hand on the knob while the lane plays, then Rec
  await R.play(); await wait(700); const act = R.AU.act.has(w.p); H.knobMoved(m, kn, false); const ovr = R.AU.ovr.has(w.p) && !R.AU.act.has(w.p); R.stop(); await wait(200);
  R.AU.rec = true; await R.play(); await wait(700); H.knobMoved(m, kn, false); const wrote = !!R.AU.touch[w.p]; await wait(200); R.stop(); await wait(200); R.AU.rec = false; const P = R.st.arr.secs[0].au[w.p].length;
  return { n, err, freed, same, lo, hi, late, freed2, freed3, act, ovr, wrote, P };
}, { m: M, kn: KN });
ok('lane points sit on the curve at their bar position', r.n > 20 && r.err < 0.002, { points: r.n, worst: r.err });
ok('Stop lets go and the hand value is untouched', r.freed && r.same);
ok('an LFO moves it', r.hi - r.lo > 0.2, { lo: r.lo, hi: r.hi, msgs: r.late });
ok('taking the wire off / Stop lets go', r.freed2 && r.freed3);
ok('a hand pauses the lane', r.act && r.ovr); ok('Rec writes the lane', r.wrote && r.P > 2, r.P);
ok('no errors', !errs.length, errs);
await browser.close(); process.exit(bad ? 1 : 0);
