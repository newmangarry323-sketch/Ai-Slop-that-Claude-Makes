// Takes the pictures for the start screen of the editor, the README and the guide, with the finished pages in a real browser.
// Usage: node tools/build.mjs all, then: node tools/pictures.mjs [starts | night | day | far | icon]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { editor } from '../tests/browser/person.mjs';
import { close, open } from '../tests/browser/harness.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), STARTS = join(root, 'src/editor/pictures'), DOCS = join(root, 'docs/pictures'), only = process.argv[2];
for (const d of [STARTS, DOCS]) mkdirSync(d, { recursive: true });

/** Keeps what the page shows as a small .webp file. */
async function keep(page, file, width, height) {
  const png = (await page.screenshot()).toString('base64');
  const data = await page.evaluate(async ([png, w, h]) => { const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob()), c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, w, h); return c.toDataURL('image/webp', 0.86); }, [png, width, height]);
  const bytes = Buffer.from(data.split(',')[1], 'base64'); writeFileSync(file, bytes); console.log(`${file.slice(root.length + 1)}: ${Math.round(bytes.length / 1024)} KB`);
}

// --- the game ------------------------------------------------------------------------------------

/** Starts a world, sets the stage, waits a moment, stops the time and takes the picture. */
async function game(file, { seed = 5, x = 0, z = 0, time, yaw, pitch = 2, bag = [], build, then, wait = 600, start }) {
  const { page, problems } = await open('/SlopcraftZ.html', { width: 256, height: 144 }), ask = (f, ...a) => page.evaluate(([f, a]) => { const g = window.game, m = g.kind('GameManager')?.Instance; return (0, eval)(`(${f})`)({ g, m, V: g.scene.roots[0]?.transform.position.constructor, kind: n => g.kind(n) }, ...a); }, [f.toString(), a]);
  const until = async f => { const end = Date.now() + 60000; while (!(await ask(f))) { if (Date.now() > end) throw new Error(`waited too long for ${f}`); await page.waitForTimeout(100); } };
  await page.waitForFunction(() => window.game?.scene?.name === 'Title', null, { timeout: 60000 });
  await ask(({ g, kind }, seed) => { kind('Settings').View = 7; const G = kind('GameManager'); G.mode = 0; G.continueSaved = false; G.newSeed = seed; g.start(g.project.scenes().find(s => /World/.test(s.path)).id); }, seed);
  await until(({ m }) => { if (m?.world) m.world.loadTime = 2000; return m?.view === 1; }); await ask(({ m }) => { m.spawner.enabled = false; });
  if (x) await ask(({ m, V }, x, z) => { const w = m.world, y = 42; w.LoadNow(new V(x, 0, z), 3); for (let i = -3; i < 2; i++) for (let k = -2; k < 3; k++) { for (let j = y - 3; j < y; j++) w.SetBlock(x + i, j, z + k, w.blocks.Find('Basalt')); for (let j = y; j < y + 4; j++) w.SetBlock(x + i, j, z + k, 0); } m.player.Teleport$Vector3(new V(x + 0.5, y + 0.1, z + 0.5)); }, x, z); await ask(({ g }) => { g.clock.scale = 8; }); await page.waitForTimeout(3500); // until the name of the zone is gone, and the air has its colour
  await ask(({ g, m, kind }, time, yaw, pitch, bag) => { g.clock.scale = 1; m.sky.time = time; m.player.Look$float$float(yaw, pitch); for (const [name, n] of bag) m.bag.Add$Item$int$int$int(kind('Items').Find$string(name), n, 0, 12); }, time, yaw, pitch, bag);
  if (build) await ask(build); await until(({ m }) => m.world.progress >= 1); await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(1500); if (then) await ask(then); await page.waitForTimeout(wait);
  await ask(({ g }) => { g.clock.scale = 0; for (const e of document.querySelectorAll('.hint')) e.remove(); }); await page.waitForTimeout(700); await keep(page, join(DOCS, file), 1280, 720);
  if (start) { await ask(({ m, kind }) => { for (const g of m.gameObject.scene.GetRootGameObjects()) if (g.GetComponentInChildren(kind('Hud'))) g.GetComponentInChildren(kind('Hud')).enabled = false; }); await page.waitForTimeout(700); await keep(page, join(STARTS, start), 480, 270); }
  if (problems.length) console.log(problems.slice(0, 5));
}
/** A hut on the left, with light in it. The player looks along z. */
const hut = ({ m }) => {
  const w = m.world, B = n => w.blocks.Find(n), p = m.player.transform.position, x0 = Math.floor(p.x), z0 = Math.floor(p.z), g = Math.floor(p.y + 0.1), put = (x, y, z, b) => w.SetBlock(x0 + x, g + y, z0 + z, b);
  for (let x = -10; x < 9; x++) for (let z = -1; z < 15; z++) { for (let y = 0; y < 9; y++) put(x, y, z, 0); for (let y = -4; y < -1; y++) put(x, y, z, B('Dirt')); put(x, -1, z, B('Grass')); }
  const X = -7, Z = 6, W = 6, D = 5;
  for (let x = 0; x < W; x++) for (let z = 0; z < D; z++) { const side = x === 0 || x === W - 1 || z === 0 || z === D - 1, corner = (x === 0 || x === W - 1) && (z === 0 || z === D - 1); put(X + x, -1, Z + z, B('Planks')); if (side) for (let y = 0; y < 3; y++) put(X + x, y, Z + z, corner ? B('Log') : B('Planks')); }
  for (let k = 0; k < 3; k++) for (let x = k - 1; x < W + 1 - k; x++) for (let z = -1; z < D + 1; z++) put(X + x, 3 + k, Z + z, B('Stone bricks'));
  for (const [x, y, z, n] of [[3, 0, 0, ''], [3, 1, 0, ''], [1, 1, 0, 'Glass'], [4, 1, 0, 'Glass'], [W - 1, 1, 2, 'Glass'], [2, 0, 3, 'Torch'], [4, 0, 3, 'Torch'], [2, 0, -1, 'Torch']]) put(X + x, y, Z + z, n ? B(n) : 0);
  for (const [x, z, n] of [[2, 10, 'Torch'], [5, 6, 'Torch'], [-1, 3, 'Tall grass'], [-2, 4, 'Red flower'], [3, 4, 'Tall grass'], [6, 9, 'Tall grass'], [4, 11, 'Blue flower']]) put(x, 0, z, B(n));
};
const zombies = ({ m, V }) => { const p = m.player.transform.position; for (const [k, x, z] of [['Zombie', 1.2, 6.2], ['Zombie', 3.1, 8.4], ['Runner', -0.9, 10], ['Brute', 5.2, 11]]) m.spawner.Create$string$Vector3(k, new V(p.x + x, p.y + 0.1, p.z + z)); for (const c of m.gameObject.scene.GetRootGameObjects()) if (/Zombie|Runner|Brute/.test(c.name)) c.transform.LookAt$Vector3?.(p); };

