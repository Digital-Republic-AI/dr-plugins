import { GROUP_ORDER } from './constants.mjs';
import { formatBytes } from './format.mjs';

const CSS = `
:root{
  --paper:oklch(97.5% 0.008 85);--panel:oklch(99% 0.005 85);--ink:oklch(24% 0.02 60);--muted:oklch(48% 0.02 60);
  --line:oklch(88% 0.012 80);--control-line:oklch(62% 0.02 70);--accent:oklch(45% 0.11 38);--accent-ink:oklch(98% 0.01 85);
  --safe:oklch(42% 0.08 160);--review:oklch(46% 0.1 75);--risk:oklch(46% 0.15 28);
  --mono:ui-monospace,"SF Mono","JetBrains Mono",Menlo,monospace;--sans:"Avenir Next","Segoe UI",system-ui,sans-serif;
  --ease:cubic-bezier(.16,1,.3,1);--page-width:90rem;
}
@media (prefers-color-scheme:dark){:root{
  --paper:oklch(21% 0.012 60);--panel:oklch(25% 0.014 60);--ink:oklch(93% 0.012 80);--muted:oklch(72% 0.015 80);
  --line:oklch(34% 0.015 60);--control-line:oklch(56% 0.02 70);--accent:oklch(78% 0.1 55);--accent-ink:oklch(20% 0.02 60);
  --safe:oklch(78% 0.1 160);--review:oklch(80% 0.1 85);--risk:oklch(74% 0.14 28);}}
*{box-sizing:border-box}
body{margin:0;background:var(--paper);color:var(--ink);font:15px/1.5 var(--sans)}
main{max-width:var(--page-width);margin:0 auto;padding:1.75rem 1.5rem 7rem}
h1{font-size:1.75rem;line-height:1.15;margin:0;letter-spacing:-.01em}
.head{display:flex;justify-content:space-between;align-items:center;gap:1rem}
h2{font-size:1.1rem;line-height:1.2;margin:0}
.sub{color:var(--muted);margin:0}.mono{font-family:var(--mono);font-size:.85rem}
.summary{margin:.75rem 0 0;font-size:1.05rem}
.warn{margin:.35rem 0 0;color:var(--muted);font-size:.85rem}
.notice{margin:1rem 0 0;padding:.5rem .5rem .5rem 1rem;border:1px solid var(--line);border-radius:8px;background:var(--panel);font-size:.9rem;display:flex;justify-content:space-between;gap:1rem;align-items:center}
.notice.fail{border-color:var(--risk);color:var(--risk)}
button,input,select{font:inherit;min-height:44px;border-radius:8px}
button{position:relative;padding:.35rem .9rem;border:1px solid var(--control-line);background:var(--panel);color:var(--ink);cursor:pointer;transition:background-color .15s var(--ease)}
button:hover:not(:disabled){background:color-mix(in oklch,var(--panel) 88%,var(--ink))}
button.primary:hover:not(:disabled){background:color-mix(in oklch,var(--accent) 86%,var(--ink));color:var(--accent-ink)}
button.danger:hover:not(:disabled){background:color-mix(in oklch,var(--risk) 12%,var(--panel))}
button.danger.armed:hover:not(:disabled){background:color-mix(in oklch,var(--risk) 84%,var(--ink));color:var(--accent-ink)}
button.ghost:hover:not(:disabled){background:color-mix(in oklch,var(--panel) 88%,var(--ink));color:var(--ink)}
.tab:hover:not(:disabled),.fold:hover:not(:disabled){background:none;color:var(--ink)}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
button:disabled{opacity:.5;cursor:not-allowed}
button:active:not(:disabled){transform:translateY(1px)}
button.small::after{content:"";position:absolute;inset:-4px}
button.primary{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
button.danger{border-color:var(--risk);color:var(--risk)}
button.danger.armed{background:var(--risk);color:var(--accent-ink)}
button.ghost{border-color:transparent;color:var(--muted)}
button.small{min-height:36px;padding:.2rem .7rem;font-size:.85rem}
input[type=text],input[type=search],select{padding:.35rem .75rem;border:1px solid var(--control-line);background-color:var(--panel);color:var(--ink);transition:border-color .15s var(--ease)}
input[type=text]:hover,input[type=search]:hover,select:hover{border-color:var(--ink)}
select{appearance:none;-webkit-appearance:none;cursor:pointer;min-height:40px;padding-right:2.4rem;
  background-image:linear-gradient(45deg,transparent 50%,var(--muted) 50%),linear-gradient(135deg,var(--muted) 50%,transparent 50%);
  background-position:calc(100% - 1.2rem) 50%,calc(100% - .85rem) 50%;background-size:.35rem .35rem,.35rem .35rem;background-repeat:no-repeat}
select:hover{background-image:linear-gradient(45deg,transparent 50%,var(--ink) 50%),linear-gradient(135deg,var(--ink) 50%,transparent 50%)}
input[type=checkbox]{width:1.25rem;height:1.25rem;cursor:pointer;min-height:0;accent-color:var(--accent)}
.toolbar{display:flex;justify-content:space-between;align-items:end;gap:1rem;flex-wrap:wrap;margin-top:1.5rem;border-bottom:1px solid var(--line)}
.tabs{display:flex;gap:.25rem;flex-wrap:wrap}
.tab{border:0;border-bottom:3px solid transparent;border-radius:0;background:none;padding:.5rem 1rem;color:var(--muted)}
.tab[aria-selected=true]{border-bottom-color:var(--accent);color:var(--ink);font-weight:600}
.tab .n{font-family:var(--mono);font-size:.8rem;margin-left:.35rem}
.sort{display:flex;align-items:center;gap:.5rem;padding-bottom:.5rem;color:var(--muted);font-size:.9rem}
.filters{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;padding:.75rem 0}
.filters label{display:flex;align-items:center;gap:.5rem;color:var(--muted);font-size:.9rem}
.filters input[type=search]{min-width:18rem}
.group{margin-top:1.75rem}
.group-head,.subgroup-head{display:flex;align-items:center;gap:.6rem;padding:.35rem 0;border-bottom:1px solid var(--line)}
.subgroup-head{margin-left:1.25rem;border-bottom-style:dashed;font-size:.9rem}
.fold{min-height:32px;width:32px;padding:0;border:0;background:none;display:grid;place-items:center}
.fold::before{content:"";width:.5rem;height:.5rem;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(45deg) translate(-2px,-2px);transition:transform .2s var(--ease)}
.fold[aria-expanded=false]::before{transform:rotate(-45deg)}
.count{font-family:var(--mono);color:var(--muted);font-size:.85rem}
.row{border-bottom:1px solid var(--line)}
.rowmain{display:grid;grid-template-columns:1.6rem minmax(0,1fr) 5.5rem 9.5rem auto;gap:.75rem;align-items:center;padding:.6rem 0}
.size{font-family:var(--mono);font-size:.85rem;font-weight:600;text-align:right;white-space:nowrap}
.size.later{color:var(--muted);font-weight:400}
.freed{margin:.35rem 0 0;font-size:.9rem;font-weight:600}
.indent .rowmain{padding-left:1.25rem}
.name{min-width:0}
.line1{display:flex;gap:.5rem;align-items:baseline;min-width:0}
.tag{font-size:.68rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;flex:none}
.tag.safe{color:var(--safe)}.tag.review{color:var(--review)}.tag.risk{color:var(--risk)}
.title{font-weight:600;margin:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hint{margin:0;color:var(--muted);font-size:.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.when{font-family:var(--mono);font-size:.78rem;color:var(--muted);line-height:1.35}
.when b{display:block;color:var(--ink);font-weight:600}
.ops{display:flex;gap:.4rem;flex-wrap:wrap;justify-content:flex-end}
.details{padding:.25rem 0 1rem 2.35rem;display:grid;gap:.6rem}
.indent .details{padding-left:3.6rem}
.details p{margin:0}
ul.items{margin:0;padding:0;list-style:none;font-family:var(--mono);font-size:.8rem;color:var(--muted)}
.cmd{font-family:var(--mono);font-size:.75rem;color:var(--muted);overflow-wrap:anywhere}
.field{display:flex;gap:.5rem;flex-wrap:wrap;max-width:44rem}.field input{flex:1 1 14rem;min-width:0}
.result{font-family:var(--mono);font-size:.8rem;white-space:pre-wrap;margin:0}.result.fail{color:var(--risk)}
.empty{padding:2rem 0;color:var(--muted)}
.log{margin-top:3rem}.log pre{margin:.5rem 0 0;padding:.75rem 1rem;background:var(--panel);border:1px solid var(--line);border-radius:6px;overflow:auto;font-size:.8rem;max-height:20rem}
.dock{position:fixed;left:0;right:0;bottom:0;background:var(--panel);border-top:1px solid var(--line);padding:.75rem 1.5rem;box-shadow:0 -8px 24px oklch(20% 0.02 60 / .08)}
.dock-inner{max-width:var(--page-width);margin:0 auto;display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
.dock progress{flex:1 1 12rem;height:.6rem;accent-color:var(--accent)}
.spacer{flex:1}
.loader{display:grid;place-items:center;text-align:center;min-height:60vh;gap:1.25rem;align-content:center}
.nodes{display:flex;align-items:center}
.node{width:.85rem;height:.85rem;border-radius:50%;background:var(--accent);animation:pulse 1.5s var(--ease) infinite}
.node:nth-child(3){animation-delay:.25s}.node:nth-child(5){animation-delay:.5s}
.link{width:2.4rem;height:2px;background:var(--line)}
.loader p{margin:0}.loader .step{font-weight:600}.loader .elapsed{color:var(--muted);font-family:var(--mono);font-size:.85rem}
@keyframes pulse{0%,100%{transform:scale(.6);opacity:.35}45%{transform:scale(1.25);opacity:1}}
.topbar{position:fixed;top:0;left:0;right:0;height:3px;overflow:hidden;z-index:5}
.topbar::after{content:"";position:absolute;inset:0;width:35%;background:var(--accent);animation:slide 1.2s var(--ease) infinite}
@keyframes slide{from{transform:translateX(-100%)}to{transform:translateX(300%)}}
.dim{opacity:.55;pointer-events:none;transition:opacity .2s var(--ease)}
@media (max-width:48rem){.rowmain{grid-template-columns:1.6rem minmax(0,1fr)}.size,.when,.ops{grid-column:2}.size{text-align:left}.size:empty{display:none}.ops{justify-content:flex-start}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}.node{animation:none;opacity:1}.topbar::after{animation:none;width:100%}}
`;

