import { access } from 'node:fs/promises';
import { DEFAULT_BASE, GH_PR_LIMIT, GH_TIMEOUT_MS, MAX_LISTED_ITEMS } from './constants.mjs';
import { git, gitOut, gitSucceeds, run } from './git.mjs';

const FIELD_SEPARATOR = '\t';

export async function detectBase(root) {
  const head = await git(root, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD']);
  return head.ok ? head.stdout.trim().replace(/^origin\//, '') : DEFAULT_BASE;
}

export async function resolveBaseRef(root, base) {
  const remote = `origin/${base}`;
  if (await gitSucceeds(root, ['rev-parse', '--verify', '--quiet', remote])) return remote;
  if (await gitSucceeds(root, ['rev-parse', '--verify', '--quiet', base])) return base;
  throw new Error(`Base branch "${base}" not found locally or on origin.`);
}

export async function listWorktrees(root) {
  const raw = await gitOut(root, ['worktree', 'list', '--porcelain']);
  const blocks = raw.split(/\n\s*\n/).filter(Boolean);
  const worktrees = blocks.map(parseWorktreeBlock);
  return Promise.all(worktrees.map((wt, index) => describeWorktree(wt, index === 0)));
}

function parseWorktreeBlock(block) {
  const wt = { path: '', head: '', branch: null, detached: false, locked: null, prunable: null, bare: false };
  for (const line of block.split('\n')) {
    const [key, ...rest] = line.split(' ');
    const value = rest.join(' ');
    if (key === 'worktree') wt.path = value;
    else if (key === 'HEAD') wt.head = value;
    else if (key === 'branch') wt.branch = value.replace(/^refs\/heads\//, '');
    else if (key === 'detached') wt.detached = true;
    else if (key === 'locked') wt.locked = value || 'locked';
    else if (key === 'prunable') wt.prunable = value || 'prunable';
    else if (key === 'bare') wt.bare = true;
  }
  return wt;
}

async function describeWorktree(wt, isMain) {
  const described = { ...wt, isMain, dirty: [], dirtyCount: 0, missing: false, date: null, author: null };
  if (wt.prunable || wt.bare) return described;
  try {
    await access(wt.path);
  } catch {
    return { ...described, missing: true };
  }
  const status = await gitOut(wt.path, ['status', '--porcelain', '--untracked-files=all']);
  const lines = status ? status.split('\n') : [];
  const [date = null, author = null] = (await git(wt.path, ['log', '-1', `--format=%cI${FIELD_SEPARATOR}%an`])).stdout.trim().split(FIELD_SEPARATOR);
  return { ...described, date, author, dirtyCount: lines.length, dirty: lines.slice(0, MAX_LISTED_ITEMS), dirtyAll: lines };
}

export async function listBranches(root) {
  const format = ['%(refname:short)', '%(objectname)', '%(upstream:short)', '%(upstream:track)', '%(committerdate:iso-strict)', '%(authorname)'].join(FIELD_SEPARATOR);
  const raw = await gitOut(root, ['for-each-ref', 'refs/heads', `--format=${format}`]);
  return raw.split('\n').filter(Boolean).map((line) => {
    const [name, sha, upstream, track, date, author] = line.split(FIELD_SEPARATOR);
    return { name, sha, upstream: upstream || null, date, author, ...parseTrack(track) };
  });
}

function parseTrack(track) {
  const ahead = /ahead (\d+)/.exec(track);
  const behind = /behind (\d+)/.exec(track);
  return { gone: track.includes('gone'), ahead: ahead ? Number(ahead[1]) : 0, behind: behind ? Number(behind[1]) : 0 };
}

export async function listRemoteBranches(root) {
  const format = ['%(refname:short)', '%(objectname)', '%(committerdate:iso-strict)', '%(authorname)'].join(FIELD_SEPARATOR);
  const raw = await gitOut(root, ['for-each-ref', 'refs/remotes/origin', `--format=${format}`]);
  return raw.split('\n').filter(Boolean)
    .map((line) => line.split(FIELD_SEPARATOR))
    .filter(([ref]) => ref !== 'origin' && ref !== 'origin/HEAD')
    .map(([ref, sha, date, author]) => ({ name: ref.replace(/^origin\//, ''), sha, date, author }));
}

export async function listStashes(root) {
  const format = ['%H', '%gd', '%cI', '%gs'].join(FIELD_SEPARATOR);
  const raw = await gitOut(root, ['stash', 'list', `--format=${format}`]);
  return raw.split('\n').filter(Boolean).map((line) => {
    const [sha, ref, date, message] = line.split(FIELD_SEPARATOR);
    return { sha, ref, date, message };
  });
}

// One call for every branch instead of one merge-base per branch: repositories with
// hundreds of remote branches would otherwise spend the audit spawning processes.
export async function listMergedRefs(root, baseRef, { remote }) {
  const args = ['branch', ...(remote ? ['-r'] : []), '--merged', baseRef, '--format=%(refname:short)'];
  return new Set((await gitOut(root, args)).split('\n').filter(Boolean));
}

export async function isAncestor(root, ref, baseRef) {
  return gitSucceeds(root, ['merge-base', '--is-ancestor', ref, baseRef]);
}

export async function countAhead(root, baseRef, ref) {
  return Number(await gitOut(root, ['rev-list', '--count', `${baseRef}..${ref}`]));
}

export async function containingBranches(root, sha) {
  const out = await gitOut(root, ['branch', '--all', '--contains', sha, '--format=%(refname:short)']);
  return out.split('\n').filter(Boolean);
}

// Squash and rebase merges leave the branch tip outside the base history, so merged
// pull requests are the only way to recognise them. gh is optional.
export async function loadMergedPullRequests(root) {
  const args = ['pr', 'list', '--state', 'merged', '--limit', String(GH_PR_LIMIT), '--json', 'number,headRefName,headRefOid'];
  const result = await run('gh', args, { cwd: root, timeout: GH_TIMEOUT_MS });
  if (!result.ok) {
    return { byBranch: new Map(), warning: { code: 'gh-unavailable', detail: result.stderr.trim().split('\n')[0] } };
  }
  const byBranch = new Map();
  for (const pr of JSON.parse(result.stdout)) {
    byBranch.set(pr.headRefName, [...(byBranch.get(pr.headRefName) ?? []), pr]);
  }
  return { byBranch, warning: null };
}
