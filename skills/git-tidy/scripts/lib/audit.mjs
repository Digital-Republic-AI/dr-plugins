import {
  GROUP, KEEP_OPTION, MAX_LISTED_ITEMS, PROTECTED_BRANCHES, SEVERITY, SHORT_SHA_LENGTH,
} from './constants.mjs';
import {
  containingBranches, countAhead, detectBase, listBranches, listMergedRefs, listRemoteBranches,
  listStashes, listWorktrees, loadMergedPullRequests, resolveBaseRef,
} from './collect.mjs';
import { git, gitOut } from './git.mjs';
import { hasPlan, previewPlan } from './plans.mjs';

const short = (sha) => sha.slice(0, SHORT_SHA_LENGTH);

const parseStatusPath = (line) => line.slice(3).split(' -> ').pop().replace(/^"|"$/g, '');

function makeFinding({ id, group, severity, kind, params, optionKeys, ctx = {}, date = null, author = null }) {
  const finding = { id, group, severity, kind, date, author, params, ctx, options: [] };
  const withKeep = [...optionKeys, { key: KEEP_OPTION }];
  finding.options = withKeep.map(({ key, destructive = false, input = null }) => ({
    key,
    destructive,
    input,
    preview: key === KEEP_OPTION || !hasPlan(kind, key) ? [] : previewPlan(finding, key),
  }));
  return finding;
}

const opt = (key, extra = {}) => ({ key, ...extra });
const COMMIT_INPUT = { name: 'message', required: true };

function mergeState(ctx, branch) {
  if (ctx.mergedLocal.has(branch.name)) return { via: 'ancestor', pr: null };
  const pr = (ctx.mergedPrs.get(branch.name) ?? []).find((candidate) => candidate.headRefOid === branch.sha);
  return pr ? { via: 'pr', pr: pr.number } : null;
}

function findTreeDirty(worktree) {
  if (!worktree.dirtyCount) return [];
  return [makeFinding({
    id: `tree-dirty:${worktree.path}`,
    group: GROUP.TREE,
    severity: SEVERITY.RISK,
    kind: 'tree-dirty',
    date: worktree.date,
    author: worktree.author,
    params: { branch: worktree.branch, count: worktree.dirtyCount, items: worktree.dirty },
    optionKeys: [opt('commit', { input: COMMIT_INPUT }), opt('stash')],
    ctx: { root: worktree.path, path: worktree.path, dirtyPaths: worktree.dirtyAll.map(parseStatusPath) },
  })];
}

function findCurrentBranchSync(branches, current, root) {
  const branch = branches.find((candidate) => candidate.name === current);
  if (!branch) return [];
  const findings = [];
  if (branch.ahead > 0) {
    findings.push(makeFinding({
      id: `branch-unpushed:${branch.name}`, group: GROUP.LOCAL, severity: SEVERITY.REVIEW, kind: 'branch-unpushed',
      date: branch.date, params: { name: branch.name, ahead: branch.ahead, current: true }, optionKeys: [opt('push')], ctx: { root },
    }));
  }
  if (branch.behind > 0) {
    findings.push(makeFinding({
      id: `branch-behind:${branch.name}`, group: GROUP.LOCAL, severity: SEVERITY.SAFE, kind: 'branch-behind',
      date: branch.date, params: { name: branch.name, behind: branch.behind }, optionKeys: [opt('pull')], ctx: { root },
    }));
  }
  return findings;
}

async function classifyBranch(ctx, branch) {
  const { root, baseRef } = ctx;
  const merged = mergeState(ctx, branch);
  const base = { group: GROUP.LOCAL, date: branch.date, author: branch.author, ctx: { root, hasUpstream: Boolean(branch.upstream) } };
  if (merged) {
    return makeFinding({
      ...base, id: `branch-merged:${branch.name}`, severity: SEVERITY.SAFE, kind: 'branch-merged',
      params: { name: branch.name, mergedVia: merged.via, pr: merged.pr, sha: short(branch.sha) },
      optionKeys: [opt('delete', { destructive: true })],
    });
  }
  const ahead = await countAhead(root, baseRef, branch.sha);
  const keepOrDelete = [opt('push'), opt('delete', { destructive: true })];
  const params = { name: branch.name, ahead, sha: short(branch.sha) };
  if (branch.gone) {
    return makeFinding({ ...base, id: `branch-gone:${branch.name}`, severity: SEVERITY.RISK, kind: 'branch-gone', params, optionKeys: keepOrDelete });
  }
  if (!branch.upstream) {
    return makeFinding({ ...base, id: `branch-local-only:${branch.name}`, severity: SEVERITY.RISK, kind: 'branch-local-only', params, optionKeys: keepOrDelete });
  }
  if (branch.ahead > 0) {
    return makeFinding({
      ...base, id: `branch-unpushed:${branch.name}`, severity: SEVERITY.REVIEW, kind: 'branch-unpushed',
      params: { ...params, ahead: branch.ahead }, optionKeys: [opt('push')],
    });
  }
  return null;
}

async function findLocalBranches(ctx, branches, checkedOut, current) {
  const candidates = branches.filter((b) => b.name !== ctx.base && b.name !== current && !checkedOut.has(b.name));
  const findings = await Promise.all(candidates.map((branch) => classifyBranch(ctx, branch)));
  return findings.filter(Boolean);
}