const STRINGS = {
  'pt-BR': {
    title: 'Organização do Git', base: 'base', refresh: 'Atualizar', refreshHint: 'Faz fetch no remoto e audita de novo',
    loadingSteps: ['Atualizando o remoto (fetch)', 'Lendo branches, worktrees e stashes', 'Comparando com a base', 'Procurando PRs mergeadas'],
    seconds: 's', loadingNote: 'Repositórios grandes levam alguns segundos.',
    none: 'Nenhum achado: o repositório está organizado.', summary: (n, s, r, k) => `${n} achado(s): ${s} seguro(s) para limpar, ${r} para revisar, ${k} com risco de perda de trabalho.`,
    groups: { tree: 'Alterações não commitadas', worktrees: 'Worktrees', local: 'Branches locais', remote: 'Branches remotas já mergeadas', stashes: 'Stashes' },
    sev: { safe: 'Seguro', review: 'Revisar', risk: 'Risco' }, confirm: 'Confirmar', log: 'Registro', running: 'Executando...',
    placeholders: { message: 'Mensagem do commit' }, lastCommit: 'Último commit', noDate: 'sem data', sortLabel: 'Ordenar por',
    sorts: { default: 'Tipo', oldest: 'Data: mais antigos primeiro', newest: 'Data: mais recentes primeiro', name: 'Nome', largest: 'Tamanho: maiores primeiro' },
    measuring: 'calculando o espaço de cada item...',
    sessionTotal: (disk, objects) => `Total nesta sessão: ${[disk && `${disk} em disco`, objects && `${objects} em objetos do Git que o gc recupera depois`].filter(Boolean).join('; ')}.`,
    freedDisk: (s) => `Espaço liberado em disco: ${s}.`, freedObjects: (s) => `Objetos do Git que o gc recupera depois: ${s}.`,
    sizeTitle: { disk: 'Espaço da pasta em disco, liberado ao remover a worktree', objects: 'Objetos do Git que só este item mantém; o Git recupera o espaço depois, na coleta de lixo (gc)' },
    sizeDetail: {
      disk: (s) => `A pasta ocupa ${s} em disco; remover a worktree libera esse espaço na hora.`,
      objects: (s) => `Mantém ${s} em objetos do Git que nenhuma outra referência usa. Apagar não libera na hora: o Git recupera esse espaço depois, na coleta de lixo (gc).`,
    },
    tabAll: 'Todos', emptyTab: 'Nada nesta aba com estes filtros.', search: 'Buscar por nome ou autor',
    today: 'hoje', daysAgo: (n) => `há ${n} dia(s)`, details: 'Detalhes', hide: 'Ocultar', collapseAll: 'Recolher tudo', expandAll: 'Expandir tudo',
    selected: (n) => `${n} selecionado(s)`, clear: 'Limpar seleção', selectAll: 'Selecionar todos desta lista', mixed: 'Selecione itens do mesmo tipo para agir em lote.',
    typeCount: (n) => `Digite ${n} para confirmar`, run: 'Executar', cancel: 'Cancelar', progress: (a, b) => `${a} de ${b}`,
    noPrefix: '(sem prefixo)', by: 'por', batchFailed: (n) => `${n} item(ns) não foram executados; veja o registro.`, batchDone: (n) => `${n} item(ns) executados.`,
    options: { delete: 'Apagar', push: 'Enviar (push)', keep: 'Manter', pull: 'Atualizar (pull)', commit: 'Commitar tudo', stash: 'Guardar em stash', prune: 'Limpar registro', remove: 'Remover worktree', 'remove-and-delete-branch': 'Remover worktree e branch', drop: 'Descartar stash' },
    warn: { 'fetch-failed': 'O fetch falhou; os dados podem estar desatualizados', 'gh-unavailable': 'gh indisponível; merges por squash podem não ser detectados' },
    k: {
      'branch-merged': (p) => [`${p.name}`, `Já mergeada na base${p.pr ? ` (PR #${p.pr}, squash/rebase)` : ''} (${p.sha}).`],
      'branch-gone': (p) => [`${p.name}`, `A branch remota foi apagada e ${p.ahead} commit(s) não estão na base. Apagar descarta esse trabalho.`],
      'branch-local-only': (p) => [`${p.name}`, `Existe só aqui, nunca foi enviada, com ${p.ahead} commit(s) fora da base. Apagar descarta esse trabalho.`],
      'branch-unpushed': (p) => [`${p.name}`, `${p.ahead} commit(s) ainda não enviados ao remoto.`],
      'branch-behind': (p) => [`${p.name}`, `${p.behind} commit(s) atrás do remoto (fast-forward).`],
      'tree-dirty': (p) => [`${p.count} arquivo(s) alterado(s) em ${p.branch}`, 'Alterações não commitadas na árvore principal.'],
      'worktree-prunable': (p) => [p.path, `Pasta da worktree não existe mais (${p.reason}).`],
      'worktree-locked': (p) => [p.path, `Worktree travada (${p.reason}); nada a fazer daqui.`],
      'worktree-dirty': (p) => [p.path, `${p.count} arquivo(s) alterado(s) em ${p.branch ?? 'HEAD destacado'}. Remover perderia essas alterações.`],
      'worktree-merged': (p) => [p.path, `Limpa, e a branch ${p.branch} já está mergeada${p.pr ? ` (PR #${p.pr})` : ''}.`],
      'worktree-unmerged': (p) => [p.path, `Limpa, mas ${p.branch} tem ${p.ahead} commit(s) fora da base${p.needsPush ? ' e não está totalmente no remoto' : ''}. Remover a worktree mantém a branch.`],
      'worktree-detached': (p) => [p.path, p.reachable ? `HEAD destacado em ${p.sha}, contido em: ${p.containers.join(', ')}.` : `HEAD destacado em ${p.sha}, fora de qualquer branch. Remover pode perder esses commits.`],
      'remote-merged': (p) => [`origin/${p.name}`, `Já mergeada na base${p.pr ? ` (PR #${p.pr})` : ''}. Apaga no GitHub para todos.`],
      stash: (p) => [`${p.ref}: ${p.message}`, 'Stash guardado no repositório.'],
    },
  },
  en: {
    title: 'Git tidy', base: 'base', refresh: 'Refresh', refreshHint: 'Fetches the remote and audits again',
    loadingSteps: ['Updating the remote (fetch)', 'Reading branches, worktrees and stashes', 'Comparing with the base', 'Looking up merged PRs'],
    seconds: 's', loadingNote: 'Large repositories take a few seconds.',
    none: 'Nothing found: the repository is tidy.', summary: (n, s, r, k) => `${n} finding(s): ${s} safe to clean, ${r} to review, ${k} that could lose work.`,
    groups: { tree: 'Uncommitted changes', worktrees: 'Worktrees', local: 'Local branches', remote: 'Merged remote branches', stashes: 'Stashes' },
    sev: { safe: 'Safe', review: 'Review', risk: 'Risk' }, confirm: 'Confirm', log: 'Log', running: 'Running...',
    placeholders: { message: 'Commit message' }, lastCommit: 'Last commit', noDate: 'no date', sortLabel: 'Sort by',
    sorts: { default: 'Type', oldest: 'Date: oldest first', newest: 'Date: newest first', name: 'Name', largest: 'Size: largest first' },
    measuring: 'measuring the space of each item...',
    sessionTotal: (disk, objects) => `Session total: ${[disk && `${disk} on disk`, objects && `${objects} of git objects for gc to reclaim later`].filter(Boolean).join('; ')}.`,
    freedDisk: (s) => `Disk space freed: ${s}.`, freedObjects: (s) => `Git objects left for gc to reclaim later: ${s}.`,
    sizeTitle: { disk: 'Space of the folder on disk, freed when the worktree is removed', objects: 'Git objects only this item holds; git reclaims the space later, on garbage collection (gc)' },
    sizeDetail: {
      disk: (s) => `The folder takes ${s} on disk; removing the worktree frees it right away.`,
      objects: (s) => `Holds ${s} of git objects no other ref uses. Deleting does not free it on the spot: git reclaims that space later, on garbage collection (gc).`,
    },
    tabAll: 'All', emptyTab: 'Nothing in this tab with these filters.', search: 'Search by name or author',
    today: 'today', daysAgo: (n) => `${n} day(s) ago`, details: 'Details', hide: 'Hide', collapseAll: 'Collapse all', expandAll: 'Expand all',
    selected: (n) => `${n} selected`, clear: 'Clear selection', selectAll: 'Select all in this list', mixed: 'Select items of the same kind to act in bulk.',
    typeCount: (n) => `Type ${n} to confirm`, run: 'Run', cancel: 'Cancel', progress: (a, b) => `${a} of ${b}`,
    noPrefix: '(no prefix)', by: 'by', batchFailed: (n) => `${n} item(s) were not run; see the log.`, batchDone: (n) => `${n} item(s) done.`,
    options: { delete: 'Delete', push: 'Push', keep: 'Keep', pull: 'Pull', commit: 'Commit all', stash: 'Stash', prune: 'Prune', remove: 'Remove worktree', 'remove-and-delete-branch': 'Remove worktree and branch', drop: 'Drop stash' },
    warn: { 'fetch-failed': 'Fetch failed; data may be stale', 'gh-unavailable': 'gh unavailable; squash merges may go undetected' },
    k: {
      'branch-merged': (p) => [`${p.name}`, `Already merged into base${p.pr ? ` (PR #${p.pr}, squash/rebase)` : ''} (${p.sha}).`],
      'branch-gone': (p) => [`${p.name}`, `The remote branch was deleted and ${p.ahead} commit(s) are not in base. Deleting discards that work.`],
      'branch-local-only': (p) => [`${p.name}`, `Exists only here, never pushed, ${p.ahead} commit(s) outside base. Deleting discards that work.`],
      'branch-unpushed': (p) => [`${p.name}`, `${p.ahead} commit(s) not pushed yet.`],
      'branch-behind': (p) => [`${p.name}`, `${p.behind} commit(s) behind the remote (fast-forward).`],
      'tree-dirty': (p) => [`${p.count} changed file(s) on ${p.branch}`, 'Uncommitted changes in the main tree.'],
      'worktree-prunable': (p) => [p.path, `Worktree folder is gone (${p.reason}).`],
      'worktree-locked': (p) => [p.path, `Worktree is locked (${p.reason}); nothing to do from here.`],
      'worktree-dirty': (p) => [p.path, `${p.count} changed file(s) on ${p.branch ?? 'detached HEAD'}. Removing would lose them.`],
      'worktree-merged': (p) => [p.path, `Clean, and ${p.branch} is already merged${p.pr ? ` (PR #${p.pr})` : ''}.`],
      'worktree-unmerged': (p) => [p.path, `Clean, but ${p.branch} has ${p.ahead} commit(s) outside base${p.needsPush ? ' and is not fully on the remote' : ''}. Removing the worktree keeps the branch.`],
      'worktree-detached': (p) => [p.path, p.reachable ? `Detached HEAD at ${p.sha}, contained in: ${p.containers.join(', ')}.` : `Detached HEAD at ${p.sha}, on no branch. Removing may lose those commits.`],
      'remote-merged': (p) => [`origin/${p.name}`, `Already merged into base${p.pr ? ` (PR #${p.pr})` : ''}. Deletes it on GitHub for everyone.`],
      stash: (p) => [`${p.ref}: ${p.message}`, 'Stash saved in the repository.'],
    },
  },
};

const CLIENT = `
const T = STRINGS[LANG] ?? STRINGS.en;
const BATCH_SIZE = 100, COLLAPSE_ABOVE = 60, STEP_MS = 2200, MS_PER_DAY = 86400000, ARM_MS = 5000, UNARMED_POLL_MS = 500;
const TABS = ['safe', 'review', 'risk', 'all'];
const state = {
  data: null, fatal: null, busy: false, loadStart: 0, tab: null, sort: 'default', query: '',
  sizes: {}, sizeSeq: 0, measuring: false, freed: { disk: 0, objects: 0 }, freedActions: 0,
  dismissed: new Set(), results: new Map(), log: [], selected: new Set(), collapsed: new Set(), open: new Set(), inputs: new Map(),
  progress: null, cancel: false, pending: null, confirmText: '', notice: null, seeded: false,
};
const $ = (sel) => document.querySelector(sel);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  for (const kid of kids.flat()) if (kid != null) node.append(kid);
  return node;
};
const day = (iso) => (iso ? iso.slice(0, 10) : null);
const ageDays = (iso) => (iso ? Math.floor((Date.now() - Date.parse(iso)) / MS_PER_DAY) : null);
const ageText = (iso) => { const n = ageDays(iso); return n === null ? T.noDate : n < 1 ? T.today : T.daysAgo(n); };
const baseName = (path) => path.split('/').filter(Boolean).pop();
const fmt = (bytes) => formatBytes(bytes, LANG);
const sizeOf = (finding) => { const size = state.sizes[finding.id]; return size && size.bytes > 0 ? size : null; };
const bytesOf = (finding) => { const size = sizeOf(finding); return size ? size.bytes : 0; };
const withTotal = (text, list) => { const total = list.reduce((sum, f) => sum + bytesOf(f), 0); return total ? text + '  |  ' + fmt(total) : text; };
const addFreed = (total, part) => { total.disk += part.disk; total.objects += part.objects; };
function recordFreed(freed) {
  if (!freed.disk && !freed.objects) return;
  addFreed(state.freed, freed); state.freedActions += 1;
}
function freedText(freed) {
  const parts = [];
  if (freed.disk) parts.push(T.freedDisk(fmt(freed.disk)));
  if (freed.objects) parts.push(T.freedObjects(fmt(freed.objects)));
  return parts.join(' ');
}

async function api(path, options = {}) {
  const res = await fetch(path, { ...options, headers: { 'x-token': TOKEN, 'content-type': 'application/json' } });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body;
}

let stepTimer = null;
function updateLoaderText() {
  const step = $('.loader .step'); const elapsed = $('.loader .elapsed');
  if (!step || !elapsed) return;
  const ms = Date.now() - state.loadStart;
  step.textContent = T.loadingSteps[Math.floor(ms / STEP_MS) % T.loadingSteps.length];
  elapsed.textContent = Math.floor(ms / 1000) + T.seconds;
}
function startLoader() {
  state.loadStart = Date.now();
  clearInterval(stepTimer);
  stepTimer = setInterval(updateLoaderText, 500);
}
function stopLoader() { clearInterval(stepTimer); }

async function load(fetchRemote) {
  state.busy = true; startLoader(); render();
  try {
    state.data = await api('/api/audit' + (fetchRemote ? '?fetch=1' : ''));
    state.fatal = null;
    const ids = new Set(state.data.findings.map((f) => f.id));
    for (const id of [...state.selected]) if (!ids.has(id)) state.selected.delete(id);
    seedCollapsed();
  } catch (error) { state.fatal = error.message; }
  state.busy = false; stopLoader();
  if (!state.fatal) loadSizes();
  render();
}
// A redraw would disarm a destructive button the user is about to confirm, so the sizes wait for it.
function renderWhenUnarmed() {
  if ($('.ops button.armed')) { setTimeout(renderWhenUnarmed, UNARMED_POLL_MS); return; }
  render();
}
async function loadSizes() {
  const seq = ++state.sizeSeq;
  state.measuring = true;
  try {
    const out = await api('/api/sizes');
    if (seq !== state.sizeSeq) return;
    state.sizes = out.sizes;
  } catch (error) {
    if (seq !== state.sizeSeq) return;
    state.log.push({ command: 'sizes', ok: false, output: error.message });
  }
  state.measuring = false;
  renderWhenUnarmed();
}
function seedCollapsed() {
  if (state.seeded) return;
  state.seeded = true;
  for (const group of GROUP_ORDER) {
    const list = state.data.findings.filter((f) => f.group === group);
    if (list.length > COLLAPSE_ABOVE) state.collapsed.add(group);
  }
}

function bulkable(finding) { return finding.options.some((o) => o.key !== 'keep' && !o.input); }
function matches(finding) {
  if (state.dismissed.has(finding.id)) return false;
  const q = state.query.trim().toLowerCase();
  if (q && !(T.k[finding.kind](finding.params)[0] + ' ' + (finding.author ?? '')).toLowerCase().includes(q)) return false;
  return true;
}
function sortFindings(list) {
  const byDate = (a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999');
  const byName = (a, b) => T.k[a.kind](a.params)[0].localeCompare(T.k[b.kind](b.params)[0]);
  const sorters = { oldest: byDate, newest: (a, b) => -byDate(a, b), name: byName, largest: (a, b) => bytesOf(b) - bytesOf(a) };
  return state.sort in sorters ? [...list].sort(sorters[state.sort]) : list;
}

function displayOf(finding) {
  const [title, detail] = T.k[finding.kind](finding.params);
  if (finding.group === 'worktrees') return { title: baseName(finding.params.path), hint: (finding.params.branch ?? 'HEAD') + '  -  ' + finding.params.path, detail };
  return { title, hint: detail, detail };
}

function optionButton(finding, option) {
  const label = T.options[option.key] ?? option.key;
  const suffix = option.input ? '...' : '';
  const button = el('button', { type: 'button', textContent: label + suffix, className: 'small ' + (option.destructive ? 'danger' : option.key === 'keep' ? 'ghost' : '') });
  let timer = null;
  button.addEventListener('click', () => {
    if (option.input) { state.open.add(finding.id); render(); return; }
    if (option.destructive && !button.classList.contains('armed')) {
      button.style.minWidth = button.offsetWidth + 'px';
      button.classList.add('armed'); button.textContent = T.confirm + '?';
      timer = setTimeout(() => { button.classList.remove('armed'); button.textContent = label; button.style.minWidth = ''; }, ARM_MS);
      return;
    }
    clearTimeout(timer);
    run(finding, option);
  });
  return button;
}

async function run(finding, option, input) {
  state.results.set(finding.id, { text: T.running, fail: false });
  state.busy = true; render();
  try {
    const out = await api('/api/run', { method: 'POST', body: JSON.stringify({ id: finding.id, option: option.key, input }) });
    if (option.key === 'keep') state.dismissed.add(finding.id);
    state.log.push(...out.steps);
    recordFreed(out.freed);
    const freed = freedText(out.freed);
    state.notice = freed ? { text: freed, fail: false } : null;
    if (!out.ok) { state.results.set(finding.id, { text: out.steps.at(-1).output, fail: true }); state.open.add(finding.id); }
    else state.results.delete(finding.id);
  } catch (error) {
    state.results.set(finding.id, { text: error.message, fail: true }); state.open.add(finding.id);
    state.log.push({ command: option.key + ' ' + finding.id, ok: false, output: error.message });
  }
  await load(false);
}

function inputsView(finding) {
  return finding.options.filter((o) => o.input).map((option) => {
    const key = finding.id + '|' + option.key;
    const field = el('input', { type: 'text', id: 'in-' + key, value: state.inputs.get(key) ?? '', placeholder: T.placeholders[option.input.name] ?? option.input.name, ariaLabel: T.options[option.key] });
    const go = el('button', { type: 'button', className: 'small primary', textContent: T.options[option.key], disabled: !field.value.trim() });
    field.addEventListener('input', () => { state.inputs.set(key, field.value); go.disabled = !field.value.trim(); });
    field.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !go.disabled) go.click(); });
    go.addEventListener('click', () => run(finding, option, field.value));
    return el('div', { className: 'field' }, field, go);
  });
}

function detailsView(finding, detail) {
  const result = state.results.get(finding.id);
  const size = sizeOf(finding);
  const items =finding.params.items?.length ? el('ul', { className: 'items' }, finding.params.items.map((line) => el('li', { textContent: line }))) : null;
  const previews = finding.options.filter((o) => o.preview.length).map((o) => el('p', { className: 'cmd', textContent: (T.options[o.key] ?? o.key) + ':  ' + o.preview.join(' && ') }));
  return el('div', { className: 'details' },
    el('p', { textContent: detail }), size ? el('p', { textContent: T.sizeDetail[size.scope](fmt(size.bytes)) }) : null, items, previews, inputsView(finding),
    result ? el('p', { className: 'result' + (result.fail ? ' fail' : ''), textContent: result.text }) : null);
}

function rowView(finding, nested) {
  const { title, hint, detail } = displayOf(finding);
  const open = state.open.has(finding.id);
  const check = bulkable(finding) ? el('input', { type: 'checkbox', checked: state.selected.has(finding.id), ariaLabel: title }) : el('span');
  if (bulkable(finding)) check.addEventListener('change', () => toggleSelect([finding.id], check.checked));
  const ops = el('div', { className: 'ops' }, finding.options.map((option) => optionButton(finding, option)));
  const more = el('button', { type: 'button', className: 'small ghost', textContent: open ? T.hide : T.details, ariaExpanded: String(open) });
  more.addEventListener('click', () => { if (open) state.open.delete(finding.id); else state.open.add(finding.id); render(); });
  ops.append(more);
  const meta = el('div', { className: 'when' }, el('b', { textContent: ageText(finding.date) }), day(finding.date) ?? '', finding.author ? el('span', { textContent: '  ' + T.by + ' ' + finding.author }) : null);
  const size = sizeOf(finding);
  const sizeCell = el('span', { className: 'size' + (size && size.scope === 'objects' ? ' later' : ''), textContent: size ? fmt(size.bytes) : '', title: size ? T.sizeTitle[size.scope] : '' });
  const main = el('div', { className: 'rowmain' }, check,
    el('div', { className: 'name' },
      el('div', { className: 'line1' }, el('span', { className: 'tag ' + finding.severity, textContent: T.sev[finding.severity] }), el('p', { className: 'title mono', textContent: title, title })),
      el('p', { className: 'hint', textContent: hint })),
    sizeCell, meta, ops);
  return el('article', { className: 'row' + (nested ? ' indent' : '') }, main, open ? detailsView(finding, detail) : null);
}

function toggleSelect(ids, on) {
  for (const id of ids) { if (on) state.selected.add(id); else state.selected.delete(id); }
  state.pending = null; state.confirmText = ''; render();
}
function selectAllBox(list) {
  const ids = list.filter(bulkable).map((f) => f.id);
  if (!ids.length) return null;
  const box = el('input', { type: 'checkbox', checked: ids.every((id) => state.selected.has(id)), title: T.selectAll, ariaLabel: T.selectAll });
  box.addEventListener('change', () => toggleSelect(ids, box.checked));
  return box;
}
function foldButton(key, label) {
  const open = !state.collapsed.has(key);
  const button = el('button', { type: 'button', className: 'fold', ariaExpanded: String(open), ariaLabel: label });
  button.addEventListener('click', () => { if (open) state.collapsed.add(key); else state.collapsed.delete(key); render(); });
  return button;
}

function prefixOf(finding) {
  const name = finding.params.name ?? '';
  return name.includes('/') ? name.split('/')[0] : T.noPrefix;
}
function groupView(group, list) {
  const key = group;
  const head = el('div', { className: 'group-head' }, foldButton(key, T.groups[group]), selectAllBox(list), el('h2', { textContent: T.groups[group] }), el('span', { className: 'count', textContent: withTotal(String(list.length), list) }));
  const section = el('section', { className: 'group' }, head);
  if (state.collapsed.has(key)) return section;
  if (group !== 'remote') { section.append(...sortFindings(list).map((f) => rowView(f, false))); return section; }
  const byPrefix = new Map();
  for (const f of list) byPrefix.set(prefixOf(f), [...(byPrefix.get(prefixOf(f)) ?? []), f]);
  for (const [prefix, items] of [...byPrefix].sort((a, b) => b[1].length - a[1].length)) {
    const subKey = 'remote:' + prefix;
    section.append(el('div', { className: 'subgroup-head' }, foldButton(subKey, prefix), selectAllBox(items), el('strong', { className: 'mono', textContent: prefix + '/' }), el('span', { className: 'count', textContent: String(items.length) })));
    if (!state.collapsed.has(subKey)) section.append(...sortFindings(items).map((f) => rowView(f, true)));
  }
  return section;
}

function toolbar(base) {
  const count = (tab) => (tab === 'all' ? base.length : base.filter((f) => f.severity === tab).length);
  const tabs = el('div', { className: 'tabs', role: 'tablist' }, TABS.map((tab) => {
    const button = el('button', { type: 'button', className: 'tab', role: 'tab', ariaSelected: String(state.tab === tab) }, tab === 'all' ? T.tabAll : T.sev[tab], el('span', { className: 'n', textContent: String(count(tab)) }));
    button.addEventListener('click', () => { state.tab = tab; render(); });
    return button;
  }));
  const select = el('select', { id: 'sort' }, Object.entries(T.sorts).map(([value, text]) => el('option', { value, textContent: text, selected: value === state.sort })));
  select.addEventListener('change', () => { state.sort = select.value; render(); });
  return el('div', { className: 'toolbar' }, tabs, el('label', { className: 'sort' }, T.sortLabel, select));
}
function filters() {
  const search = el('input', { type: 'search', id: 'q', value: state.query, placeholder: T.search, ariaLabel: T.search });
  search.addEventListener('input', () => { state.query = search.value; render(); });
  const fold = (collapse) => () => {
    for (const g of GROUP_ORDER) { if (collapse) state.collapsed.add(g); else state.collapsed.delete(g); }
    if (!collapse) for (const k of [...state.collapsed]) if (k.startsWith('remote:')) state.collapsed.delete(k);
    render();
  };
  const collapse = el('button', { type: 'button', className: 'small', textContent: T.collapseAll });
  const expand = el('button', { type: 'button', className: 'small', textContent: T.expandAll });
  collapse.addEventListener('click', fold(true)); expand.addEventListener('click', fold(false));
  return el('div', { className: 'filters' }, search, el('span', { className: 'spacer' }), collapse, expand);
}

async function runBatch(optionKey, ids) {
  state.progress = { done: 0, total: ids.length, label: T.options[optionKey] ?? optionKey }; state.cancel = false; state.pending = null; state.notice = null; render();
  let failed = 0;
  const freed = { disk: 0, objects: 0 };
  for (let i = 0; i < ids.length && !state.cancel; i += BATCH_SIZE) {
    const chunk = ids.slice(i, i + BATCH_SIZE);
    try {
      const out = await api('/api/run-batch', { method: 'POST', body: JSON.stringify({ option: optionKey, ids: chunk }) });
      state.log.push(...out.steps);
      addFreed(freed, out.freed);
      for (const item of out.failed) { failed += 1; state.results.set(item.id, { text: item.error, fail: true }); }
    } catch (error) {
      failed += chunk.length; state.log.push({ command: optionKey + ' (batch)', ok: false, output: error.message });
      state.notice = { text: error.message, fail: true }; break;
    }
    state.progress.done += chunk.length; render();
  }
  const done = state.progress.done;
  state.progress = null; state.selected.clear(); state.confirmText = '';
  recordFreed(freed);
  const outcome = [failed ? T.batchFailed(failed) : T.batchDone(done), freedText(freed)].filter(Boolean).join(' ');
  state.notice = state.notice ?? { text: outcome, fail: failed > 0 };
  await load(false);
}

function dock(findings) {
  if (state.progress) {
    const cancel = el('button', { type: 'button', className: 'small danger', textContent: T.cancel });
    cancel.addEventListener('click', () => { state.cancel = true; cancel.disabled = true; });
    return el('div', { className: 'dock' }, el('div', { className: 'dock-inner' },
      el('strong', { textContent: state.progress.label }), el('progress', { max: state.progress.total, value: state.progress.done }),
      el('span', { className: 'count', textContent: T.progress(state.progress.done, state.progress.total) }), cancel));
  }
  if (!state.selected.size) return null;
  const chosen = findings.filter((f) => state.selected.has(f.id));
  const common = chosen.length ? chosen[0].options.filter((o) => o.key !== 'keep' && !o.input && chosen.every((f) => f.options.some((x) => x.key === o.key && !x.input))) : [];
  const clear = el('button', { type: 'button', className: 'small ghost', textContent: T.clear });
  clear.addEventListener('click', () => { state.selected.clear(); state.pending = null; render(); });
  const inner = el('div', { className: 'dock-inner' }, el('strong', { textContent: withTotal(T.selected(state.selected.size), chosen) }));
  if (!common.length) inner.append(el('span', { className: 'sub', textContent: T.mixed }));
  const pending = state.pending;
  for (const option of common) {
    if (pending && pending.key !== option.key) continue;
    const label = (T.options[option.key] ?? option.key) + ' (' + chosen.length + ')';
    if (!pending) {
      const button = el('button', { type: 'button', className: 'small ' + (option.destructive ? 'danger' : 'primary'), textContent: label });
      button.addEventListener('click', () => { state.pending = { key: option.key, destructive: option.destructive }; state.confirmText = ''; render(); });
      inner.append(button);
      continue;
    }
    const need = String(chosen.length);
    const typed = el('input', { type: 'text', id: 'confirm', value: state.confirmText, placeholder: T.typeCount(need), ariaLabel: T.typeCount(need) });
    const go = el('button', { type: 'button', className: 'small ' + (option.destructive ? 'danger armed' : 'primary'), textContent: T.run + ': ' + label, disabled: option.destructive && state.confirmText.trim() !== need });
    typed.addEventListener('input', () => { state.confirmText = typed.value; go.disabled = option.destructive && typed.value.trim() !== need; });
    go.addEventListener('click', () => runBatch(option.key, chosen.map((f) => f.id)));
    if (option.destructive) inner.append(typed);
    inner.append(go);
  }
  inner.append(el('span', { className: 'spacer' }), clear);
  return el('div', { className: 'dock' }, inner);
}

function loader() {
  const seconds = 0;
  const step = T.loadingSteps[0];
  const nodes = el('div', { className: 'nodes', ariaHidden: 'true' }, el('span', { className: 'node' }), el('span', { className: 'link' }), el('span', { className: 'node' }), el('span', { className: 'link' }), el('span', { className: 'node' }));
  return el('div', { className: 'loader', role: 'status' }, nodes, el('p', { className: 'step', textContent: step }), el('p', { className: 'elapsed', textContent: seconds + T.seconds }), el('p', { className: 'sub', textContent: T.loadingNote }));
}

function render() {
  const active = document.activeElement;
  const focusId = active && active.id; const caret = active && active.selectionStart;
  draw();
  if (focusId) {
    const node = document.getElementById(focusId);
    if (node) { node.focus(); if (caret != null && node.setSelectionRange) { try { node.setSelectionRange(caret, caret); } catch (error) { console.warn(error); } } }
  }
}

function draw() {
  const root = $('#app');
  root.replaceChildren();
  if (state.fatal) { root.append(el('p', { className: 'result fail', textContent: state.fatal })); return; }
  if (!state.data) { root.append(loader()); return; }
  const { data } = state;
  const live = data.findings.filter((f) => !state.dismissed.has(f.id));
  const count = (sev) => live.filter((f) => f.severity === sev).length;
  if (!state.tab || (state.tab !== 'all' && !count(state.tab))) state.tab = TABS.find((tab) => tab === 'all' || count(tab)) ?? 'all';
  const inTab = live.filter((f) => matches(f) && (state.tab === 'all' || f.severity === state.tab));
  const visible = inTab;
  const refresh = el('button', { type: 'button', className: 'small', textContent: T.refresh, title: T.refreshHint, disabled: state.busy });
  refresh.addEventListener('click', () => load(true));
  if (state.busy) root.append(el('div', { className: 'topbar', role: 'progressbar' }));
  root.append(
    el('header', { className: 'head' }, el('h1', { textContent: T.title }), refresh),
    el('p', { className: 'sub mono', textContent: data.root + '  |  ' + T.base + ': ' + data.baseRef + (state.measuring ? '  |  ' + T.measuring : '') }),
    el('p', { className: 'summary', textContent: live.length ? T.summary(live.length, count('safe'), count('review'), count('risk')) : T.none }),
    ...data.warnings.map((w) => el('p', { className: 'warn', textContent: T.warn[w.code] ?? w.code, title: w.detail ?? '' })));
  // After a single action the notice already says it all; the total starts to matter from the second on.
  if (state.freedActions > 1) {
    const { disk, objects } = state.freed;
    root.append(el('p', { className: 'freed', textContent: T.sessionTotal(disk ? fmt(disk) : '', objects ? fmt(objects) : '') }));
  }
  if (state.notice) {
    const close = el('button', { type: 'button', className: 'small ghost', textContent: 'x', ariaLabel: T.hide });
    close.addEventListener('click', () => { state.notice = null; render(); });
    root.append(el('p', { className: 'notice' + (state.notice.fail ? ' fail' : '') }, state.notice.text, close));
  }
  root.append(toolbar(live.filter(matches)), filters());
  const list = el('div', { className: state.busy ? 'dim' : '' });
  if (!visible.length) list.append(el('p', { className: 'empty', textContent: T.emptyTab }));
  for (const group of GROUP_ORDER) {
    const inGroup = visible.filter((f) => f.group === group);
    if (inGroup.length) list.append(groupView(group, inGroup));
  }
  root.append(list);
  if (state.log.length) {
    root.append(el('section', { className: 'log' }, el('h2', { textContent: T.log }),
      el('pre', { textContent: state.log.slice(-200).map((s) => (s.ok ? '$ ' : '! ') + s.command + (s.output ? '\\n' + s.output : '')).join('\\n') })));
  }
  const bar = dock(data.findings);
  if (bar) root.append(bar);
}
load(true);
`;

function toSource(value) {
  if (typeof value === 'function') return value.toString();
  if (Array.isArray(value)) return `[${value.map(toSource).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value).map(([key, inner]) => `${JSON.stringify(key)}:${toSource(inner)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const scriptSafe = (source) => source.replace(/<\/(script)/gi, '<\\/$1');

export function renderPage({ token, lang }) {
  const safeLang = lang === 'en' ? 'en' : 'pt-BR';
  return `<!doctype html>
<html lang="${safeLang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${STRINGS[safeLang].title}</title><style>${CSS}</style></head>
<body><main id="app"></main>
<script>
const TOKEN = ${JSON.stringify(token)};
const LANG = ${JSON.stringify(safeLang)};
const GROUP_ORDER = ${JSON.stringify(GROUP_ORDER)};
const STRINGS = ${scriptSafe(toSource(STRINGS))};
${formatBytes.toString()}
${CLIENT}
</script></body></html>`;
}
