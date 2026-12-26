// Build and test tool. Usage: node tools/build.mjs <command> [filter]
//   all                     everything there is, into dist/
//   test [filter]           bundle tests/*.test.ts and run them with Node's test runner
//   browser-tests [filter]  the same for tests/browser, in a real browser (needs Playwright)
//   game <name>             make a finished game out of games/<name>, or another folder: dist/<Title>.html
//   unpack <file> <name>    turn a project file that was saved in the editor into the folder games/<name>
//   textures                draw the pictures, models and the font of the games and templates again (tools/textures.ts and others)
//   core                    compile the Rust part (core/) to core/slopcore.wasm. Needs Rust; everything else doesn't
//   check-core              is core/slopcore.wasm made from the Rust code that is there now?
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

export const common = {
  bundle: true,
  target: 'es2022',
  loader: { '.cs': 'text', '.css': 'text', '.glsl': 'text', '.vert': 'text', '.frag': 'text', '.wasm': 'binary' },
  logLevel: 'warning',
  absWorkingDir: root,
};

/** Runs test files, `together` of them at the same time. */
const report = (files, together) => {
  const run = spawnSync(process.execPath,
    // Without helper threads for clearing memory: the other test files need those processor cores.
    ['--enable-source-maps', '--single-threaded-gc', '--test', `--test-concurrency=${together}`, '--test-reporter=dot', '--test-reporter-destination=stdout',
      '--test-reporter=' + join(root, 'tools/summary-reporter.mjs'), '--test-reporter-destination=stdout', ...files],
    { stdio: 'inherit', cwd: root });
  process.exitCode = run.status ?? 1;
};

async function runTests(filter) {
  const dir = join(root, 'tests');
  const files = readdirSync(dir).filter(f => f.endsWith('.test.ts') && (!filter || f.includes(filter)));
  if (!files.length) throw new Error(`no tests match "${filter}"`);
  const out = join(dist, 'tests');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  await build({
    ...common,
    entryPoints: files.map(f => join(dir, f)),
    outdir: out,
    outExtension: { '.js': '.mjs' },
    format: 'esm',
    platform: 'node',
    sourcemap: 'inline',
  });
  report(files.map(f => join(out, f.replace(/\.ts$/, '.mjs'))), availableParallelism());
}

/** Pages for the browser tests: tests/browser/<name>.page.ts. */
async function browserTests(filter) {
  const dir = join(root, 'tests/browser'), all = readdirSync(dir);
  const files = all.filter(f => f.endsWith('.test.mjs') && (!filter || f.includes(filter)));
  if (!files.length) throw new Error(`no browser tests match "${filter}"`);
  await build({ ...common, entryPoints: all.filter(f => f.endsWith('.page.ts')).map(f => join(dir, f)), outdir: join(dist, 'browser'), format: 'iife', platform: 'browser', sourcemap: 'inline' });
  report(files.map(f => join(dir, f)), Math.max(1, availableParallelism() - 1));
}

// --- games -------------------------------------------------------------------------------------

/** The tools that are written in TypeScript, as something Node can run. */
let made;
const tools = async () => { const outfile = join(dist, 'tools.mjs'); made ??= build({ ...common, entryPoints: [join(root, 'tools/index.ts')], outfile, format: 'esm', platform: 'node', sourcemap: 'inline' }).then(() => import(pathToFileURL(outfile))); return made; };
/** The engine without the editor: what every finished game carries. */
async function player() { const outfile = join(dist, 'player.js'); await build({ ...common, entryPoints: [join(root, 'src/player/player.ts')], outfile, format: 'iife', platform: 'browser', minify: true, legalComments: 'none' }); return readFileSync(outfile, 'utf8'); }
async function game(name = 'slopcraft') {
  const [t, js] = await Promise.all([tools(), player()]), project = new t.Project(t.readFolder(join(root, name.includes('/') ? name : `games/${name}`))), built = t.compileProject(project);
  for (const d of built.diagnostics) console.error(`${d.file}:${d.line}:${d.col} ${d.severity} ${d.code}: ${d.message}`); if (built.diagnostics.some(d => d.severity === 'error')) process.exit(1);
  const file = `${project.settings.title.replace(/[^A-Za-z0-9]+/g, '')}.html`; writeFileSync(join(dist, file), t.gamePage(project, built, js)); console.log(`dist/${file}: ${Math.round(readFileSync(join(dist, file)).length / 1024)} KB`);
}
async function unpack(file, name) {
  if (!file || !name) throw new Error('Usage: node tools/build.mjs unpack <file> <name>');
  const names = (await tools()).writeFolder(join(root, 'games', name), JSON.parse(readFileSync(file, 'utf8'))); console.log(`games/${name}: ${names.length} files`);
}
async function textures() { const n = (await tools()).drawAll(root); console.log(`${n} files drawn`); }

// --- the Rust part ---------------------------------------------------------------------------

const core = join(root, 'core'), wasm = join(core, 'slopcore.wasm'), stamp = join(core, 'slopcore.source');
/** A fingerprint of everything the Rust part is made from. */
function fingerprint() {
  const files = ['Cargo.toml', 'Cargo.lock', ...readdirSync(join(core, 'src'), { recursive: true }).filter(f => f.endsWith('.rs')).map(f => 'src/' + f.replaceAll('\\', '/')).sort()], h = createHash('sha256');
  for (const f of files) h.update(f + '\0' + readFileSync(join(core, f), 'utf8').replaceAll('\r\n', '\n') + '\0'); return h.digest('hex');
}
function buildCore() {
  const target = 'wasm32-unknown-unknown', run = spawnSync('cargo', ['build', '--release', '--target', target], { stdio: 'inherit', cwd: core });
  if (run.error || run.status) { console.error(run.error ? 'Rust isn’t installed. Get it from https://rustup.rs' : `If the target is missing: rustup target add ${target}`); process.exit(1); }
  copyFileSync(join(core, 'target', target, 'release/slopcore.wasm'), wasm); writeFileSync(stamp, fingerprint() + '\n'); console.log(`core/slopcore.wasm: ${Math.round(readFileSync(wasm).length / 1024)} KB`);
}
function checkCore() {
  if (existsSync(stamp) && readFileSync(stamp, 'utf8').trim() === fingerprint()) return;
  console.error('The Rust code changed after core/slopcore.wasm was made. Run: node tools/build.mjs core'); process.exit(1);
}

async function all() { checkCore(); await game('slopcraft'); }

const [command, ...args] = process.argv.slice(2);
const commands = { all, test: runTests, 'browser-tests': browserTests, game, unpack, textures, core: buildCore, 'check-core': checkCore };
if (!commands[command]) {
  console.error(`Unknown command "${command}". Commands: ${Object.keys(commands).join(', ')}`);
  process.exit(2);
}
await commands[command](...args);
