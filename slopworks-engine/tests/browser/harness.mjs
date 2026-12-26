// Opens a test page in a real browser. The page comes from tests/browser/<name>.page.ts, bundled into dist/browser.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..'), dist = join(root, 'dist');
const { chromium } = createRequire(import.meta.url)('playwright');
export const shots = join(dist, 'shots'); mkdirSync(shots, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
/** The machines of GitHub are several times slower, above all at drawing. So whatever a test waits for may take this many times longer there. */
export const patience = process.env.CI ? 6 : 1;
let server, browser;
async function start() {
  if (server) return;
  server = createServer(async (q, s) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname), page = /^\/page\/(\w+)$/.exec(path), file = normalize(join(dist, path));
    if (page) { s.writeHead(200, { 'content-type': 'text/html' }); s.end(`<!doctype html><meta charset="utf-8"><title>${page[1]}</title><body style="margin:0;background:#222"><script src="/browser/${page[1]}.page.js"></script>`); return; }
    if (path === '/favicon.ico') { s.writeHead(204); s.end(); return; }
    if (!file.startsWith(dist) || !existsSync(file)) { s.writeHead(404); s.end(); return; }
    s.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); s.end(await readFile(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const own = '/opt/pw-browsers/chromium';
  browser = await chromium.launch({ ...existsSync(own) && !process.env.CI ? { executablePath: own } : {}, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'] });
}
/** `problems` collects everything the page complains about. */
export async function open(path, { width = 640, height = 480, context } = {}) {
  await start();
  const ctx = context ?? await browser.newContext({ viewport: { width, height } }), page = await ctx.newPage(), problems = [];
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader|ReadPixels|willReadFrequently/i.test(m.text())) problems.push(m.text()); }); page.on('pageerror', e => problems.push(String(e.stack ?? e)));
  await page.goto(path.startsWith('file:') ? path : `http://127.0.0.1:${server.address().port}${path}`);
  return { page, problems, context: ctx, shot: name => page.screenshot({ path: join(shots, name + '.png') }) };
}
/** Moves a captured mouse by so many pixels. The page gets the events directly, because some browsers without a screen put the pointer back into the corner after each simulated move. */
export const nudge = (page, dx, dy, steps = 4) => page.evaluate(([dx, dy, n]) => { for (let i = 0; i < n; i++) window.dispatchEvent(new MouseEvent('mousemove', { movementX: dx / n, movementY: dy / n })); }, [dx, dy, steps]);
export async function close() { await browser?.close(); await new Promise(r => server ? server.close(r) : r()); }
