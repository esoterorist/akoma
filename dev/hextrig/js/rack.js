/* =====================================================================
   HEXTRIG · rack.js
   Link to the Akoma Ntoaso rack: the rack owns the clock and tempo.
   Only runs when this page is loaded inside the rack.
   ===================================================================== */
(function (HX) {
  'use strict';
  if (!window.RACK) return;
  const S = HX.state, seq = HX.seq, U = HX.util, PF = HX.perform;

  /* ---------- knobs automation lanes and mod nodes can play ----------
     Fifteen a track ("t1.cut"), the DJ sweep, the echo's feedback and tone, and the compressor. Notes are scheduled ahead of time from here,
     so PA answers what a synth knob is when a note starts; cutoff, resonance, level, pan and the sends move in the core while notes ring
     (auBlk in core.js), and so do the four master ones. A step's own lock, sound or LFO keeps its knob. Nothing here is saved. */
  const TK = { pit: 'pitch', dec: 'decay', col: 'color', shp: 'shape', swp: 'sweep', con: 'contour', lvl: 'level', att: 'attack', drv: 'drive', pan: 'pan', dly: 'delay', rvb: 'reverb',
    cut: 'cutoff', res: 'reso', ldep: 'lfoDepth' };
  const MK = { dj: 'sweep', dfb: 'dlyFb', dtone: 'dlyTone', comp: 'comp' }, SHORT = {}, AS = {}, KN = [], KT = {};
  for (const a in TK) SHORT[TK[a]] = a;
  const FXP = Object.fromEntries(HX.FX_PARAMS.map(p => [p.id, p])); FXP.sweep = { min: -64, max: 63, fmt: v => HX.ui.sweep.row.fmt(v) };
  const def = k => (k in MK ? FXP[MK[k]] : HX.PARAM[TK[k.slice(3)]]);
  const handV = k => (k === 'dj' ? HX.audio._sweep || 0 : k in MK ? S.project.fx[MK[k]] : S.track(k[1] - 1).params[TK[k.slice(3)]]);
  const toV = (k, n) => { const d = def(k); return d.min + n * (d.max - d.min); };
  const add = (k, name, grp, fmt) => { const x = { k, name, grp, fmt, get: () => { const d = def(k); return U.clamp((handV(k) - d.min) / (d.max - d.min), 0, 1); }, to: n => toV(k, n) }; KN.push(x); KT[k] = x; };
  const cap = s => s[0] + s.slice(1).toLowerCase();
  for (let i = 0; i < HX.CONST.TRACKS; i++) for (const a in TK) add('t' + (i + 1) + '.' + a, a === 'ldep' ? 'LFO depth' : cap(HX.PARAM[TK[a]].label), 'Track ' + (i + 1), n => {
    const T = S.track(i), id = TK[a], show = HX.machines.byId[T.machine].show, v = Math.round(toV('t1.' + a, n)); return String(show && show[id] ? show[id](v, T.params) : HX.PARAM[id].fmt(v)); });
  [['dj', 'Sweep', 'Perform'], ['dfb', 'Delay feedback', 'Delay'], ['dtone', 'Delay tone', 'Delay'], ['comp', 'Comp', 'Master']].forEach(([k, n, g]) => add(k, n, g, x => String(def(k).fmt(Math.round(toV(k, x))))));
  const PA = window.RackAuto ? new RackAuto(handV, () => {}) : null, LIVE = /^(dj|dfb|dtone|comp)$|\.(cut|res|lvl|pan|dly|rvb)$/;
  // a lane starts with a hold and an 8 ms ramp to its value: a note on that very frame takes the value itself, not where the ramp set off
  const autoHit = (L, sr) => L.map((o, i) => { const p = L[i - 1]; return p && p[0] === o[0] && p[3] & 1 && o[1] != null && !(o[3] & 1) && o[1] - p[1] <= 0.01 * sr ? [o[0], p[1], o[2], o[3]] : o; });
  // the scene crossfade over a knob, as value × k + c
  const scene = k => { const vw = PF.view(), m = k in MK, f = b => PF.blend(vw, m ? 'm' : 't', m ? 0 : k[1] - 1, m ? MK[k] : TK[k.slice(3)], b), c = f(0); return [f(1) - c, c]; };
  let sentB = {}, sentK = {};
  const tell = (keys, L) => {   // what the core doesn't know yet: hand values and scene blends of the knobs it plays, and the rack's ops
    const B = {}, K = {}; let any = !!(L && L.length);
    for (const k of keys) { const b = handV(k), q = scene(k), o = sentK[k]; if (sentB[k] !== b) { B[k] = sentB[k] = b; any = true; } if (!o || o[0] !== q[0] || o[1] !== q[1]) { K[k] = sentK[k] = q; any = true; } }
    if (any) HX.audio.auto({ c: 'au', L: L || null, B, K });
  };
  const A = HX.auto = {
    key: (i, id) => (i < 0 ? Object.keys(MK).find(k => MK[k] === id) || null : SHORT[id] ? 't' + (i + 1) + '.' + SHORT[id] : null),
    shown: k => AS[k],
    held: (i, id) => !!PA && PA.m.has('t' + (i + 1) + '.' + SHORT[id]),
    // a note of track i at audio time t: param id → its automated value, if it has one
    hit(i, t) {
      if (!PA || !PA.m.size) return null;
      const f = t * HX.audio.ctx().sampleRate, tk = 't' + (i + 1) + '.';
      return id => { const v = PA.at(tk + SHORT[id], f); return v !== undefined && id === 'pitch' ? Math.round(v) : v; };
    },
    send(L) {
      const ac = HX.audio.ctx(); if (!PA || !ac) return;
      const now = ac.currentTime * ac.sampleRate; PA.tick(now); PA.put(autoHit(L, ac.sampleRate), now, ac.sampleRate);
      const E = L.filter(o => LIVE.test(o[0])); if (E.length) tell(new Set(E.map(o => o[0])), E);
    },
    // the hand's values changed some other way (pattern, undo, a loaded sound) or a scene moved
    sync() { if (!PA || !PA.m.size) return; const ks = [...PA.m.keys()]; for (const k of ks) PA.own(k, handV(k)); tell(ks.filter(k => LIVE.test(k))); },
    hand(k) { delete AS[k]; if (PA) A.sync(); if (RACK.knob) RACK.knob(k); },
    handAll(id) { for (let i = 0; i < HX.CONST.TRACKS; i++) A.hand(A.key(i, id)); },
  };
  S.onChange(() => A.sync());
  // how far past its place in the grid a trig can reach: swing or micro timing (a step), or a whole retrig run, which is scheduled in one go
  const reach = () => { const P = S.pat(); let r = 1; for (const T of P.tracks) { const L = HX.SPEEDS[T.speed].len; for (let k = 0; k < T.len; k++) { const s = T.steps[k]; if (s) r = Math.max(r, L * (1 + (HX.RETRIGS[s.retrig] ? s.rlen : 0))); } } return r; };

  RACK.register({
    knobs: KN,
    autoSend: L => A.send(L),
    get autoAhead() { return Math.min(1.5, HX.CONST.LOOKAHEAD + 0.03 + (seq.playing ? reach() * seq.map.spp : 0)); },
    autoShow(k, n) { if (n == null) delete AS[k]; else AS[k] = Math.round(toV(k, n)); if (k === 'dj') HX.ui.sweep.update(); else HX.panel.redraw(k); },
    prepare() { HX.audio.ensure(); return Promise.resolve(); },
    playing: () => !!seq.playing,
    // fixed output delay in frames (look-ahead + oversampling): the rack lines every machine up to the slowest.
    // Lean runs both drives at 1× (2 × 47 frames go), Super lean's bare drops the compressor's 6 ms
    latency: () => HX.audio.latencyFrames(),
    getTempo: () => S.project.bpm,
    tempo(v) {
      const b = Math.round(v * 10) / 10;
      S.project.bpm = b; seq.map.spp = 15 / b; seq.map.bpm = b;
      HX.audio.applyFx(S.project.fx); S.changed();
    },
    unlink() { seq.unlinkMap(); },
    // note wires: every trig goes out while the rack listens, scheduled 0.12 s ahead like the sound
    noteListen(on) { HX.rackNotes = !!on; },
    // the rack's Arranger: which pattern plays in each section
    patterns: () => {
      const P = S.project.patterns, inf = seq.playing ? seq.info() : null;
      return { n: P.length, cur: inf ? inf.pat : S.project.current, label: i => String(i + 1), name: i => (P[i] && P[i].name) || '',
        used: P.map(p => p.tracks.some(T => T.steps.some((s, k) => k < p.len && s && !s.trigless))) };
    },
    cue(i, t) { seq.cueAt(i, t); },
    start(t0, p, pat, since) {
      HX.audio.ensure();
      if (seq.playing || seq.paused) seq.stop();
      seq.start({ fromTop: true, rack: true, at: t0, pat: pat != null ? pat : null, since });
    },
    stop(at) {
      if (!seq.playing) return;
      if (at != null && at > HX.audio.now() + 0.02) { seq.stopAt = at; return; }
      seq.stop();
    },
  });
})(window.HX);
