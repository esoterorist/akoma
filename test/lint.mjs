// Mistakes a parser can find (a name that does not exist, a const assigned to, a duplicate key …) in every script of the rack and its machines: node test/lint.mjs
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { execSync } from 'child_process';
const ROOT = path.dirname(path.dirname(new URL(import.meta.url).pathname));
let Linter; for (const b of [ROOT, () => execSync('npm root -g').toString().trim()]) { try { const d = typeof b === 'string' ? b + '/node_modules' : b(); Linter = createRequire(d + '/x.js')('eslint').Linter; break; } catch (e) {} }
if (!Linter) { console.error('ESLint is not installed: npm i --no-save eslint'); process.exit(2); }
const G = {}; for (const n of ('window document navigator location localStorage sessionStorage indexedDB console setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame performance fetch URL URLSearchParams Blob File FileReader Worker '
  + 'AudioContext OfflineAudioContext AudioWorkletNode AudioWorkletProcessor WaveShaperNode DynamicsCompressorNode registerProcessor currentTime currentFrame sampleRate AudioBuffer GainNode DelayNode AudioNode AudioParam Audio Image Path2D ResizeObserver IntersectionObserver MutationObserver '
  + 'CustomEvent Event KeyboardEvent PointerEvent MouseEvent WheelEvent HTMLElement Element Node getComputedStyle getSelection matchMedia atob btoa TextEncoder TextDecoder MediaRecorder MediaStream queueMicrotask structuredClone crypto DOMException caches self parent postMessage addEventListener removeEventListener '
  + 'innerWidth innerHeight devicePixelRatio history WebAssembly MessageChannel BroadcastChannel CompressionStream DecompressionStream Response Request RTCPeerConnection CSS visualViewport requestIdleCallback DOMParser dispatchEvent DOMMatrix OffscreenCanvas ImageData '
  + 'RACK RACK_HOST RackAuto StemSplit HXT_CORE AYD RKM RKEY RK101 module').split(' ')) G[n] = 'readonly';
const rules = {}; for (const r of ['no-undef', 'no-dupe-keys', 'no-dupe-args', 'no-dupe-else-if', 'no-dupe-class-members', 'no-duplicate-case', 'no-const-assign', 'no-func-assign', 'no-unreachable', 'no-unsafe-negation', 'no-unsafe-optional-chaining', 'use-isnan', 'valid-typeof', 'no-import-assign', 'no-compare-neg-zero', 'getter-return', 'no-this-before-super', 'no-invalid-regexp']) rules[r] = 'error';
rules['no-redeclare'] = ['error', { builtinGlobals: false }];
const files = ['index.html', 'link.js', 'rack-client.js', 'render.js', 'stem.js', ...fs.readdirSync(ROOT + '/dev').filter(f => f.endsWith('.html')).map(f => 'dev/' + f), ...fs.readdirSync(ROOT + '/dev/hextrig/js').map(f => 'dev/hextrig/js/' + f)];
let bad = 0; const L = new Linter({ configType: 'flat' });
for (const f of files) {
  let s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  if (f.endsWith('.html')) { let o = '', last = 0; for (const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) { if (/\bsrc=|json|text\/(?!java)/.test(m[1])) continue; const a = m.index + m[0].indexOf('>') + 1; o += s.slice(last, a).replace(/[^\n]/g, '') + m[2]; last = a + m[2].length; } s = o; }
  for (const m of L.verify(s, [{ languageOptions: { ecmaVersion: 2024, sourceType: /hextrig/.test(f) ? 'module' : 'script', globals: G }, linterOptions: { reportUnusedDisableDirectives: 'off' }, rules }], { filename: 'x.js' })) { bad++; console.log(`FAIL ${f}:${m.line} ${m.message}`); }
}
console.log(bad ? bad + ' problems' : 'ok   ' + files.length + ' files'); process.exit(bad ? 1 : 0);
