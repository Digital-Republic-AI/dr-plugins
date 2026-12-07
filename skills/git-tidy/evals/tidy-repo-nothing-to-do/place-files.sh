#!/usr/bin/env bash
set -eu
git init -q --bare ../origin.git
git init -q -b main .
git config user.email eval@example.com
git config user.name eval
git remote add origin ../origin.git
echo base > a.txt && git add a.txt && git commit -qm init && git push -q -u origin main
git remote set-head origin main