/** The dragon, in front of whoever looks along x. */
const dragon = ({ m, V }) => { m.spawner.CreateDragon(); for (const c of m.gameObject.scene.GetRootGameObjects()) if (/Dragon/.test(c.name)) { const p = m.player.transform.position; c.transform.position = new V(p.x + 15, p.y + 8, p.z + 3); } };

/** The icon of the Windows program: the little cube of the editor in all sizes that Windows wants. */
async function icon() {
  const svg = /rel="icon" href="([^"]+)"/.exec(readFileSync(join(root, 'dist/SlopworksEditor.html'), 'utf8'))[1], sizes = [16, 20, 24, 32, 40, 48, 64, 256], { page } = await open('/page/none');
  const all = await page.evaluate(async ([svg, sizes]) => { const i = new Image(); i.src = svg; await i.decode(); return sizes.map(n => { const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); x.drawImage(i, 0, 0, n, n); return n === 256 ? c.toDataURL('image/png').split(',')[1] : [...x.getImageData(0, 0, n, n).data]; }); }, [svg, sizes]);
  // Small pictures are kept the old way (upside down, blue first, and an empty mask behind), the big one as a .png.
  const files = sizes.map((n, k) => {
    if (n === 256) return Buffer.from(all[k], 'base64'); const mask = Math.ceil(n / 32) * 4 * n, b = Buffer.alloc(40 + n * n * 4 + mask), d = all[k]; b.writeUInt32LE(40, 0); b.writeInt32LE(n, 4); b.writeInt32LE(n * 2, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(32, 14); b.writeUInt32LE(n * n * 4 + mask, 20);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const from = (y * n + x) * 4, to = 40 + ((n - 1 - y) * n + x) * 4; b[to] = d[from + 2]; b[to + 1] = d[from + 1]; b[to + 2] = d[from]; b[to + 3] = d[from + 3]; } return b;
  });
  const head = Buffer.alloc(6 + 16 * sizes.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let at = head.length;
  sizes.forEach((n, k) => { const e = 6 + 16 * k; head[e] = head[e + 1] = n % 256; head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); head.writeUInt32LE(files[k].length, e + 8); head.writeUInt32LE(at, e + 12); at += files[k].length; });
  const ico = Buffer.concat([head, ...files]); writeFileSync(join(root, 'windows/icon.ico'), ico); console.log(`windows/icon.ico: ${Math.round(ico.length / 1024)} KB`);
}

