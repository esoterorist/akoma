// Machine knobs played by the rack (automation lanes, mod nodes): node test/knobs.mjs [port] with ONLY=fawohodie,denkyem to pick machines, EVERY=8 to listen to
// one knob in eight (a full run takes about 2 s a knob).
// Serve the repo first: python3 -m http.server PORT. For every knob a machine offers: its text and mapping hold up, holding it at both
// ends changes the sound, and letting go gives the hand's value back and leaves what the machine saves untouched.
// A knob that reads "no change heard" may simply need another setting up first (an FX amount with no FX on): look, don't assume.
import { chromium } from './pw.mjs';
const PORT = process.argv[2] || 8765;
const NOTES = { dwennimmen: [36, 38, 42, 46], asaseyeduru: [36, 38, 42, 46], abusuapa: [36, 38, 42, 46], mmeredane: [45, 50], nkonsonkonson: [36], funtunfunefu: [36], hyewonhye: [0, 9], hextrig: [0, 5], akoben: [], ananse: [], '101': [], nkyinkyim: [] };
// what a machine needs set up before its knobs can be heard (runs in its page, once): a pattern where note wires alone don't reach a voice
const PREP = {
  akoben: "{const p=P();for(let i=0;i<16;i++){const o=i%2;p.g[i].g='n';p.p[i]={n:o?7:0,o:o};p.a[i]=!o;p.s[i]=!!o;p.bd[i]=2;p.ch[i]=o?0:2;p.oh[i]=o?2:0}sendPat()}",
  ananse: "{const p=P();for(let i=0;i<16;i++){p.g[i].g='n';p.c[i]=[48,55,60,64];p.v[i]=80}sendPat()}",
  '101': "{for(let i=0;i<16;i++){seq.push([45,57][i%2]);pats[pcur].a.push(i%2);pats[pcur].l.push(0)}Object.assign(P,{mode:2,sub:.4,pulse:.4,vcfMod:.3,echo:.3});vis('mode');send({t:'all',p:P});seqChanged();saveNow()}",
  nkyinkyim: "{const I=S.I;I.layers.forEach((L,i)=>{L.L=2;L.spd=2;L.base=33+i*12;L.m={tone:0,dec:0,oct:0,dens:0};L.st.fill(null);for(let k=0;k<2;k++)L.st[k]={d:k*(i+1),v:.8,g:.5};Object.assign(L.p,{eng:i===1?0:5,ft:0,cut:.6,res:.2,fenv:.2,att:0,dec:.6,blip:0,glide:0,drv:.1,crush:0,rev:.4,dly:.4,duck:.4,pan:0,sync:.3,senv:.3,width:.3,mix:.5,harm:.4,sub:.4,lvl:.6})});const F=I.floor;F.on=true;for(const t of[F.k,F.h]){t.L=2;t.spd=2;t.st.fill(null)}F.k.st[0]={v:.8};F.h.st[1]={v:.8};Object.assign(I.fx,{dt:2,df:50});sendAll();renderIdea();save()}",
  oheneaniwa: "{const p=cur();for(let x=0;x<W;x++)p.d[x*H+36]=0xee;sendPic();saveNow()}",
};
// machines with no note input: their own code run in the machine's window that gives them one (here the note is the part number)
const SETUP = {
  hextrig: `HX.state.project.patterns.forEach(p => p.tracks.forEach(T => T.steps.fill(null))); this.noteIn = (k, n, v, t) => { if (k === 'on') HX.sound.Player(HX.audio).note(n, t, HX.state.track(n), null, 0, .8, 0, HX.seq.map.spp); }`,
  hyewonhye: `S.patterns.forEach(p => { if (p) p.tracks = p.tracks.map(mkTrack); }); this.noteIn = (k, n, v, t) => { if (k === 'on') { const s = Object.assign({}, editKit()[n]); isDrum(n) ? trigDrum(G, n, t, s, .8, 0) : trigSynth(G, n, t, .25, 60, s, { vel: .8 }); } }`,
};
// a small step on the machine's own page before knob k is tried, so there is something for it to change (k null: put it all back)
const EACH = {
  matemasie: `(k => { const a = k && KAT[k]; window.__p0 = window.__p0 || clone(P()); const p = S.sounds[S.snd] = clone(__p0);
    if (a) { if (a[0] === 'E') p.eng = a[2]; else p.fx = a[0] ? a[2] : 0; if (k === 'gld') { p.mode = 2; p.gld = 0.5; } if (/^l[rdts]$/.test(k)) { p.lw = 1; p.ld = 1; p.lt = 1; p.ls = k === 'lr' ? 0 : p.ls; } if (k === 'lw') { p.ld = 1; p.lt = 0; p.ls = 0; } } sendP(); })`,
  mframadan: `(k => { window.__s0 = window.__s0 ?? S.sel; selectCloud(k && k[0] !== 'g' ? +k[0] - 1 : __s0); })`,   // notes in play the selected cloud
  // a plain sound with both oscillators up, phases locked to the note, and whatever stage or matrix cell the knob needs switched on
  wawaaba: `(k => { window.__s0 = window.__s0 || clone(cur()); const s = S.S[S.snd] = clone(__s0); if (k) { const P = Object.assign(s.P, P0, { l2: 0.6, es: 0.7, ed: 0.5, er: 0.5, um: 1, fy1: 2, cu1: 0.6, vA: 0.5, lvl: 0.4 }), o = k.slice(-1), on = (a, d, v) => { s.M[mi(SRC.indexOf(a), DST.indexOf(d))] = v; };
    s.T = ['reese', 'basic']; s.M = s.M.map(() => 0); P.po1 = 0.5; P.po2 = 0.7; if (/^w[ab]/.test(k)) P['wt' + o] = 4, P['wa' + o] = 0.5, P['wb' + o] = 0; if (/^s[ab]/.test(k)) P['st' + o] = 3, P['sa' + o] = 0.4; if (/^mr/.test(k)) P['mm' + o] = 1, P['po' + o] = 0;
    if (/^(re|dr|ky|en|cu)2/.test(k)) P.fy2 = 8, P.cu2 = 0.5; if (/^dr1|^sh/.test(k)) P['fy' + o] = k[0] === 'd' ? 8 : 7, P['cu' + o] = 0.55; if (/^en/.test(k)) P.gd = 0.8; if (/^u/.test(k)) P.uc = 5, P.ua = 0.5; if (k === 'ts') P.ls = 0.8; if (k === 'cn') P.ln = 0.8, P.l1 = P.l2 = 0;
    if (/^g[adsr012]c?$|^g[adr]c$/.test(k)) on('env2', 'cu1', -0.5), P.ga = 0.5, P.gd = 0.5, P.gs = 0.4, P.g2 = 0.5, P.cu1 = 0.8; if (k === 'dl') on('drawn', 'cu1', -0.5), P.cu1 = 0.8, P.dy = 0; if (/^l[rhof][12]$/.test(k)) on('lfo' + o, 'cu1', 0.4), P['lt' + o] = 1, P['lw' + o] = 1, P['lr' + o] = 0.6;
    if (/^k[1-4]$/.test(k)) on(k, 'cu1', -0.5); if (/^x/.test(k)) P['x' + o] = k[1] === 'a' && o === '1' ? 5 : 8; if (/^G/.test(k)) P.dly = P.rev = 0.8; } renderSound(); sendSnd(); })`,
  // one wide mark across the picture (C4 with its overtones, one step in two), and what the knob needs to be heard. Plugged in, dry has nothing plugged in here
  oheneaniwa: `(k => { window.__p0 = window.__p0 || [S.pics[S.cur], Object.assign({}, S.G)]; S.pics[S.cur] = __p0[0]; Object.assign(S.G, __p0[1]); if (k) { const p = S.pics[S.cur] = newPic(); for (let x = 0; x < W; x++) for (const [y, v] of [[24, 15], [36, 13], [43, 11], [48, 10], [60, 9]]) if (!/^(edge|pos|shr|blur|frz|G)/.test(k) ? 1 : k === 'pos' || k === 'shr' ? x < 60 : x % 32 < 9) p.d[x * H + y] = v << 4 | v;
    if (k === 'pos' || k === 'shr') { p.len = 64; } if (/^G/.test(k)) { p.P.dly = p.P.rev = 0.8; p.d.fill(0, 8 * H); } } sendAll(); })`,
  // no note of its own to speak of: its voice drones into the slot the knob belongs to, with a program held in it
  sesawosuban: `(k => { window.__w0 = window.__w0 || JSON.stringify([S.V, S.slots, S.rel]); const [V, sl, rel] = JSON.parse(__w0); S.V = V; S.slots = sl; S.rel = rel; const i = k && k[1] === '.' ? 'ABC'.indexOf(k[0]) : -1;
    if (k) { S.slots.forEach((s, j) => { s.prog = j === i ? 0 : -1; s.hold = j === i && !k.endsWith('hold'); s.x = 0.2; s.y = 0.5; }); if (i >= 0) Object.assign(V, { drone: 1, dL: 0, res: 0.2, l1d: 0, l2d: 0 }); else Object.assign(V, { aDiv: 0, bDiv: 0, l1d: 0.3, l2d: 0.3 }); }
    send(allMsg()); })`,
  // the test note plays pad 1: the pad the knob belongs to lends it its place (pads 13-16 are empty in the demo kit and get a copy of the bass),
  // with the pattern muted. Pan reads as no change here: the test listens in mono
  funtunfunefu: `(k => { window.__h0 = window.__h0 || [hit, S.pads.slice(), S.mute]; hit = __h0[0]; S.pads = __h0[1].slice(); S.mute = k ? new Set(S.pads.keys()) : __h0[2]; const i = k && k[0] === 'p' ? +k.slice(1).split('.')[0] - 1 : 0;
    if (!S.pads[i]) S.pads[i] = { ...S.pads[6] }; if (k) hit = (j, o) => __h0[0](i, o); })`,
};
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
const ids0 = ['dwennimmen','akoben','hextrig','nkonsonkonson','101','ananse','nkyinkyim','hyewonhye','mframadan','funtunfunefu','fawohodie','asaseyeduru','sesawosuban','matemasie','hwemudua','mmeredane','abusuapa','denkyem','wawaaba','oheneaniwa'];
for (const m of only || ids0) {
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 950 } })).newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message)); page.on('console', x => { if (x.type() === 'error' && !/404/.test(x.text())) errs.push(x.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html`); await page.waitForTimeout(1200);
  await page.evaluate(m => { const R = RACK_HOST._dbg(); if (!R.st.nodes[m]) R.addNode(m); R.connect('clock', m); }, m);
  await page.waitForFunction(m => RACK_HOST._dbg().D[m].adapter, m, { timeout: 15000 });
  const r = await page.evaluate(async ({ m, notes, prep, setup, each, every }) => {
    const R = RACK_HOST._dbg(), d = R.D[m], out = { knobs: 0, fail: [], quiet: [] }, wait = t => new Promise(r => setTimeout(r, t)), set = k => each && d.win.eval(each)(k);
    if (!d.knobs || !d.knobs.size) { out.fail.push('offers no knobs'); return out; }
    const K = [...d.knobs.values()]; out.knobs = K.length;
    if (prep) d.win.eval(prep);
    R.play(); await wait(900); if (setup) { d.win.eval(setup); d.adapter.noteIn = d.win.noteIn; }
    const ctx = RACK_HOST.ctx, sr = ctx.sampleRate, N = 4096, buf = [], sp = ctx.createScriptProcessor(N, 1, 1), z = ctx.createGain(); z.gain.value = 0;
    d.ch.po.connect(sp); sp.connect(z); z.connect(ctx.destination); let rec = false; sp.onaudioprocess = e => { if (rec) buf.push(new Float32Array(e.inputBuffer.getChannelData(0))); };
    // 14 one-pole-pair bands: a coarse spectrum, in dB
    const spec = () => { const L = buf.length * N, x = new Float32Array(L); buf.forEach((b, i) => x.set(b, i * N)); const o = []; for (let k = 0; k < 14; k++) { const w = 2 * Math.PI * 45 * Math.pow(2, k * 0.62) / sr, q = 1.2, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0; let x1 = 0, x2 = 0, y1 = 0, y2 = 0, e = 0; for (let i = 0; i < L; i++) { const y = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; e += y * y; } o.push(10 * Math.log10(e / L + 1e-9)); } return o; };
    const dist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };
    const hit = async () => { buf.length = 0; const t = ctx.currentTime + 0.12; if (d.adapter.noteIn) for (const n of notes) { d.adapter.noteIn('on', n, 100, t); d.adapter.noteIn('off', n, 0, t + 0.3); } await wait(80); rec = true; await wait(620); rec = false; await wait(250); return spec(); };
    const at = (k, n) => { const p = d.vp[k] || (d.vp[k] = null), t = ctx.currentTime + 0.01; const a = R.knobParam(d, d.knobs.get(k)); a.cancelAndHoldAtTime(t); a.linearRampToValueAtTime(n, t + 0.01); return a; };
    const saved = () => { try { d.win.dispatchEvent(new Event('pagehide')); } catch (e) {} return JSON.stringify(Object.keys(localStorage).filter(k => k !== 'ant07.v1').sort().map(k => [k, localStorage[k]])); };
    const b0 = await hit(), b1 = await hit(), noise = dist(b0, b1); out.noise = +noise.toFixed(2); out.level = +Math.max(...b0).toFixed(1);
    if (out.level < -70) out.fail.push('no sound from the test notes');
    const s0 = saved();
    for (const x of K) {
      set(x.k); const g0 = x.get(), id = x.k;
      if (!(g0 >= 0 && g0 <= 1)) out.fail.push(id + ' get() = ' + g0);
      for (const n of [0, 0.5, 1, g0]) { const f = x.fmt(n); if (typeof f !== 'string' && typeof f !== 'number' || /NaN|undefined/.test(f)) out.fail.push(id + ' fmt(' + n + ') = ' + f); if (x.to && x.to(n) == null) out.fail.push(id + ' to(' + n + ')'); }
      if (K.indexOf(x) % every) continue;
      const a = at(id, 0), lo = await hit(); at(id, 1); const hi = await hit();
      if (Math.abs(x.get() - g0) > 1e-9) out.fail.push(id + ' get() moved with the automation');
      a.release(); await wait(30);
      const dd = dist(lo, hi); if (dd < Math.max(0.35, noise * 1.5)) out.quiet.push(id + ' ' + dd.toFixed(2));
    }
    set(null); await wait(700); const b2 = await hit(), back = dist(b0, b2); out.back = +back.toFixed(2);
    if (back > Math.max(1, noise * 2.5)) out.fail.push('after letting go the sound is not back: ' + back.toFixed(2) + ' dB off (two plain hits differ by ' + noise.toFixed(2) + ')');
    if (saved() !== s0) out.fail.push('what it saves changed');
    R.stop(); return out;
  }, { m, notes: NOTES[m] || [57, 64], prep: PREP[m], setup: SETUP[m], each: EACH[m], every: +process.env.EVERY || 1 });
  if (errs.length) r.fail.push(...errs);
  bad += r.fail.length;
  console.log(`${r.fail.length ? 'FAIL' : 'ok  '} ${m}: ${r.knobs} knobs, level ${r.level} dB, repeat ${r.noise} dB, back ${r.back} dB` + (r.quiet.length ? '\n     no change heard: ' + r.quiet.join(', ') : '') + (r.fail.length ? '\n     ' + r.fail.join('\n     ') : ''));
  await page.close();
}
await browser.close();
process.exit(bad ? 1 : 0);
