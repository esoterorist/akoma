/* =====================================================================
   AKOMA NTOASO · rack-client.js
   Loaded first inside every instrument page that runs in the rack.

   · new AudioContext() returns the rack's one shared context, seen
     through a thin wrapper whose `destination` is this machine's mixer
     channel. One context = one sample clock for every machine.
   · requestAnimationFrame goes to the rack's one display loop, so all
     machines draw in the same pass and hidden ones take turns.
   · MIDI notes wake this machine if the rack has put it to rest.
   · window.RACK is the link back to the rack: tempo map, transport,
     register(). Outside the rack nothing here runs and window.RACK is
     undefined, so every instrument still works on its own.
   ===================================================================== */
(function () {
  'use strict';
  var me = (document.currentScript && document.currentScript.dataset.dev) || '';
  var H = null;
  try { if (window.parent !== window && window.parent.RACK_HOST) H = window.parent.RACK_HOST; } catch (e) { H = null; }
  if (!H) return;
  var W = window;
  if (H.realm) H.realm(W);   // the hidden rack of a render: this page runs on the audio's clock and saves nothing (render.js)

  // a copy of a machine (the same page placed again: ?rack=<base>_<n>) is named by that id, and keeps what it saves under its
  // own keys: localStorage keys get 'ant.cp.<id>:' in front, IndexedDB databases get '@<id>' after their name. So each copy
  // has its own patterns and sounds. A Duplicate leaves '@from' = the machine it was made from: what the copy has not saved
  // yet is read from that machine (and kept as the copy's own).
  var base = me, cm = /[?&]rack=([a-z0-9]+_[2-9])(?:&|$)/.exec(W.location.search);
  if (cm && cm[1].split('_')[0] === base) {
    me = cm[1];
    (function () {
      var R = null; try { R = W.localStorage; } catch (e) { R = null; }
      var pre = 'ant.cp.' + me + ':';
      if (R) {
        var from = null; try { from = R.getItem(pre + '@from'); if (from != null) R.removeItem(pre + '@from'); } catch (e) { from = null; }
        var src = function (k) { return from === base ? k : 'ant.cp.' + from + ':' + k; };
        var own = function () { var o = []; for (var i = 0; i < R.length; i++) { var k = R.key(i); if (k && k.indexOf(pre) === 0) o.push(k.slice(pre.length)); } return o; };
        var L = {
          getItem: function (k) {
            k = String(k); var v = R.getItem(pre + k);
            if (v == null && from) { v = R.getItem(src(k)); if (v != null) try { R.setItem(pre + k, v); } catch (e) {} }
            return v;
          },
          setItem: function (k, v) { R.setItem(pre + String(k), String(v)); },
          removeItem: function (k) { R.removeItem(pre + String(k)); },
          clear: function () { own().forEach(function (k) { R.removeItem(pre + k); }); },
          key: function (i) { var o = own(); return i >= 0 && i < o.length ? o[i] : null; },
        };
        Object.defineProperty(L, 'length', { get: function () { return own().length; } });
        try { Object.defineProperty(W, 'localStorage', { configurable: true, get: function () { return L; } }); } catch (e) {}
      }
      var I = null; try { I = W.indexedDB; } catch (e) { I = null; }
      if (I) {
        var nm = function (n) { return String(n) + '@' + me; };
        var J = {
          open: function (n, v) { return v === undefined ? I.open(nm(n)) : I.open(nm(n), v); },
          deleteDatabase: function (n) { return I.deleteDatabase(nm(n)); },
          cmp: function (a, b) { return I.cmp(a, b); },
          databases: function () {
            var s = '@' + me;
            return I.databases().then(function (l) { return l.filter(function (x) { return x.name && x.name.slice(-s.length) === s; }).map(function (x) { return { name: x.name.slice(0, -s.length), version: x.version }; }); });
          },
        };
        try { Object.defineProperty(W, 'indexedDB', { configurable: true, get: function () { return J; } }); } catch (e) {}
      }
    })();
  }

  // capabilities (file downloads) live on the rack page
  try {
    if (!W.claude) Object.defineProperty(W, 'claude', { configurable: true, get: function () { return H.win.claude; } });
  } catch (e) {}

  // the shared audio context
  var shared = function () { return H.contextFor(me, W); };
  W.AudioContext = shared;
  W.webkitAudioContext = shared;
  var NAWN = W.AudioWorkletNode;
  W.AudioWorkletNode = function (ctx, name, opts) {
    var real = H.unwrap(ctx);
    if (real !== ctx) {
      var n = new H.win.AudioWorkletNode(real, name, opts);
      // the rack parks this node if the machine is taken off the canvas, so it never runs again
      if (H.track) H.track(me, n);
      return n;
    }
    return new NAWN(ctx, name, opts);
  };

  // one display loop for the whole rack (the host decides who draws this frame)
  if (H.raf) {
    W.requestAnimationFrame = function (cb) { return H.raf(me, cb, W); };
    W.cancelAnimationFrame = function (id) { H.caf(me, id); };
  }

  // MIDI: a note or a start message wakes this machine before its own handler runs
  var nav = W.navigator;
  if (nav && nav.requestMIDIAccess && H.wake) {
    var rma = nav.requestMIDIAccess.bind(nav);
    var seen = new WeakSet();
    var wakeOn = function (e) { var d = e.data, s = d && d[0]; if (!s) return; if (((s & 0xf0) === 0x90 && d[2] > 0) || s === 0xfa || s === 0xfb) H.wake(me); };
    var hook = function (acc) {
      acc.inputs.forEach(function (i) { if (!seen.has(i)) { seen.add(i); i.addEventListener('midimessage', wakeOn); } });
    };
    nav.requestMIDIAccess = function (o) {
      return rma(o).then(function (acc) { try { hook(acc); acc.addEventListener('statechange', function () { hook(acc); }); } catch (e) {} return acc; });
    };
  }

  /* Knobs the rack can play (automation lanes and mod nodes). Each machine lists its knobs in its adapter:
       knobs: [{ k, name, grp, fmt, get, to, step }]
         k     its key in a saved song (letters, digits, _ and .): never rename one
         name  what the panel calls it; grp = the panel section (or the drum voice) it sits in
         get() where the hand left it, 0..1 (never the automated value); fmt(n) = that position as text with its unit
         to(n) the value the engine takes for position n (left out: n itself); step = how many positions a switch has
       autoSend(ops): ops for the engine's RackAuto, [key, frame, engine value, flags] (frame null = let go of the knob)
       autoAhead: seconds this machine reads its knobs ahead of the sound, when it schedules hits on the page
       autoShow(k, n): optional, draws knob k at n on the panel (n null: back to get()), without storing or sending it
     The panel calls RACK.knob(k) when a HAND moves a knob (not a load, a dice roll or autoShow), after the engine got the new value:
     that writes the lane while Rec is on and pauses it otherwise. RACK.knob(k, true) = a click, not a drag.
     RackAuto is the engine's side. It runs in the machine's worklet (put RACK.autoSrc in front of the worklet's source) or on the page.
       new RackAuto(get, set)  get(key) = the engine's own value, set(key, v) = play v
       put(ops, now, rate)     takes the rack's ops; frames as the engine counts them
       tick(frame)             once per control block: moves every automated knob to where it is at `frame`; true if one moved
       at(key, frame)          the value there, or undefined when the knob is not automated (for hits scheduled ahead)
       own(key, v)             the hand's new value for key: true = kept for later, the lane holds the knob now
       reload(only)            the engine's values were replaced (a preset, a pattern load): keep them as the hand's; only(key) = which ones */
  class RackAuto {
    constructor(get, set) { this.g = get; this.s = set; this.m = new Map(); }
    val(a, f) {
      let f0 = a.f, v0 = a.v;
      for (const q of a.q) { if (q[0] > f) return q[2] || !(q[0] > f0) ? v0 : v0 + (q[1] - v0) * Math.max(0, f - f0) / (q[0] - f0); f0 = q[0]; v0 = q[1]; }
      return v0;
    }
    // flags: 1 = drop what was planned from this frame on and hold there (the next op ramps on), 2 = a switch: jumps at its frame
    put(ops, now, rate) {
      for (const [k, f, v, c] of ops) {
        let a = this.m.get(k);
        if (f == null) {   // let go: back to the hand's value over 8 ms
          if (a) { a.z = true; const h = this.val(a, now); a.f = now; a.v = h; a.q = [[now + rate * 0.008, a.b, a.d]]; }
          continue;
        }
        if (!a) { const b = this.g(k); if (b === undefined) continue; a = { b, f: Math.min(f, now), v: b, c: b, q: [], z: false, d: 0 }; this.m.set(k, a); }
        if (a.z) { a.z = false; a.v = this.val(a, now); a.f = now; a.q = []; }
        a.d = c & 2;
        if (c & 1) {
          const h = this.val(a, f), q = a.q;
          while (q.length && q[q.length - 1][0] >= f) q.pop();
          if (f > a.f) q.push([f, h, a.d]);
        } else {
          const l = a.q.length ? a.q[a.q.length - 1][0] : a.f;
          a.q.push([Math.max(f, l), v, a.d]);
          if (a.q.length > 4096) { const x = a.q.shift(); a.f = x[0]; a.v = x[1]; }   // an engine at rest takes no ticks
        }
      }
    }
    tick(f) {
      let ch = false;
      for (const [k, a] of this.m) {
        let i = 0; while (i < a.q.length && a.q[i][0] <= f) i++;
        if (i) { a.f = a.q[i - 1][0]; a.v = a.q[i - 1][1]; a.q.splice(0, i); }
        const end = a.z && !a.q.length, v = end ? a.b : this.val(a, f);
        if (end) this.m.delete(k);
        if (end || v !== a.c) { a.c = v; this.s(k, v); ch = true; }   // the last call always comes, so a machine can clear what it laid over the knob
      }
      return ch;
    }
    at(k, f) { const a = this.m.get(k); return a ? this.val(a, f) : undefined; }
    own(k, v) { const a = this.m.get(k); if (!a) return false; a.b = v; if (a.z) a.q = a.q.map(q => [q[0], v, q[2]]); return true; }
    reload(only) { for (const [k, a] of this.m) { if (only && !only(k)) continue; const b = this.g(k); if (b === undefined) this.m.delete(k); else { a.b = b; a.c = NaN; if (a.z) a.q = a.q.map(q => [q[0], b, q[2]]); } } }
  }
  W.RackAuto = RackAuto;

  var map = function () { return H.map; };
  W.RACK = {
    id: me,
    linked: function () { return H.linked(me); },
    playing: function () { return H.playing; },
    visible: function () { return H.visible(me); },
    outDelay: function () { return H.outDelay ? H.outDelay() : 0; },
    bpm: function () { return H.bpm; },
    timeAt: function (p) { return map().timeAt(p); },
    posAt: function (t) { return map().posAt(t); },
    adv: function (t, n) { var m = map(); return m.timeAt(m.posAt(t) + n); },
    segs: function (t) { return H.segs(t); },
    // the rack swing for this machine: swing() = 0 (off: the machine's own) or how late every second 16th comes, up to .5 of a 16th;
    // swung(t) = seconds to add to a step on the grid at time t, or null while it is off
    swing: function () { return H.swingOf ? H.swingOf(me) : 0; },
    swung: function (t) { return H.swung ? H.swung(me, t) : null; },
    nextGrid: function (t, q) { return H.nextGrid(t, q); },
    toggle: function () { H.localToggle(me); },
    rejoin: function () { H.rejoin(me); },
    register: function (a) { H.register(me, a, W); },
    // the shared room: fxSend('reverb') is where this machine's own reverb sends go while onFx says { reverb: true }.
    // Super lean: fxSend('delay') is where its own echo sends go while onFx says { delay: true }, and { bare: true } means its
    // glue, look-ahead limiter and output clip step aside for the rack's Master (only ever changes while the rack is stopped)
    fxSend: function (kind) { return H.fxSend ? H.fxSend(me, kind) : null; },
    onFx: function (fn) { if (H.onFx) H.onFx(me, fn); },
    // a machine with an input: listen('all' | a machine id | '') returns the node to plug into it; sources() lists who is on the canvas
    listen: function (src) { return H.listen ? H.listen(me, src) : null; },
    sources: function () { return H.sources ? H.sources(me) : []; },
    // a machine with an audio In (a plug port on its node): plugged() names the machines wired into it; lineUp() is how many
    // frames the rack holds the other machines back, so its own voice starts that much later and lands with them
    plugged: function () { return H.plugged ? H.plugged(me) : []; },
    lineUp: function () { return H.lineUp ? H.lineUp() : 0; },
    // an audio track's panel: the rack owns the input, the tape and the recorder (see "audio tracks" in the rack page)
    audio: function () { return H.audio ? H.audio(me) : null; },
    // Lean: lean() is the rack's switch; onLean(fn) is called now and on every change with true / false
    lean: function () { return !!(H.lean && H.lean()); },
    onLean: function (fn) { if (H.onLean) H.onLean(me, fn); },
    // a machine whose notes are made inside one worklet calls note() as it schedules each, so a resting channel wakes in time
    note: function () { if (H.note) H.note(me); },
    // note wires: notes({ k: 'on' | 'off', n, v, t }) for each note this machine schedules, while the rack listens (adapter.noteListen)
    notes: function (e) { if (H.notesOut) H.notesOut(me, e); },
    // automated knobs (see RackAuto above)
    autoSrc: 'const RackAuto=' + RackAuto.toString() + ';\n',
    knob: function (k, tap) { if (H.knobMoved) H.knobMoved(me, k, !!tap); },
    // the rack key: key() = { on, root, ivs, name } set on the Clock (on: false = no rack key). The rack keeps this machine's
    // notes in that key (or a section's own key) through the adapter's key() / keyMap() / adopt(); rekey() = "my own key changed"
    key: function () { return H.keyInfo ? H.keyInfo() : { on: false }; },
    rekey: function () { if (H.rekey) H.rekey(me); },
    // the scale in `list` (arrays of intervals) closest to `ivs`: same notes first, then fewest extra or missing
    nearestScale: function (ivs, list) {
      var best = 0, bs = -1e9;
      for (var i = 0; i < list.length; i++) {
        var a = list[i], s = 0;
        for (var k = 0; k < 12; k++) { var x = ivs.indexOf(k) >= 0, y = a.indexOf(k) >= 0; s += x && y ? 2 : x || y ? -1 : 0; }
        if (a.length === ivs.length) s += 0.5;
        if (s > bs) { bs = s; best = i; }
      }
      return best;
    },
    // the small "plays in" badge in the corner of this machine's page, shown from audio time t
    _kb: function (lab, t) { kbAt(lab, t); },
  };

  // the key badge: what the rack's key does to this machine, changing on the bar it starts
  var kb = null, kbT = [];
  function kbShow(lab) {
    if (!document.body) return;
    if (!kb) {
      kb = document.createElement('div');
      kb.setAttribute('role', 'status');
      kb.title = 'Set by the rack key (Clock node) or the section playing';
      kb.style.cssText = 'position:fixed;right:10px;bottom:10px;z-index:2147483000;pointer-events:none;font:600 9px/1.2 ui-monospace,"Martian Mono",monospace;letter-spacing:.08em;text-transform:uppercase;background:#141412;color:#f5f4ef;padding:5px 8px;border-left:3px solid #f2d230;max-width:60vw;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';
      document.body.appendChild(kb);
    }
    kb.textContent = lab || '';
    kb.hidden = !lab;
  }
  function kbAt(lab, t) {
    var now = H.ctx ? H.ctx.currentTime : 0, ms = t != null && t > now ? (t - now) * 1000 : 0;
    kbT = kbT.filter(function (x) { if (x.t >= (t || 0)) { clearTimeout(x.id); return false; } return true; });
    if (!ms) { kbShow(lab); return; }
    var o = { t: t }; o.id = setTimeout(function () { kbT = kbT.filter(function (x) { return x !== o; }); kbShow(lab); }, ms); kbT.push(o);
  }

  // full screen: the rack calls __rackFill(true) when this page takes the whole screen, and __rackFill(false) after.
  // 1. Layout columns held to a max-width (760 to 1600 px) let go of it, so a panel spreads edge to edge.
  // 2. A page built as one fixed-size instrument (a hardware face, a sampler window) says so with
  //    <meta name="rack-fill" content="scale">, and is scaled up instead: as large as fits the screen's width without
  //    growing past the screen's height. A page whose content still sits in a narrow column after step 1 is scaled the same way.
  var fill = null;
  var depthOk = function (e) { for (var n = 0; e && e !== document.body; e = e.parentElement) if (++n > 5) return false; return true; };
  W.__rackFill = function (on) {
    if (!document.body) return;
    var de = document.documentElement;
    if (on && !fill) {
      fill = { els: [], zoom: de.style.zoom };
      var mt = document.querySelector('meta[name="rack-fill"]'), scaleOnly = !!(mt && /scale/.test(mt.content || ''));
      var vw = de.clientWidth || W.innerWidth, vh = de.clientHeight || W.innerHeight;
      var all = document.body.querySelectorAll('*'), list = [document.body];
      for (var i = 0; i < all.length; i++) if (depthOk(all[i])) list.push(all[i]);
      for (var a = 0; a < list.length; a++) {
        var e = list[a], cs = W.getComputedStyle(e), mw = parseFloat(cs.maxWidth);
        if (scaleOnly || !(mw >= 480) || cs.position === 'fixed' || cs.position === 'absolute' || cs.display === 'none') continue;
        if (e.getBoundingClientRect().width < Math.min(mw, vw) * 0.95) continue;   // not held by its max-width
        fill.els.push([e, e.style.getPropertyValue('max-width'), e.style.getPropertyPriority('max-width')]);
      }
      for (var j = 0; j < fill.els.length; j++) fill.els[j][0].style.setProperty('max-width', 'none', 'important');
      // what is left: how wide the content really is
      var lo = 1e9, hi = -1e9, top = 1e9, bot = 0, kids = document.body.children;
      for (var b = 0; b < kids.length; b++) {
        var cs2 = W.getComputedStyle(kids[b]), pinned = cs2.position === 'fixed' || cs2.position === 'absolute';
        var r = kids[b].getBoundingClientRect();
        if (cs2.display === 'none' || r.width < 40 || r.height < 20) continue;
        if (pinned && !(scaleOnly && r.width >= 200 && r.height >= 200)) continue;   // a scaled page's window may be pinned in the middle
        if (r.left < lo) lo = r.left; if (r.right > hi) hi = r.right; if (r.bottom + W.scrollY > bot) bot = r.bottom + W.scrollY; if (r.top + W.scrollY < top) top = r.top + W.scrollY;
      }
      var cw = hi - lo, ch = Math.max(bot - Math.max(0, top), 1) + 24;
      if (cw > 100 && cw < vw * 0.85) {
        var z = Math.min(vw * 0.97 / cw, Math.max(1, vh / ch));
        if (z > 1.05) de.style.zoom = String(Math.round(z * 100) / 100);
      }
      de.classList.add('rack-full');
    } else if (!on && fill) {
      for (var k = 0; k < fill.els.length; k++) { var f = fill.els[k]; if (f[1]) f[0].style.setProperty('max-width', f[1], f[2]); else f[0].style.removeProperty('max-width'); }
      de.style.zoom = fill.zoom || '';
      fill = null;
      de.classList.remove('rack-full');
    }
    fillBusy = true; try { W.dispatchEvent(new Event('resize')); } catch (e) {} fillBusy = false;
  };
  // the window grows when the browser goes full screen (after the fill was measured) or is resized: measure again
  var fillBusy = false, fillT = 0;
  W.addEventListener('resize', function () { if (fillBusy || !fill) return; clearTimeout(fillT); fillT = setTimeout(function () { if (fill) { W.__rackFill(false); W.__rackFill(true); } }, 150); });
  // Esc inside the machine leaves full screen too (the key never reaches the rack page while the machine has focus)
  W.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || e.defaultPrevented || !H.fsOn || !H.fsOn()) return;   // bubble phase: an Esc the page used (closing its own dialog or menu) doesn't also leave full screen
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    H.fsExit();
  });

  // tempo moves made on the machine itself go to the whole rack
  setInterval(function () {
    var a = H.adapter(me);
    // the machine's own key (the one its notes are written in) changed, from its panel, a load or an undo: the rack re-maps
    if (a && a.key && H.rekey) { var k = ''; try { k = JSON.stringify(a.key()); } catch (e) {} if (k !== a._key) { var first = a._key == null; a._key = k; if (!first) H.rekey(me); } }
    if (!a || !a.getTempo || !H.linked(me)) return;
    var v = +a.getTempo();
    if (!v || Math.abs(v - (a._last || 0)) <= 0.05) return;
    // a machine that is still loading its saved state does not get to set the rack tempo
    if (H.win.performance.now() - (a._regT || 0) < 4000) { H.reapply(me); return; }
    a._last = v; H.localTempo(me, v);
  }, 150);
})();
