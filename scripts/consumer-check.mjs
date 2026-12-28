// Clean-consumer validation of the REAL package archive (what npm would publish), outside any workspace.
//
//   PM=npm|pnpm  NEST_MAJOR=11|12  node scripts/consumer-check.mjs      (run `yarn build` first)
//
// 1. `npm pack` the Neiore package into a temporary directory.
// 2. Create an empty consumer project there (own package.json, own lockfile, own node_modules).
// 3. Phase A - the one-command promise: install the Neiore package and prove the required peers
//    (@nestjs/common, @nestjs/core, @nestjs/passport, passport, @casl/ability, reflect-metadata, rxjs)
//    arrive by themselves, once each.
// 4. Phase B - a real Nest host: install the host-owned packages (Nest of the requested major, the HTTP
//    platform, TypeScript, @types/node) next to the Neiore package, check the installed Nest major and that no
//    framework singleton is duplicated.
// 5. Compile scripts/consumer-app with the consumer's own TypeScript, then run it on the current Node:
//    forRoot and forRootAsync applications answering real HTTP requests (authentication, authorization,
//    class-based custom strategy, refresh tokens, shutdown) plus the public-API / exports-map checks.
//
// No workspace aliases, no TypeScript path mappings and no repository imports are used: the consumer
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const pkgDir = resolve(import.meta.dirname, '..');
const pm = process.env.PM || 'npm';
const nest = process.env.NEST_MAJOR || '11';
const ts = process.env.CONSUMER_TS || '7';
const nodeTypes = process.env.CONSUMER_TYPES_NODE || String(process.versions.node.split('.')[0]);
if (!['npm', 'pnpm'].includes(pm)) throw new Error('PM must be npm or pnpm');
if (!['11', '12'].includes(nest))
  throw new Error('NEST_MAJOR must be 11 or 12 (Nest 10 is not supported)');
if (Number(nest) >= 12 && Number.parseInt(ts, 10) < 6) {
  console.log(
    `skip: Nest ${nest} is ESM-only and needs TypeScript >= 6 (Bundler resolution) in a CommonJS host`,
  );
  process.exit(0);
}

const keep = process.env.KEEP_CONSUMER === '1';
const work = mkdtempSync(
  join(tmpdir(), `neiore-${pm}-nest${nest}-node${process.versions.node.split('.')[0]}-`),
);
const run = (cmd, args, cwd = work, extra = {}) =>
  execFileSync(cmd, args, { cwd, stdio: 'inherit', ...extra });
const out = (cmd, args, cwd = work) => execFileSync(cmd, args, { cwd, encoding: 'utf8' });
console.log(
  `consumer directory: ${work}\nnode ${process.version}, ${pm} ${out(pm, ['--version']).trim()}, Nest ${nest}, TypeScript ${ts}`,
);

// ---- the actual archive ------------------------------------------------------------------------------------------
// npm <= 11 returns an array with one packument; npm >= 12 returns an object
// keyed by package spec ({ "@scope/name": { filename, files, ... } }).
const pack = JSON.parse(out('npm', ['pack', '--json', '--pack-destination', work], pkgDir));
const entry = Array.isArray(pack) ? pack[0] : pack.filename ? pack : Object.values(pack)[0];
const { filename, files } = entry;
const tarball = join(work, filename);
assert.ok(
  files.some((f) => f.path === 'LICENSE'),
  'LICENSE is part of the archive',
);
assert.ok(
  !files.some((f) => /\.(spec|e2e-spec)\.|^src\/|^test\/|^scripts\//.test(f.path)),
  'no tests, sources or scripts in the archive',
);
console.log(`archive: ${filename} (${files.length} files)`);

writeFileSync(
  join(work, 'package.json'),
  JSON.stringify({ name: 'neiore-consumer', version: '1.0.0', private: true }),
);
const add = (specs) => {
  if (pm === 'npm')
    run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error', ...specs]);
  else run('pnpm', ['add', '--reporter=append-only', ...specs]);
};

// ---- installed copies --------------------------------------------------------------------------------------------
function installedCopies(name) {
  const found = new Map();
  const record = (dir) => {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest))
      found.set(
        dir.replace(/\\/g, '/').replace(/^.*\/node_modules\/\.pnpm\//, ''),
        JSON.parse(readFileSync(manifest, 'utf8')).version,
      );
  };
  const scan = (nm) => {
    if (!existsSync(nm)) return;
    for (const entry of readdirSync(nm, { withFileTypes: true })) {
      if (entry.name === '.pnpm' || entry.name.startsWith('.')) continue;
      const names = entry.name.startsWith('@')
        ? readdirSync(join(nm, entry.name)).map((n) => `${entry.name}/${n}`)
        : [entry.name];
      for (const n of names) {
        const dir = join(nm, n);
        if (n === name) record(dir);
        scan(join(dir, 'node_modules'));
      }
    }
  };
  scan(join(work, 'node_modules'));
  // pnpm keeps every resolved package once under node_modules/.pnpm/<name>@<version>_<peers>/node_modules/<name>
  const store = join(work, 'node_modules', '.pnpm');
  if (existsSync(store)) {
    const prefix = `${name.replace('/', '+')}@`;
    const versions = new Set();
    for (const entry of readdirSync(store))
      if (entry.startsWith(prefix)) versions.add(entry.slice(prefix.length).split('_')[0]);
    return [...versions].map((v) => ({ dir: `.pnpm/${name}@${v}`, version: v }));
  }
  return [...found].map(([dir, version]) => ({ dir, version }));
}
const SINGLETONS = [
  '@nestjs/common',
  '@nestjs/core',
  '@nestjs/passport',
  'passport',
  '@casl/ability',
  'reflect-metadata',
  'rxjs',
];
const expectOneCopyOfEach = () => {
  for (const name of SINGLETONS) {
    const copies = installedCopies(name);
    assert.equal(
      copies.length,
      1,
      `${name}: expected exactly one installed version, found ${copies.length}: ${copies.map((c) => `${c.dir}@${c.version}`).join(', ')}`,
    );
  }
};