const parts = {
  icon,
  night: () => game('night.webp', { time: 0.772, yaw: 0, bag: [['Pistol', 1], ['Iron machete', 1], ['Iron pickaxe', 1], ['Torch', 24], ['Planks', 48], ['Bullets', 60]], build: hut, then: zombies, start: 'slopcraft.webp' }),
  day: () => game('day.webp', { seed: 12, time: 0.4, yaw: 90, bag: [['Stone pickaxe', 1], ['Wooden machete', 1], ['Log', 9], ['Torch', 6]] }),
  far: () => game('scorched.webp', { x: 1068, z: -30, time: 0.725, yaw: 80, pitch: -4, bag: [['Rifle', 1], ['Crystal machete', 1], ['Grenade', 8], ['Torch', 30], ['Stone bricks', 64], ['Bullets', 90]], then: dragon }),
  async starts() {
    for (const [id, name, view] of [['first-person', 'First person', { at: [2, 1, 5], yaw: 25, pitch: 12, distance: 14 }], ['block-world', 'Block world', { at: [0.5, 0, 0.5], yaw: 200, pitch: 13, distance: 16 }]]) {
      const me = await editor({ width: 1280, height: 720 }); await me.newProject(name, 'Picture');
      const data = await me.ask(v => {
        const { viewport, ed } = window.editor, c = viewport.camera, w = [...ed.engine.scene.objects()].flatMap(g => g._components).find(c => c.LoadNow), V = c.at.constructor;
        if (w) { w.LoadNow(new V(v.at[0], 0, v.at[2]), w.viewDistance + 2); w.loadTime = 1e5; v.at[1] = w.GetHeight(0, 0) + 3; } c.restore({ ...c.save(), ...v }); return viewport.snapshot(480, 270, true);
      }, view), bytes = Buffer.from(data.split(',')[1], 'base64'); writeFileSync(join(STARTS, `${id}.webp`), bytes); console.log(`src/editor/pictures/${id}.webp: ${Math.round(bytes.length / 1024)} KB`);
    }
  },
};
for (const [n, f] of Object.entries(parts)) if (!only || only.split(',').includes(n)) await f();
await close(); process.exit(0);
