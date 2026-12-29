// Every check in one go: node test/run.mjs [name …]. Serves the repo itself, runs JOBS (3) at a time, exits 1 when anything failed.
// A check that fails is run once more on its own (audio timing on a busy computer); it only counts as passed when that is clean, and says so.
import http from 'http'; import fs from 'fs'; import path from 'path'; import { spawn } from 'child_process';
const T = path.dirname(new URL(import.meta.url).pathname), ROOT = path.dirname(T), JOBS = +process.env.JOBS || 3, only = process.argv.slice(2);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.md': 'text/plain', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  let f = path.join(ROOT, path.normalize(decodeURIComponent(q.url.split('?')[0]))); if (!f.startsWith(ROOT)) { r.writeHead(403).end(); return; }
  if (f.endsWith('/')) f += 'index.html';
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404).end(); return; } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); });
});
await new Promise(r => srv.listen(0, '127.0.0.1', r));
const PORT = srv.address().port, SKIP = /^(run|pw|distortion-ref|knobs)\.mjs$/;   // knobs: minutes long, run it by hand after touching a machine's knobs
let list = [...fs.readdirSync(T).filter(f => f.endsWith('.mjs') && !SKIP.test(f)), ...fs.readdirSync(T + '/regress').filter(f => f.endsWith('.mjs') && !/lib\.mjs$/.test(f)).map(f => 'regress/' + f)];
if (only.length) list = list.filter(f => only.some(o => f.includes(o)));
const one = f => new Promise(res => {
  const t = Date.now(), p = spawn(process.execPath, [path.join(T, f), String(PORT)], { cwd: ROOT }); let out = '';
  p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  const k = setTimeout(() => { out += '\nTIMED OUT'; p.kill('SIGKILL'); }, 240000);
  p.on('close', c => { clearTimeout(k); res({ f, ok: c === 0, out, s: Math.round((Date.now() - t) / 1000) }); });
});
const bad = [], todo = list.slice();
await Promise.all(Array.from({ length: JOBS }, async () => { while (todo.length) { const r = await one(todo.shift()); console.log((r.ok ? 'pass  ' : 'FAIL  ') + r.f + ' (' + r.s + ' s)'); if (!r.ok) bad.push(r); } }));
const still = [];
for (const b of bad) { const r = await one(b.f); if (r.ok) console.log('pass on the second try: ' + b.f + '\n' + b.out.split('\n').filter(l => /FAIL|rror/.test(l)).slice(0, 5).join('\n')); else { still.push(r); console.log('---- ' + r.f + '\n' + r.out.slice(-2500)); } }
console.log(still.length ? still.length + ' of ' + list.length + ' failed: ' + still.map(r => r.f).join(', ') : 'All ' + list.length + ' checks passed.');
srv.close(); process.exit(still.length ? 1 : 0);
