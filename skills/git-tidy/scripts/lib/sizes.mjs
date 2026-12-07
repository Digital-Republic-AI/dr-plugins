import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  BYTES_PER_BLOCK, GROUP, SIZE_MEASURE_CONCURRENCY, SIZE_SCOPE, SIZE_WALK_CONCURRENCY, STASH_REF,
} from './constants.mjs';
import { gitOut } from './git.mjs';

const VANISHED = 'ENOENT';
const UNMERGED_BRANCH_KINDS = new Set(['branch-gone', 'branch-local-only']);

function limiter(max) {
  let active = 0;
  const waiting = [];
  const release = () => {
    const resume = waiting.shift();
    if (resume) resume();
    else active -= 1;
  };
  return async (task) => {
    if (active >= max) await new Promise((resolve) => waiting.push(resolve));
    else active += 1;
    try {
      return await task();
    } finally {
      release();
    }
  };
}

// Allocated blocks, as du counts them; where the platform reports none, the file length.
const allocated = (stats) => (Number.isFinite(stats.blocks) ? stats.blocks * BYTES_PER_BLOCK : stats.size);

// What removing the folder gives back. A file hard-linked from outside the folder (a pnpm
// store, for instance) stays on disk after the removal, so it only counts when every one
// of its links is inside.
export async function directorySize(root) {
  const limit = limiter(SIZE_WALK_CONCURRENCY);
  const hardLinks = new Map();
  let bytes = 0;
  let unreadable = 0;

  const count = (stats) => {
    if (stats.isDirectory() || stats.nlink <= 1) {
      bytes += allocated(stats);
      return;
    }
    const key = `${stats.dev}:${stats.ino}`;
    const link = hardLinks.get(key) ?? { size: allocated(stats), total: stats.nlink, inside: 0 };
    link.inside += 1;
    hardLinks.set(key, link);
  };
  const skip = (error) => {
    if (error.code !== VANISHED) unreadable += 1;
  };

  async function visit(dir) {
    const subdirs = [];
    await limit(async () => {
      for (const name of await readdir(dir)) {
        const path = join(dir, name);
        try {
          const stats = await lstat(path);
          count(stats);
          if (stats.isDirectory()) subdirs.push(path);
        } catch (error) {
          skip(error);
        }
      }
    }).catch(skip);
    await Promise.all(subdirs.map(visit));
  }

  count(await lstat(root));
  await visit(root);
  for (const link of hardLinks.values()) if (link.inside >= link.total) bytes += link.size;
  if (unreadable) console.error(`git-tidy: ${unreadable} entries under ${root} could not be read; its size is a lower bound.`);
  return bytes;
}

// Objects reachable from the ref and from no other ref. Needs git 2.31+ (--disk-usage).
async function exclusiveObjectsSize(root, ref, ownRef) {
  return Number(await gitOut(root, ['rev-list', '--objects', '--disk-usage', ref, '--not', `--exclude=${ownRef}`, '--all']));
}

function target(finding) {
  const { kind, params, group } = finding;
  if (group === GROUP.WORKTREES) return kind === 'worktree-prunable' ? null : { scope: SIZE_SCOPE.DISK, path: params.path };
  if (kind === 'stash') return { scope: SIZE_SCOPE.OBJECTS, ref: params.ref, ownRef: STASH_REF };
  // A branch merged by ancestry shares every object with the base: there is nothing to measure.
  const holdsObjects = UNMERGED_BRANCH_KINDS.has(kind) || (kind === 'branch-merged' && params.mergedVia === 'pr');
  if (!holdsObjects) return null;
  const ref = `refs/heads/${params.name}`;
  return { scope: SIZE_SCOPE.OBJECTS, ref, ownRef: ref };
}

async function measure(finding, spot) {
  try {
    const bytes = spot.scope === SIZE_SCOPE.DISK
      ? await directorySize(spot.path)
      : await exclusiveObjectsSize(finding.ctx.root, spot.ref, spot.ownRef);
    return { bytes, scope: spot.scope };
  } catch (error) {
    console.error(`git-tidy: could not measure ${finding.id}: ${error.message}`);
    return null;
  }
}

// Walking a worktree is the expensive part, so folder sizes are kept until the next
// refresh. Object sizes are measured every time: deleting a branch changes what the
// branches stacked under it hold alone.
export function createSizeCache() {
  const folders = new Map();
  const limit = limiter(SIZE_MEASURE_CONCURRENCY);

  const of = (finding) => {
    const spot = target(finding);
    if (!spot) return Promise.resolve(null);
    if (spot.scope !== SIZE_SCOPE.DISK) return limit(() => measure(finding, spot));
    const key = `${finding.id}@${finding.params.sha}`;
    if (!folders.has(key)) folders.set(key, limit(() => measure(finding, spot)));
    return folders.get(key);
  };

  const all = async (findings) => {
    const entries = await Promise.all(findings.map(async (finding) => [finding.id, await of(finding)]));
    return Object.fromEntries(entries.filter(([, size]) => size));
  };

  return { of, all, clear: () => folders.clear() };
}