async function classifyWorktree(ctx, worktree, branchByName) {
  const { root, baseRef } = ctx;
  const params = { path: worktree.path, branch: worktree.branch, sha: short(worktree.head) };
  const base = { group: GROUP.WORKTREES, id: `worktree:${worktree.path}`, date: worktree.date, author: worktree.author, params };
  if (worktree.prunable || worktree.missing) {
    return makeFinding({ ...base, severity: SEVERITY.SAFE, kind: 'worktree-prunable', params: { ...params, reason: worktree.prunable ?? 'missing' }, optionKeys: [opt('prune')], ctx: { root } });
  }
  if (worktree.locked) {
    return makeFinding({ ...base, severity: SEVERITY.REVIEW, kind: 'worktree-locked', params: { ...params, reason: worktree.locked }, optionKeys: [], ctx: { root } });
  }
  if (worktree.dirtyCount) {
    return makeFinding({
      ...base, severity: SEVERITY.RISK, kind: 'worktree-dirty',
      params: { ...params, count: worktree.dirtyCount, items: worktree.dirty },
      optionKeys: [opt('commit', { input: COMMIT_INPUT }), opt('stash')],
      ctx: { root, dirtyPaths: worktree.dirtyAll.map(parseStatusPath) },
    });
  }
  if (worktree.detached || !worktree.branch) return classifyDetached(ctx, base, worktree);
  const branch = branchByName.get(worktree.branch);
  const merged = branch ? mergeState(ctx, branch) : null;
  if (merged) {
    return makeFinding({
      ...base, severity: SEVERITY.SAFE, kind: 'worktree-merged',
      params: { ...params, mergedVia: merged.via, pr: merged.pr },
      optionKeys: [opt('remove'), opt('remove-and-delete-branch', { destructive: true })], ctx: { root },
    });
  }
  const needsPush = !branch?.upstream || branch.ahead > 0 || branch.gone;
  return makeFinding({
    ...base, severity: needsPush ? SEVERITY.RISK : SEVERITY.REVIEW, kind: 'worktree-unmerged',
    params: { ...params, needsPush, ahead: branch ? await countAhead(root, baseRef, branch.sha) : 0 },
    optionKeys: [...(needsPush ? [opt('push')] : []), opt('remove')],
    ctx: { root, hasUpstream: Boolean(branch?.upstream) && !branch.gone },
  });
}

async function classifyDetached(ctx, base, worktree) {
  const containers = await containingBranches(ctx.root, worktree.head);
  const reachable = containers.length > 0;
  return makeFinding({
    ...base, severity: reachable ? SEVERITY.REVIEW : SEVERITY.RISK, kind: 'worktree-detached',
    params: { ...base.params, reachable, containers: containers.slice(0, MAX_LISTED_ITEMS) },
    optionKeys: [opt('remove', { destructive: !reachable })], ctx: { root: ctx.root },
  });
}

function findRemoteMerged(ctx, remoteBranches, baseTip) {
  const protectedNames = new Set([...PROTECTED_BRANCHES, ctx.base]);
  return remoteBranches
    .filter((b) => !protectedNames.has(b.name) && b.sha !== baseTip && ctx.mergedRemote.has(`origin/${b.name}`))
    .map((branch) => makeFinding({
      id: `remote-merged:${branch.name}`, group: GROUP.REMOTE, severity: SEVERITY.REVIEW, kind: 'remote-merged',
      date: branch.date, author: branch.author, params: { name: branch.name, pr: (ctx.mergedPrs.get(branch.name) ?? [])[0]?.number ?? null },
      optionKeys: [opt('delete', { destructive: true })], ctx: { root: ctx.root },
    }));
}

function findStashes(ctx, stashes) {
  return stashes.map((stash) => makeFinding({
    id: `stash:${stash.sha}`, group: GROUP.STASHES, severity: SEVERITY.REVIEW, kind: 'stash',
    date: stash.date, params: { ref: stash.ref, message: stash.message }, optionKeys: [opt('drop', { destructive: true })], ctx: { root: ctx.root },
  }));
}

export async function audit({ repo, base, fetch = true }) {
  const warnings = [];
  const root = await gitOut(repo, ['rev-parse', '--show-toplevel']);
  if (fetch) {
    const fetched = await git(root, ['fetch', '--prune', 'origin']);
    if (!fetched.ok) warnings.push({ code: 'fetch-failed', detail: fetched.stderr.trim().split('\n')[0] });
  }
  const baseName = base ?? await detectBase(root);
  const baseRef = await resolveBaseRef(root, baseName);
  const [worktrees, branches, remoteBranches, stashes, prs, mergedLocal, mergedRemote, baseTip] = await Promise.all([
    listWorktrees(root), listBranches(root), listRemoteBranches(root), listStashes(root), loadMergedPullRequests(root),
    listMergedRefs(root, baseRef, { remote: false }), listMergedRefs(root, baseRef, { remote: true }), gitOut(root, ['rev-parse', baseRef]),
  ]);
  if (prs.warning) warnings.push(prs.warning);
  const ctx = { root, base: baseName, baseRef, mergedPrs: prs.byBranch, mergedLocal, mergedRemote };

  const [main, ...linked] = worktrees;
  const checkedOut = new Set(linked.map((wt) => wt.branch).filter(Boolean));
  const branchByName = new Map(branches.map((b) => [b.name, b]));
  const [local, linkedFindings] = await Promise.all([
    findLocalBranches(ctx, branches, checkedOut, main.branch),
    Promise.all(linked.map((wt) => classifyWorktree(ctx, wt, branchByName))),
  ]);
  const remote = findRemoteMerged(ctx, remoteBranches, baseTip);

  const findings = [
    ...findTreeDirty(main),
    ...findCurrentBranchSync(branches, main.branch, root),
    ...linkedFindings,
    ...local,
    ...remote,
    ...findStashes(ctx, stashes),
  ];
  return { root, base: baseName, baseRef, currentBranch: main.branch, warnings, findings };
}