// ---- phase A: `npm install @neiore/core` and nothing else ----------------------------------------------------------
add([tarball]);
expectOneCopyOfEach();
const resolvedNestA = installedCopies('@nestjs/core')[0].version;
console.log(`phase A ok: peers resolved by ${pm} alone (Nest ${resolvedNestA})`);
// The package must be loadable from that state (Nest 12 is ESM-only: needs require(esm), i.e. Node >= 22.12).
run('node', [
  '-e',
  "const a=require('@neiore/core');if(typeof a.NeioreModule.forRoot!=='function')process.exit(2);require('@neiore/core/extension');console.log('phase A import ok')",
]);
// A deliberately empty directory again for the real host, so the two phases do not mask each other.
rmSync(join(work, 'node_modules'), { recursive: true, force: true });
for (const f of ['package-lock.json', 'pnpm-lock.yaml']) rmSync(join(work, f), { force: true });
writeFileSync(
  join(work, 'package.json'),
  JSON.stringify({ name: 'neiore-consumer', version: '1.0.0', private: true }),
);

// ---- phase B: a Nest host of the requested major --------------------------------------------------------------------
add([
  `@nestjs/common@${nest}`,
  `@nestjs/core@${nest}`,
  `@nestjs/platform-express@${nest}`,
  'reflect-metadata@0.2',
  'rxjs@7',
  `typescript@${ts}`,
  `@types/node@${nodeTypes}`,
  tarball,
]);
expectOneCopyOfEach();
assert.equal(installedCopies('@nestjs/core')[0].version.split('.')[0], nest, '@nestjs/core major');
assert.equal(
  installedCopies('@nestjs/common')[0].version.split('.')[0],
  nest,
  '@nestjs/common major',
);
assert.equal(installedCopies('@nestjs/passport').length, 1, '@nestjs/passport is a single copy');
console.log(
  `phase B ok: Nest ${installedCopies('@nestjs/core')[0].version}, one copy of every framework singleton`,
);

// ---- compile and run the consumer ---------------------------------------------------------------------------------
cpSync(join(import.meta.dirname, 'consumer-app'), join(work, 'src'), { recursive: true });
const tsconfig = {
  compilerOptions: {
    target: 'ES2022',
    ...(Number.parseInt(ts, 10) >= 6
      ? { module: 'CommonJS', moduleResolution: 'Bundler' }
      : { module: 'Node16', moduleResolution: 'Node16' }),
    strict: true,
    noImplicitAny: false,
    experimentalDecorators: true,
    emitDecoratorMetadata: true,
    esModuleInterop: true,
    skipLibCheck: false,
    rootDir: 'src',
    outDir: 'out',
    types: ['node'],
  },
  include: ['src/**/*.ts'],
};
writeFileSync(join(work, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));
run(join(work, 'node_modules', '.bin', 'tsc'), ['-p', 'tsconfig.json']);
console.log('consumer compiled (skipLibCheck=false)');
run('node', [join(work, 'out', 'run.js')]);

if (!keep) rmSync(work, { recursive: true, force: true });
console.log(`CONSUMER CHECK PASSED: ${pm} / Nest ${nest} / node ${process.version}`);
