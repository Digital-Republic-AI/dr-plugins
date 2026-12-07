export const DEFAULT_BASE = 'main';
export const PROTECTED_BRANCHES = ['main', 'master', 'develop', 'dev', 'trunk'];
export const GIT_TIMEOUT_MS = 60_000;
export const GH_TIMEOUT_MS = 30_000;
export const GH_PR_LIMIT = 200;
export const MAX_LISTED_ITEMS = 12;
export const MAX_COMMIT_MESSAGE_LENGTH = 500;
export const MAX_BODY_BYTES = 262_144;
export const MAX_BATCH_IDS = 200;
export const TOKEN_BYTES = 16;
export const LOOPBACK_HOST = '127.0.0.1';
export const STASH_MESSAGE = 'git-tidy';
export const SHORT_SHA_LENGTH = 7;

export const SEVERITY = Object.freeze({ SAFE: 'safe', REVIEW: 'review', RISK: 'risk' });

export const GROUP = Object.freeze({
  TREE: 'tree',
  WORKTREES: 'worktrees',
  LOCAL: 'local',
  REMOTE: 'remote',
  STASHES: 'stashes',
});

export const GROUP_ORDER = [GROUP.TREE, GROUP.WORKTREES, GROUP.LOCAL, GROUP.REMOTE, GROUP.STASHES];

export const KEEP_OPTION = 'keep';

// Where the space of a finding lives: files on disk (a worktree folder, freed on removal)
// or git objects no other ref holds (reclaimed later by gc, never on the spot).
export const SIZE_SCOPE = Object.freeze({ DISK: 'disk', OBJECTS: 'objects' });
export const RELEASING_OPTIONS = new Set(['remove', 'remove-and-delete-branch', 'delete', 'drop']);
export const STASH_REF = 'refs/stash';
export const BYTES_PER_BLOCK = 512;
export const SIZE_WALK_CONCURRENCY = 16;
export const SIZE_MEASURE_CONCURRENCY = 4;
export const LOG_LOCALE = 'en';

// `git add -A` would stage these; the commit option refuses instead of guessing.
export const SECRET_PATH_PATTERNS = [
  /(^|\/)\.env(\..+)?$/i,
  /(^|\/)credentials(\.[a-z]+)?$/i,
  /(^|\/)id_(rsa|dsa|ecdsa|ed25519)$/i,
  /\.(pem|key|p12|pfx)$/i,
  /(^|\/)settings\.local\.json$/i,
  /(^|\/)\.npmrc$/i,
];
