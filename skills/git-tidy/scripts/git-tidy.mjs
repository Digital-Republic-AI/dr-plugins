#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { audit } from './lib/audit.mjs';
import { LOG_LOCALE, SIZE_SCOPE } from './lib/constants.mjs';
import { formatBytes } from './lib/format.mjs';
import { startServer } from './lib/server.mjs';
import { createSizeCache } from './lib/sizes.mjs';

const EXIT_USAGE = 2;
const EXIT_GIT = 3;

const USAGE = `Usage: git-tidy.mjs <serve|audit> [options]
  serve   Open the interactive page on a local port (default)
  audit   Print the findings and exit

Options:
  --repo <path>   Repository to inspect (default: current directory)
  --base <name>   Base branch (default: origin's HEAD, else main)
  --lang <code>   pt-BR (default) or en
  --no-fetch      Skip "git fetch --prune" before auditing
  --port <n>      Port for serve (default: random)
  --no-open       Do not open the browser
  --sizes         audit: measure the space each finding takes
  --json          audit: print the raw JSON`;

function parse() {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: {
        repo: { type: 'string' }, base: { type: 'string' }, lang: { type: 'string', default: 'pt-BR' },
        'no-fetch': { type: 'boolean' }, port: { type: 'string' }, 'no-open': { type: 'boolean' }, json: { type: 'boolean' },
        sizes: { type: 'boolean' },
      },
    });
    return { values, command: positionals[0] ?? 'serve' };
  } catch (error) {
    console.error(`${error.message}\n\n${USAGE}`);
    process.exit(EXIT_USAGE);
  }
}

function openBrowser(url) {
  const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start' : 'xdg-open';
  const child = spawn(opener, [url], { stdio: 'ignore', detached: true, shell: process.platform === 'win32' });
  child.on('error', (error) => console.error(`git-tidy: could not open a browser (${error.message}); open the URL by hand.`));
  child.unref();
}

function summarize(result) {
  const lines = [`${result.root}  (base: ${result.baseRef})`];
  for (const warning of result.warnings) lines.push(`warning: ${warning.code}${warning.detail ? ` - ${warning.detail}` : ''}`);
  if (!result.findings.length) lines.push('Nothing to tidy.');
  for (const finding of result.findings) {
    const options = finding.options.map((option) => option.key).join(' | ');
    lines.push(`[${finding.severity}] ${finding.id}  ->  ${options}${sizeNote(finding.size)}`);
  }
  return lines.join('\n');
}

function sizeNote(size) {
  if (!size?.bytes) return '';
  const where = size.scope === SIZE_SCOPE.DISK ? 'on disk' : 'of git objects, reclaimed by gc';
  return `  (${formatBytes(size.bytes, LOG_LOCALE)} ${where})`;
}

async function attachSizes(findings) {
  const sizes = await createSizeCache().all(findings);
  for (const finding of findings) finding.size = sizes[finding.id] ?? null;
}

async function main() {
  const { values, command } = parse();
  const repo = resolve(values.repo ?? process.cwd());
  const common = { repo, base: values.base };
  if (command === 'audit') {
    const result = await audit({ ...common, fetch: !values['no-fetch'] });
    if (values.sizes) await attachSizes(result.findings);
    console.log(values.json ? JSON.stringify(result, null, 2) : summarize(result));
    return;
  }
  if (command !== 'serve') {
    console.error(`Unknown command "${command}".\n\n${USAGE}`);
    process.exit(EXIT_USAGE);
  }
  const { url } = await startServer({ ...common, lang: values.lang, port: values.port ? Number(values.port) : 0 });
  console.log(`git-tidy listening on ${url}\nPress Ctrl+C to stop.`);
  if (!values['no-open']) openBrowser(url);
}

main().catch((error) => {
  console.error(`git-tidy: ${error.message}`);
  process.exit(EXIT_GIT);
});
