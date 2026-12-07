#!/usr/bin/env bash
set -eu
git init -q --bare ../origin.git
git init -q -b main .
git config user.email eval@example.com
git config user.name eval
git remote add origin ../origin.git
echo base > a.txt && git add a.txt && git commit -qm init && git push -q -u origin main
git remote set-head origin main
git checkout -q -b feat/merged && echo b > b.txt && git add b.txt && git commit -qm b
git checkout -q main && git merge -q --no-ff feat/merged -m "merge feat/merged" && git push -q
git checkout -q -b feat/never-pushed && echo c > c.txt && git add c.txt && git commit -qm c && git checkout -q main
git worktree add -q ../wt-merged -b feat/wt-merged
git worktree add -q ../wt-dirty -b feat/wt-dirty && echo wip > ../wt-dirty/wip.txt
echo changed >> a.txt && git stash -q -m "parked change"
