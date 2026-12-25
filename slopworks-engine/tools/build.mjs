// Build and test tool. Usage: node tools/build.mjs <command> [filter]
//   test [filter]    bundle tests/*.test.ts and run them with Node's test runner
import { build } from 'esbuild';
import { readdirSync, rmSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

export const common = {
  bundle: true,
  target: 'es2022',
  loader: { '.cs': 'text', '.css': 'text', '.glsl': 'text' },
  logLevel: 'warning',
  absWorkingDir: root,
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
  const run = spawnSync(process.execPath,
    ['--enable-source-maps', '--test', '--test-reporter=dot', '--test-reporter-destination=stdout',
      '--test-reporter=' + join(root, 'tools/summary-reporter.mjs'), '--test-reporter-destination=stdout',
      ...files.map(f => join(out, f.replace(/\.ts$/, '.mjs')))],
    { stdio: 'inherit', cwd: root });
  process.exitCode = run.status ?? 1;
}

const [command, arg] = process.argv.slice(2);
const commands = { test: runTests };
if (!commands[command]) {
  console.error(`Unknown command "${command}". Commands: ${Object.keys(commands).join(', ')}`);
  process.exit(2);
}
await commands[command](arg);
