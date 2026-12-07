import { MAX_COMMIT_MESSAGE_LENGTH, SECRET_PATH_PATTERNS, STASH_MESSAGE } from './constants.mjs';

const step = (args, cwd) => ({ args, cwd });
const branchOf = (f) => f.params.name ?? f.params.branch;

const deleteBranch = (f) => step(['branch', f.params.mergedVia === 'pr' ? '-D' : '-d', branchOf(f)]);
const forceDeleteBranch = (f) => step(['branch', '-D', branchOf(f)]);
const pushNewUpstream = (f) => step(['push', '-u', 'origin', branchOf(f)]);
const pushBranch = (f) => step(['push', 'origin', branchOf(f)]);
const removeWorktree = (f) => step(['worktree', 'remove', f.params.path]);
const stashAt = (cwd) => step(['stash', 'push', '--include-untracked', '-m', STASH_MESSAGE], cwd);

function commitAll(cwd, message) {
  return [step(['add', '-A'], cwd), step(['commit', '-m', message], cwd)];
}

export function validateInput(finding, optionKey, input) {
  if (optionKey !== 'commit') return String(input ?? '');
  const message = String(input ?? '').trim();
  if (!message) throw new Error('A commit message is required.');
  if (message.length > MAX_COMMIT_MESSAGE_LENGTH) throw new Error(`Commit message is longer than ${MAX_COMMIT_MESSAGE_LENGTH} characters.`);
  const secrets = dirtyPaths(finding).filter((path) => SECRET_PATH_PATTERNS.some((pattern) => pattern.test(path)));
  if (secrets.length) throw new Error(`Refusing to stage files that look like secrets: ${secrets.join(', ')}. Commit them by hand or ignore them.`);
  return message;
}

const dirtyPaths = (f) => f.ctx.dirtyPaths ?? [];

const PLANS = {
  'branch-merged': { delete: (f) => [deleteBranch(f)] },
  'branch-gone': { push: (f) => [pushNewUpstream(f)], delete: (f) => [forceDeleteBranch(f)] },
  'branch-local-only': { push: (f) => [pushNewUpstream(f)], delete: (f) => [forceDeleteBranch(f)] },
  'branch-unpushed': { push: (f) => [pushBranch(f)] },
  'branch-behind': { pull: () => [step(['pull', '--ff-only'])] },
  'tree-dirty': {
    commit: (f, message) => commitAll(f.ctx.path, message),
    stash: (f) => [stashAt(f.ctx.path)],
  },
  'worktree-prunable': { prune: () => [step(['worktree', 'prune'])] },
  'worktree-dirty': {
    commit: (f, message) => commitAll(f.params.path, message),
    stash: (f) => [stashAt(f.params.path)],
  },
  'worktree-merged': {
    remove: (f) => [removeWorktree(f)],
    'remove-and-delete-branch': (f) => [removeWorktree(f), deleteBranch(f)],
  },
  'worktree-unmerged': {
    push: (f) => [f.ctx.hasUpstream ? pushBranch(f) : pushNewUpstream(f)],
    remove: (f) => [removeWorktree(f)],
  },
  'worktree-detached': { remove: (f) => [removeWorktree(f)] },
  'remote-merged': { delete: (f) => [step(['push', 'origin', '--delete', f.params.name])] },
  stash: { drop: (f) => [step(['stash', 'drop', f.params.ref])] },
};

export function hasPlan(kind, optionKey) {
  return Boolean(PLANS[kind]?.[optionKey]);
}

export function buildPlan(finding, optionKey, input) {
  const builder = PLANS[finding.kind]?.[optionKey];
  if (!builder) throw new Error(`Option "${optionKey}" is not available for ${finding.kind}.`);
  return builder(finding, input);
}

export function previewPlan(finding, optionKey) {
  return buildPlan(finding, optionKey, '<message>').map(({ args, cwd }) => {
    const prefix = cwd && cwd !== finding.ctx.root ? `git -C ${cwd} ` : 'git ';
    return prefix + args.join(' ');
  });
}
