---
name: git-tidy
description: Audits the git organization of a repository and opens a local page where each finding has its own buttons and text fields to act on it. Finds local branches already merged into the base (including squash and rebase merges, through merged PRs), merged branches still on origin, worktrees that can be removed, pruned or hold uncommitted work, branches and worktrees never pushed or with unpushed commits, uncommitted changes in the main tree and old stashes. Choosing an option on the page runs the matching git command on the spot, with an inline confirmation for destructive ones. Use it whenever the user wants to clean up, tidy or check the state of branches, worktrees, stashes or unpushed work, e.g. "limpa as branches já mergeadas", "quais worktrees posso remover", "o que ficou sem commit ou push", "organiza o git do projeto", "audit my git state", "stale branches", "prune worktrees", even without saying "tidy". Not for resolving conflicts, rewriting history or opening PRs.
license: MIT
compatibility: Requires Node.js 18+ and git (2.31+ to measure the space held by branches and stashes). The GitHub CLI (gh) signed in is optional and only improves detection of squash-merged branches. The page runs on 127.0.0.1, so the user needs a browser on the same machine as the repository.
argument-hint: "[audit] [--repo <path>] [--base <branch>] [--lang pt-BR|en] [--no-fetch] [--sizes]"
allowed-tools: Bash(node ${CLAUDE_SKILL_DIR}/scripts/*)
metadata:
  version: "1.1.0"
---

# Git tidy

Git state piles up quietly: branches that were merged weeks ago, worktrees nobody remembers, a stash from last month, a branch that only exists on this laptop. Listing them is easy; the cost is deciding for each one and typing the right command. This skill finds them all, then hands the decisions to the user on a page where every finding carries its own options. Picking an option runs it.

The agent audits and opens the page. It does not pick options for the user and does not run the cleanup commands itself: the page is the decision surface, because the user knows which old branch still matters and Claude does not.

Talk to the user in their language (Portuguese with full diacritics when they write in Portuguese) and pass the matching `--lang`. No emojis.

## Script

`scripts/git-tidy.mjs` has two commands, both Node standard library only.

| Command | What it does |
|---------|--------------|
| `audit` | Runs `git fetch --prune`, inspects the repository and prints one line per finding (`--json` prints the full data). Read-only apart from the fetch. |
| `serve` (default) | Same audit, then serves the interactive page on `127.0.0.1` at a random port, protected by a one-time token in the URL, and opens the browser. Stays running until stopped. |

| Option | Use |
|--------|-----|
| `--repo <path>` | Repository to inspect. Default: the current directory. |
| `--base <name>` | Base branch that "merged" is measured against. Default: origin's HEAD, else `main`. |
| `--lang pt-BR\|en` | Language of the page. Default `pt-BR`. |
| `--no-fetch` | Skip the fetch (offline, or the user wants a quick look). |
| `--port <n>`, `--no-open` | Fixed port; do not launch the browser (headless or when you only need the URL). |
| `--sizes` | `audit` only: measure the space each finding takes and print it on its line (`size` in `--json`). The page always measures. |

Exit codes: 2 for a usage problem, 3 when git fails (not a repository, base branch missing); the message says which, relay it.

## What it finds

| Finding | Meaning | Options on the page |
|---------|---------|---------------------|
| Uncommitted changes in the main tree | Modified or untracked files | commit all (with a message field), stash, keep |
| Worktree prunable | Its folder no longer exists | prune, keep |
| Worktree with uncommitted changes | Removing it would lose them | commit all (message field), stash, keep |
| Worktree clean and branch merged | Safe to remove | remove, remove and delete the branch, keep |
| Worktree clean, branch not merged | Work lives only in the branch | push (if needed), remove worktree keeping the branch, keep |
| Worktree on a detached HEAD | Flagged as risk when no branch contains the commit | remove, keep |
| Local branch merged into the base | By ancestry, or by a merged PR whose head equals the branch tip | delete, keep |
| Local branch whose remote was deleted, or never pushed | Holds commits outside the base | push, delete, keep |
| Local branch with unpushed commits / current branch ahead or behind | | push or pull (fast-forward only), keep |
| Remote branch already merged | Still on origin | delete on origin, keep |
| Stash | Entries older work parked | drop, keep |

Severity tells the user where to look first: safe (nothing is lost by acting), review (a decision is needed) and risk (acting could lose work, or work exists nowhere else).

## Disk space

Every finding that holds space shows how much, before the user decides, and every removal reports what it gave back. Sizes are in B, KB, MB or GB (1024-based, as `du -h`). There are two kinds, and the difference matters when reporting:

| Kind | Findings | When the space comes back |
|------|----------|---------------------------|
| On disk | Worktrees (the folder, dependencies and build output included) | Right away, when the worktree is removed |
| Git objects | Unmerged or squash-merged local branches, stashes | Later, when git runs garbage collection; deleting the branch or dropping the stash only makes the objects reclaimable |

- A worktree is measured like `du`, except that a file hard-linked from outside the folder (a pnpm store, for instance) is left out: removing the worktree does not free it.
- A branch or stash counts only the objects no other ref holds. A branch merged by ancestry, or one that still has its copy on origin, holds nothing alone and shows no size. Two branches stacked on each other show the shared commits on neither; deleting both reports the whole stack.
- Remote branches show no size: deleting on origin frees nothing on this machine.
- The skill never runs `git gc`. Report git objects as reclaimable, not as freed.

## Safety model

The page never sends a command. It sends a finding id and an option name; the server audits again, checks that the finding and the option exist right now, and builds the git arguments itself. Branch names are never interpolated into a shell: git is spawned with an argument array.

- Destructive options (delete branch, delete on origin, drop stash, remove worktree with a branch) need a second click on the same button; in bulk they need the item count typed.
- The commit option refuses to stage files that look like secrets (`.env`, keys, `credentials`, local settings) and says which; it never forces.
- `git worktree remove` is run without `--force`, so a worktree that became dirty after the audit is not removed.
- Branches are deleted with `-d` when merged by ancestry, and `-D` only for branches proven merged through a PR or when the user explicitly chose delete on an unmerged one.
- The server accepts only its own host, rejects a mismatched origin and requires the token on every request.
- Nothing is amended, rebased or force-pushed; those stay out of scope.

## Workflow

Open the page by default. The skill exists to give the user the decision surface; asking "want me to open it?" only adds a round trip. The one exception is a user who says they only want to look (diagnosis, "só audita", "não executa nada"): then print the audit and stop, mentioning once that the page exists.

1. Start the page right away, in the background: `node <skill>/scripts/git-tidy.mjs serve --lang <lang>` with `run_in_background`. The script prints the URL and opens the browser; the page then runs the audit itself. Read the printed URL from its output.
2. Reply with a short summary of the findings by severity, naming the risky ones (unpushed work, dirty worktrees), the URL, and the one-line reminder that destructive options need a second click. Use `audit` first only when you need the numbers for the summary and the output of `serve` does not give them.
3. The user chooses on the page; do not relay each result or ask for confirmations in chat. When they come back, run `audit` again to confirm the new state and report what changed, then stop the background server. The server prints one line per action that released space (`git-tidy: freed 1.2 GB on disk`, `git-tidy: 3 MB of git objects left for gc to reclaim`): add them up from its output and report the two totals separately.

If the user is in a remote or headless session where they cannot reach 127.0.0.1 on the machine, say so and fall back to the `audit --sizes` output: present the options in chat with the size of each item, run the commands the user confirms, one by one, with the same care the page would apply, and report the space of what was removed from the sizes measured before.

## The page

The page audits when it opens (with a fetch), showing an animated loader with the current step and elapsed seconds, and a thin progress bar on later refreshes and actions. The refresh button is a small secondary control in the header: the page already audits on open and after every action.

- **Tabs by severity** (safe, review, risk, all) with counts. The first tab with something in it opens by default, so the user lands on what can be cleaned right away.
- **Compact rows**: severity, name (for worktrees the folder name, with branch and full path in gray), age ("há 63 dias") with the date of the last commit and the author, the options as buttons, and a Details toggle with the full explanation, the exact git commands and any text field (such as the commit message).
- **Size**: each row shows the space the item takes (bold for a folder on disk, gray for git objects), measured in the background after the findings appear; the group header and the bulk bar show the total of their items, and Details says when that space comes back.
- **Freed space**: after a removal a notice says how much disk space was freed and how much was left for gc to reclaim; from the second removal on, a line under the summary keeps the total of the session.
- **Search**: text search over name and author.
- **Sorting** within each list: by type, oldest first, newest first, name or largest first.
- **Collapse and expand** per group, and per prefix (`feat/`, `fix/`, `cc/`...) inside the remote branches. Groups with more than 60 findings start collapsed so a repository with hundreds of branches opens fast.
- **Bulk actions**: a checkbox per row and one per list or prefix select findings; a bar docked at the bottom offers the options all of them share. A destructive bulk action asks the user to type the number of items; a non-destructive one asks for one confirmation. Chunks of 100 are sent one after another with a progress bar and a Cancel button, and remote branches of a chunk go out in a single `git push origin --delete`.

## Notes

- Merged detection by ancestry is exact. Squash and rebase merges leave the branch outside the base history, so they are recognised only through `gh pr list --state merged`; without gh the page shows a warning and those branches appear as unmerged (the safe direction).
- A remote branch whose tip equals the base tip is hidden, because it cannot be told apart from a branch someone just created.
- The page keeps a log of every command it ran and its output.
