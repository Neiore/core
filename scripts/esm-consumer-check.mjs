#!/usr/bin/env node
// Installs the packed archive into an ES-module (type: module) consumer and checks that
//   1. the public entry points load through `import`, with the expected named exports, and
//   2. TypeScript resolves the declarations with moduleResolution NodeNext.
// Usage: NEST_MAJOR=11|12 node scripts/esm-consumer-check.mjs      (run `yarn build` first; nothing is published)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const nest = process.env.NEST_MAJOR || '11';
const ts = process.env.CONSUMER_TS || (nest === '12' ? '6' : '5.9');
const work = mkdtempSync(join(tmpdir(), `neiore-esm-nest${nest}-`));
const run = (cmd, args, cwd = work) => execFileSync(cmd, args, { cwd, stdio: 'inherit' });
const out = (cmd, args, cwd = work) => execFileSync(cmd, args, { cwd, encoding: 'utf8' });

// npm <= 11 returns an array with one packument; npm >= 12 returns an object
// keyed by package spec ({ "@scope/name": { filename, files, ... } }).
const pack = JSON.parse(out('npm', ['pack', '--json', '--pack-destination', work], pkgDir));
const entry = Array.isArray(pack) ? pack[0] : pack.filename ? pack : Object.values(pack)[0];
const { filename } = entry;
writeFileSync(
  join(work, 'package.json'),
  JSON.stringify({ name: 'neiore-esm-consumer', private: true, type: 'module' }),
);
run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error', join(work, filename)]);
run('npm', [
  'install',
  '--no-audit',
  '--no-fund',
  '--loglevel=error',
  `@nestjs/common@${nest}`,
  `@nestjs/core@${nest}`,
  `typescript@${ts}`,
  `@types/node@${process.versions.node.split('.')[0]}`,
]);

writeFileSync(
  join(work, 'index.mjs'),
  `
import * as core from '@neiore/core';
import * as extension from '@neiore/core/extension';
for (const name of ['NeioreModule','NeioreAuthService','NeioreAuthGuard','AuthorizationService','AuthorizationGuard','validateConfig','generateSecret','Public','Roles','InsufficientPermissionsException']) {
  if (typeof core[name] !== 'function') throw new Error('missing export ' + name);
}
for (const name of ['NeiorePassportStrategy','finalizeIdentity']) {
  if (typeof extension[name] !== 'function') throw new Error('missing extension export ' + name);
}
const module = core.NeioreModule.forRoot({ authentication: { jwt: { secret: core.generateSecret() } } });
if (typeof module.module !== 'function') throw new Error('forRoot did not return a dynamic module');
console.log('ESM import OK');
`,
);
writeFileSync(
  join(work, 'types.ts'),
  `
import { NeioreModule, generateSecret, type AuthenticatedUser } from '@neiore/core';
import { finalizeIdentity } from '@neiore/core/extension';
export const user: AuthenticatedUser = { id: '1' };
export const module = NeioreModule.forRoot({ authentication: { jwt: { secret: generateSecret() } } });
export const finalize = finalizeIdentity;
`,
);
writeFileSync(
  join(work, 'tsconfig.json'),
  JSON.stringify({
    compilerOptions: {
      target: 'ES2022',
      module: 'NodeNext',
      moduleResolution: 'NodeNext',
      strict: true,
      noEmit: true,
      types: ['node'],
    },
    include: ['types.ts'],
  }),
);
run('node', ['index.mjs']);
run(join(work, 'node_modules', '.bin', 'tsc'), ['-p', 'tsconfig.json']);
console.log(`ESM consumer OK: node ${process.version}, Nest ${nest}, TypeScript ${ts}`);
