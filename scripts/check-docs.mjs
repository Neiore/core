// Documentation check: (1) every relative link in README.md, SECURITY.md and docs/*.md resolves to a file that is
// part of the npm package (or is an absolute URL); (2) every "// file: name.ts" code block compiles against the built
// package (dist) with strict TypeScript. Run after `yarn build`.
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const docs = [
  'README.md',
  'SECURITY.md',
  'CHANGELOG.md',
  ...readdirSync(join(root, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => `docs/${f}`),
];
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const shipped = (rel) =>
  rel === 'package.json' ||
  ['README.md', 'LICENSE', 'CHANGELOG.md', 'SECURITY.md'].includes(rel) ||
  rel.startsWith('docs/');
let failures = 0;
const fail = (m) => {
  failures++;
  console.error('FAIL', m);
};

for (const doc of docs) {
  const text = readFileSync(join(root, doc), 'utf8').replace(/```[\s\S]*?```/g, '');
  for (const m of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = m[1];
    if (/^(https?:|mailto:)/.test(target)) continue;
    const [file, anchor] = target.split('#');
    if (!file) {
      // same-file anchor
      const heads = [...readFileSync(join(root, doc), 'utf8').matchAll(/^#{1,6}\s+(.+)$/gm)].map(
        (h) =>
          h[1]
            .toLowerCase()
            .replace(/[^\w\s-]/g, '')
            .trim()
            .replace(/\s+/g, '-'),
      );
      if (anchor && !heads.includes(anchor)) fail(`${doc}: anchor #${anchor} not found`);
      continue;
    }
    const abs = resolve(join(root, dirname(doc)), file);
    const rel = abs.slice(root.length + 1).replace(/\\/g, '/');
    if (!existsSync(abs)) fail(`${doc}: broken link ${target}`);
    else if (!shipped(rel))
      fail(`${doc}: link ${target} points to a file that is not in the npm package`);
  }
}

const tmp = mkdtempSync(join(root, '.docs-check-'));
try {
  let blocks = 0;
  for (const doc of docs) {
    const text = readFileSync(join(root, doc), 'utf8');
    for (const m of text.matchAll(/```ts\n\/\/ file: ([\w.-]+)\n([\s\S]*?)```/g)) {
      const dir = join(tmp, doc.replace(/[^\w]/g, '_'));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, m[1]), m[2]);
      blocks++;
    }
  }
  writeFileSync(
    join(tmp, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2021',
        module: 'CommonJS',
        moduleResolution: 'Bundler',
        strict: true,
        noEmit: true,
        skipLibCheck: true,
        experimentalDecorators: true,
        emitDecoratorMetadata: true,
        esModuleInterop: true,
        types: ['node'],
        paths: {
          '@neiore/core': ['../dist/index.d.ts'],
          '@neiore/core/extension': ['../dist/extension.d.ts'],
        },
      },
      include: ['**/*.ts'],
    }),
  );
  const tsc = join(root, 'node_modules', '.bin', 'tsc');
  const r = spawnSync(existsSync(tsc) ? tsc : 'tsc', ['-p', join(tmp, 'tsconfig.json')], {
    cwd: root,
    encoding: 'utf8',
  });
  if (r.status !== 0) fail(`documentation examples do not compile:\n${r.stdout}${r.stderr}`);
  console.log(
    `docs: ${docs.length} files, ${blocks} compiled example blocks, version ${pkg.version}`,
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(failures ? 1 : 0);
