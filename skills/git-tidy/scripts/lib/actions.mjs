import { access } from 'node:fs/promises';
import { KEEP_OPTION, RELEASING_OPTIONS, SIZE_SCOPE } from './constants.mjs';
import { audit } from './audit.mjs';
import { git } from './git.mjs';
import { buildPlan, validateInput } from './plans.mjs';

const display = (cwd, root, args) => `${cwd && cwd !== root ? `git -C ${cwd}` : 'git'} ${args.join(' ')}`;

const nothingFreed = () => ({ [SIZE_SCOPE.DISK]: 0, [SIZE_SCOPE.OBJECTS]: 0 });

const pathGone = (path) => access(path).then(() => false, () => true);

async function runSteps(finding, steps) {
  const results = [];
  for (const { args, cwd } of steps) {
    const result = await git(cwd ?? finding.ctx.root, args);
    results.push({ command: display(cwd, finding.ctx.root, args), ok: result.ok, output: (result.stdout + result.stderr).trim() });
    if (!result.ok) return { ok: false, steps: results };
  }
  return { ok: true, steps: results };
}

// A worktree folder that is gone is freed even when a later step (deleting its branch)
// failed; git objects only become reclaimable once every step went through.
async function freedBy(size, finding, outcome) {
  const freed = nothingFreed();
  if (!size?.bytes) return freed;
  const released = size.scope === SIZE_SCOPE.DISK ? await pathGone(finding.params.path) : outcome.ok;
  if (released) freed[size.scope] = size.bytes;
  return freed;
}

// The size is taken before the steps run: afterwards there is nothing left to measure.
async function runMeasured(sizes, finding, optionKey, input) {
  const size = RELEASING_OPTIONS.has(optionKey) ? await sizes.of(finding) : null;
  const outcome = await runSteps(finding, buildPlan(finding, optionKey, input));
  return { ...outcome, freed: await freedBy(size, finding, outcome) };
}

// The finding is looked up again in a fresh audit: the page only names an id and an
// option, never a command, so nothing outside the audit's own vocabulary can run.
export async function executeOption({ repo, base, sizes, findingId, optionKey, input }) {
  if (optionKey === KEEP_OPTION) return { ok: true, steps: [], freed: nothingFreed() };
  const fresh = await audit({ repo, base, fetch: false });
  const finding = fresh.findings.find((candidate) => candidate.id === findingId);
  if (!finding) throw new Error('This finding no longer exists; the repository changed. Refresh the page.');
  if (!finding.options.some((option) => option.key === optionKey)) {
    throw new Error(`Option "${optionKey}" is not offered for this finding.`);
  }
  const message = validateInput(finding, optionKey, input);
  return runMeasured(sizes, finding, optionKey, message);
}

// Remote deletions of one chunk go out as a single push: hundreds of branches cost one
// round trip instead of hundreds. Findings that vanished or do not offer the option are
// reported per id and never abort the rest of the chunk.
export async function executeBatch({ repo, base, sizes, optionKey, ids }) {
  const freed = nothingFreed();
  if (optionKey === KEEP_OPTION) return { ok: true, steps: [], failed: [], freed };
  const fresh = await audit({ repo, base, fetch: false });
  const byId = new Map(fresh.findings.map((finding) => [finding.id, finding]));
  const steps = [];
  const failed = [];
  const eligible = [];
  for (const id of ids) {
    const finding = byId.get(id);
    const offered = finding?.options.some((option) => option.key === optionKey && !option.input);
    if (offered) eligible.push(finding);
    else failed.push({ id, error: finding ? `Option "${optionKey}" is not offered.` : 'Finding no longer exists.' });
  }
  const remote = eligible.filter((finding) => finding.kind === 'remote-merged');
  if (remote.length) {
    const args = ['push', 'origin', '--delete', ...remote.map((finding) => finding.params.name)];
    const result = await git(fresh.root, args);
    steps.push({ command: display(null, fresh.root, args.slice(0, 4)) + ` ... (${remote.length} branches)`, ok: result.ok, output: (result.stdout + result.stderr).trim() });
    if (!result.ok) remote.forEach((finding) => failed.push({ id: finding.id, error: 'See the log: the push reported an error.' }));
  }
  // Dropping a stash renumbers the ones after it, so the highest index goes first.
  const stashIndex = (finding) => Number(/\{(\d+)\}/.exec(finding.params.ref ?? '')?.[1] ?? 0);
  const others = eligible.filter((candidate) => candidate.kind !== 'remote-merged').sort((a, b) => stashIndex(b) - stashIndex(a));
  for (const finding of others) {
    const outcome = await runMeasured(sizes, finding, optionKey);
    steps.push(...outcome.steps);
    for (const scope of Object.keys(freed)) freed[scope] += outcome.freed[scope];
    if (!outcome.ok) failed.push({ id: finding.id, error: outcome.steps.at(-1).output });
  }
  return { ok: failed.length === 0, steps, failed, freed };
}
