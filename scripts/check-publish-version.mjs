// Publish guard: npm permanently burns every version number that was ever
// published — including unpublished/deleted ones, which stay listed in the
// packument's `time` field. Publishing (or letting semantic-release compute) a
// burned version fails late with an opaque E400. Fail fast here instead.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const registry = `https://registry.npmjs.org/${pkg.name.replace('/', '%2f')}`;

const res = await fetch(registry);
if (res.status === 404) {
  console.log(`check-publish-version: ${pkg.name} not on the registry yet — ${version} is free`);
  process.exit(0);
}
if (!res.ok) {
  console.error(`check-publish-version: registry returned HTTP ${res.status}; skipping check`);
  process.exit(0);
}

const packument = await res.json();
const burned = Object.keys(packument.time ?? {}).filter(
  (v) => v !== 'created' && v !== 'modified',
);
if (burned.includes(version)) {
  console.error(
    `check-publish-version: ${pkg.name}@${version} was already published once and its number ` +
      `cannot be reused. Burned versions: ${burned.join(', ')}. ` +
      `Pick a version not in that list (e.g. bump minor/patch, or >= next free major).`,
  );
  process.exit(1);
}
console.log(`check-publish-version: ${pkg.name}@${version} is publishable (${burned.length} burned versions skipped)`);
