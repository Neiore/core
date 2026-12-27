import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const remote = process.env.CORE_GIT_REMOTE || 'core';
const expectedUrl = 'https://github.com/bsachref/neiore.git';

const run = (args, options = {}) =>
  execFileSync('git', args, {
    cwd: packageDir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    ...options,
  }).trim();

if (run(['rev-parse', '--show-toplevel']) !== packageDir) {
  throw new Error(`Refusing to push: this command must run from the isolated core repository at ${packageDir}`);
}

const currentBranch = run(['branch', '--show-current']);
if (!currentBranch) {
  throw new Error('Refusing to push: the core repository is in detached HEAD state');
}

const remoteUrl = run(['remote', 'get-url', remote]);
if (remoteUrl !== expectedUrl) {
  throw new Error(`Refusing to push: remote "${remote}" points to ${remoteUrl}, expected ${expectedUrl}`);
}

const upstream = run(['rev-parse', '--abbrev-ref', `${currentBranch}@{upstream}`], {
  stdio: ['ignore', 'pipe', 'ignore'],
});
if (upstream !== `${remote}/${currentBranch}`) {
  throw new Error(`Refusing to push: current branch does not track ${remote}/${currentBranch}`);
}

const status = run(['status', '--porcelain']);
if (status) {
  throw new Error('Refusing to push: the core repository has uncommitted changes; commit or stash them first');
}

execFileSync('git', ['push', remote, `${currentBranch}:${currentBranch}`], {
  cwd: packageDir,
  stdio: 'inherit',
});
