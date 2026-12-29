// Playwright, wherever it is installed: this folder's node_modules (npm i --no-save playwright-core), PLAYWRIGHT=path, or the usual places.
let m = null;
for (const p of [process.env.PLAYWRIGHT, 'playwright', 'playwright-core', '/opt/node-tools/node_modules/playwright/index.mjs'].filter(Boolean)) { try { m = await import(p); break; } catch (e) {} }
if (!m) { console.error('Playwright is not installed: npm i --no-save playwright-core'); process.exit(2); }
export const chromium = m.chromium || m.default.chromium;
