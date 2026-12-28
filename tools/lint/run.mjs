#!/usr/bin/env node
// Runs the toolchain's ESLint from inside a workspace: `node ../../tools/lint/run.mjs "{src,test}/**/*.ts" [--fix]`.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const bin = join(here, 'node_modules', 'eslint', 'bin', 'eslint.js');
if (!existsSync(bin)) {
  console.error('ESLint toolchain not installed. Run: yarn --cwd tools/lint install --frozen-lockfile');
  process.exit(2);
}
const r = spawnSync(process.execPath, [bin, '--resolve-plugins-relative-to', here, ...process.argv.slice(2)], {
  stdio: 'inherit',
});
process.exit(r.status ?? 1);
