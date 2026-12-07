import { execFile } from 'node:child_process';
import { GIT_TIMEOUT_MS } from './constants.mjs';

const MAX_BUFFER_BYTES = 16 * 1024 * 1024;

export function run(cmd, args, { cwd, timeout = GIT_TIMEOUT_MS } = {}) {
  return new Promise((resolve) => {
    execFile(cmd, args, { cwd, timeout, maxBuffer: MAX_BUFFER_BYTES }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === 'number' ? error.code : 1) : 0;
      const spawnFailure = error && typeof error.code === 'string' ? `${error.code}: ${error.message}` : '';
      resolve({ ok: !error, code, stdout: String(stdout), stderr: String(stderr) || spawnFailure });
    });
  });
}

export function git(cwd, args) {
  return run('git', args, { cwd });
}

export async function gitOut(cwd, args) {
  const result = await git(cwd, args);
  if (!result.ok) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim() || `exit ${result.code}`}`);
  }
  return result.stdout.trim();
}

export async function gitSucceeds(cwd, args) {
  return (await git(cwd, args)).ok;
}
