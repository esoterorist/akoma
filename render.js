/* =====================================================================
   AKOMA NTOASO · render.js
   Renders a take faster than real time.

   The rack opens a second, hidden copy of itself (index.html?render=1), which loads the same saved session. In there this
   file, loaded first, replaces four things in the rack page and in every machine page:
   · AudioContext is one OfflineAudioContext, stopped every STEP frames.
   · setTimeout, setInterval, requestAnimationFrame, performance.now and the machines' timer workers run on the audio's
     clock: at each stop everything that is due runs, then the audio goes on. So every sequencer schedules just as it does live.
   · localStorage and IndexedDB can be read but not changed: a render never touches the saved work.
   · MIDI, microphones and Link stay off.
   The copy then arms Rec and presses Play, and the finished take (the same zip as a live one) goes to the rack that asked.
   ===================================================================== */
(function () {
  'use strict';
  const W0 = window, qs = new URLSearchParams(location.search);
  if (qs.get('render') !== '1' || W0.parent === W0) return;
  let host = null; try { host = W0.parent.AK_RENDER_HOST; } catch (e) {}
  if (!host) return;

  const STEP = 1024;
  const realNow = W0.performance.now.bind(W0.performance), realSet = W0.setInterval.bind(W0), realOut = W0.setTimeout.bind(W0), realStop = W0.clearInterval.bind(W0);
  const V = { t: realNow(), n: 1, q: new Map() };
  const later = (fn, ms, every, args) => { const id = ++V.n; ms = Math.max(every ? 4 : 0, +ms || 0); V.q.set(id, { at: V.t + ms, ms, every, fn, args }); return id; };
  function due(t) {
    V.t = t;
    const l = []; for (const [id, x] of V.q) if (x.at <= t) l.push([id, x]);
    l.sort((a, b) => a[1].at - b[1].at || a[0] - b[0]);
    for (const [id, x] of l) {
      if (V.q.get(id) !== x) continue;   // cleared by one that ran before it
      if (x.every) x.at = Math.max(x.at + x.ms, t + 1); else V.q.delete(id);
      try { x.fn.apply(null, x.args); } catch (e) { console.error(e); }
    }
  }
  // until the audio starts, the clock is the real one (pages load, samples decode)
  const pump = realSet(() => due(realNow()), 4);

  let CTX = null;
  function offline() {
    if (CTX) return CTX;
    const sr = host.sr, c = CTX = new OfflineAudioContext(1, Math.ceil(host.secs * sr), sr);
    c.__stop = c.suspend.bind(c); c.__go = c.resume.bind(c);
    const ok = () => Promise.resolve();
    for (const [k, v] of [['state', 'running'], ['baseLatency', 0], ['outputLatency', 0], ['suspend', ok], ['resume', ok], ['close', ok]]) Object.defineProperty(c, k, { configurable: true, get: () => v });
    return c;
  }

  // one page (the rack's or a machine's)
  function realm(W) {
    const off = W0.performance.timeOrigin - W.performance.timeOrigin;
    W.setTimeout = (fn, ms, ...a) => later(typeof fn === 'function' ? fn : () => {}, ms, false, a);
    W.setInterval = (fn, ms, ...a) => later(typeof fn === 'function' ? fn : () => {}, ms, true, a);
    W.clearTimeout = W.clearInterval = id => { V.q.delete(id); };
    W.requestAnimationFrame = () => 0; W.cancelAnimationFrame = () => {};   // nobody is looking
    W.performance.now = () => V.t + off;
    // a worker that only keeps time ticks on the audio's clock; any other worker is a real one
    const RW = W.Worker;
    W.Worker = function (url, o) {
      let src = ''; if (/^blob:/.test(String(url))) try { const x = new W.XMLHttpRequest(); x.open('GET', url, false); x.send(); src = x.responseText; } catch (e) {}
      if (!(src.length < 400 && /setInterval/.test(src))) return new RW(url, o);
      const w = { onmessage: null, id: 0, postMessage(ms) { V.q.delete(w.id); if (ms > 0) w.id = later(() => { if (w.onmessage) w.onmessage({ data: 0 }); }, ms, true, []); }, terminate() { V.q.delete(w.id); }, addEventListener(k, fn) { if (k === 'message') w.onmessage = fn; } };
      return w;
    };
    // storage: writes stay in this page
    const P = W.Storage.prototype, get = P.getItem, lay = new WeakMap(), of = s => { let m = lay.get(s); if (!m) lay.set(s, m = new Map()); return m; };
    P.getItem = function (k) { const m = of(this); k = String(k); return m.has(k) ? m.get(k) : get.call(this, k); };
    P.setItem = function (k, v) { of(this).set(String(k), String(v)); };
    P.removeItem = function (k) { of(this).set(String(k), null); };
    P.clear = function () {};
    const O = W.IDBObjectStore.prototype, nop = function () { return this.count(); };   // a request that succeeds and changes nothing
    O.put = O.add = O.delete = O.clear = nop;
    W.IDBFactory.prototype.deleteDatabase = function () { const r = {}; later(() => { if (r.onsuccess) r.onsuccess({ target: r }); }, 0, false, []); return r; };
    const no = () => Promise.reject(new Error('off while rendering'));
    try { if (W.navigator.requestMIDIAccess) W.navigator.requestMIDIAccess = no; } catch (e) {}
    try { if (W.navigator.mediaDevices) W.navigator.mediaDevices.getUserMedia = no; } catch (e) {}
    W.AudioContext = W.webkitAudioContext = offline;
  }
  realm(W0);

  const breathe = ms => new Promise(r => realOut(r, ms));
  // messages between the page and the audio thread arrive before the audio goes on: one round trip through a small worklet
  let echo = null, pong = null;
  async function makeEcho(c) {
    await c.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('ak-echo',class extends AudioWorkletProcessor{constructor(){super();this.port.onmessage=()=>this.port.postMessage(0)}process(){return true}})"], { type: 'application/javascript' })));
    echo = new AudioWorkletNode(c, 'ak-echo', { numberOfInputs: 0 }); echo.port.onmessage = () => { const f = pong; pong = null; if (f) f(); };
  }
  const settle = () => new Promise(r => { pong = r; echo.port.postMessage(0); });

  // G: what the rack page hands over (see the end of index.html)
  async function run(G) {
    const { H, D, M, st, rec } = G, on = Object.values(D).filter(d => st.nodes[d.id] && !d.frozen && !d.aud);
    const wait = async (ok, ms) => { const t = realNow(); while (!ok() && realNow() - t < ms) await breathe(20); return ok(); };
    if (!(await wait(() => G.clips() && on.every(d => d.adapter), 45000))) throw new Error('a machine did not load');
    // a render plays the song once, in order
    if (st.arr) { if (st.arr.loop === 'sec') st.arr.loop = 'off'; for (const s of st.arr.secs) s.fo = null; }
    const ctx = G.ensureCtx(); await makeEcho(ctx);
    await Promise.all([M.tapP, M.mstP, M.fxP, M.duckP].map(p => p && p.catch(() => {})));
    await Promise.race([Promise.all(on.filter(d => d.c.sync).map(G.prep)), breathe(15000)]);
    await wait(() => !st.nodes.mst || !!M.mw, 5000); await breathe(150);
    if (!M.rec) throw new Error('the recorder did not start');
    // from here on, time is the audio's
    realStop(pump); const base = realNow(); V.t = base;
    let phase = 0, stop = false, end = 0, told = 0; const sr = ctx.sampleRate, t0 = realNow();
    const step = async () => {
      const now = ctx.currentTime;
      await settle();
      due(base + now * 1000);
      if (phase === 0 && now >= 0.5) { phase = 1; G.recButton(); if (rec.state !== 'armed') throw new Error(G.said() || 'Rec could not be armed'); G.play(); }
      if (phase === 1 && M.pre) await breathe(5);   // a machine is still getting ready: that takes real time
      if (rec.state === 'rec') { phase = 2; if (realNow() - told > 150) { told = realNow(); host.progress(Math.max(0, H.map.posAt(now) - rec.p0) / 16, G.total(), (now - rec.t0) / ((realNow() - t0) / 1000)); } }
      if (phase === 2 && rec.state === 'ending') { end = end || rec.endT; if (now > end + 1) stop = true; }
      if (phase === 2 && rec.state === 'idle') stop = true;
      if (now > host.secs - 0.5) throw new Error('the song ran longer than expected');
      await settle();
    };
    await new Promise((done, bad) => {
      const go = f => { ctx.__stop(f * STEP / sr).then(async () => { await step(); if (stop) { done(); return; } go(f + 1); ctx.__go(); }).catch(bad); };
      go(1); ctx.startRendering().catch(bad);
    });
    realSet(() => due(V.t + 20), 20);
    if (!(await wait(() => rec.takes.length > 0 || rec.state === 'idle', 120000)) || !rec.takes.length) throw new Error(G.said() || 'the take could not be built');
    host.done(rec.takes[0]);
  }
  W0.AK_RENDER = { realm, run: G => run(G).catch(e => { console.error(e); host.fail(e && e.message ? e.message : String(e)); }) };
})();
