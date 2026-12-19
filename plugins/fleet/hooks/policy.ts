// What a fleet worker may call, read from an editable policy file. Nothing here touches `$`.
import type { ModelTiers } from './modelChoice'
import { mergeModelTiers } from './modelChoice'

export type WorkerPolicy = { allowedMcpServers: string[]; deniedCommands: string[]; modelTiers: ModelTiers }

export type TeammateIdentity = { name: string; parentSessionId: string }

export const MCP_TOOL_PREFIX = 'mcp__'
const MCP_NAME_SEPARATOR = '__'
const GIT = 'git'
// Global git options that take the next word as their value.
const GIT_OPTIONS_WITH_VALUE = ['-C', '-c', '--git-dir', '--work-tree', '--namespace']
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/
// Characters that end one command and start another outside quotes: lists,
// pipes, background jobs, subshells, groups and command substitutions.
const COMMAND_BREAKS = ';|&\n(){}`'
const QUOTES = `'"`
const DOUBLE_QUOTE = '"'
const WHITESPACE = /\s/
// Words that run the command written after them.
const WRAPPERS = ['sudo', 'doas', 'env', 'command', 'builtin', 'exec', 'time', 'nohup', 'nice', 'xargs', 'if', 'then', 'elif', 'else', 'while', 'until', 'do', '!']
// Shells run the text given to `-c` (`-lc`, ...), and `eval` runs its arguments.
const SHELLS = ['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']
const SHELL_COMMAND_FLAG = /^-[A-Za-z]*c$/
const EVAL = 'eval'
// Where a command substitution opens inside a double-quoted word.
const SUBSTITUTION = /\$\(|`/
// Tools that reach an MCP server named in their input rather than in their name.
const MCP_RESOURCE_TOOLS = ['ListMcpResourcesTool', 'ReadMcpResourceTool']

export function parsePolicy(text: string): WorkerPolicy | { error: string } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (err) {
    return { error: `not JSON: ${String(err)}` }
  }
  const p = (raw ?? {}) as Record<string, unknown>
  const servers = p['allowedMcpServers']
  const commands = p['deniedCommands']
  if (!isStringList(servers) || !isStringList(commands)) return { error: 'allowedMcpServers and deniedCommands must be lists of strings' }
  const modelTiers = mergeModelTiers(p['modelTiers'])
  if ('error' in modelTiers) return modelTiers
  return { allowedMcpServers: servers, deniedCommands: commands, modelTiers }
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(v => typeof v === 'string')
}

// Reads the teammate flags the engine launches a split-pane worker with, from
// the command lines of the process and its ancestors.
export function teammateIdentity(commandLines: string): TeammateIdentity | null {
  for (const line of commandLines.split('\n')) {
    const name = flagValue(line, '--agent-name')
    const parentSessionId = flagValue(line, '--parent-session-id')
    if (name && parentSessionId) return { name, parentSessionId }
  }
  return null
}

function flagValue(line: string, flag: string): string | undefined {
  const words = line.trim().split(/\s+/)
  const at = words.indexOf(flag)
  return at >= 0 ? words[at + 1] : undefined
}

export function mcpServerOf(tool: string): string | null {
  if (!tool.startsWith(MCP_TOOL_PREFIX)) return null
  const server = tool.slice(MCP_TOOL_PREFIX.length).split(MCP_NAME_SEPARATOR)[0]
  return server || null
}

// One word of a shell command; a quoted run (`"git stash"`) is one word.
type Word = { text: string; hasDoubleQuotes: boolean }

// The commands of a shell line, each as its words. Text inside quotes neither
// splits a word nor ends a command.
function commandsOf(line: string): Word[][] {
  const commands: Word[][] = [[]]
  let word: Word | undefined
  let quote = ''
  const close = (current: Word | undefined): undefined => {
    if (current) commands[commands.length - 1]?.push(current)
    return undefined
  }
  for (const char of line) {
    if (quote) {
      if (char === quote) quote = ''
      else if (word) word = { ...word, text: word.text + char }
    } else if (QUOTES.includes(char)) {
      quote = char
      word = { text: word?.text ?? '', hasDoubleQuotes: (word?.hasDoubleQuotes ?? false) || char === DOUBLE_QUOTE }
    } else if (COMMAND_BREAKS.includes(char)) {
      word = close(word)
      commands.push([])
    } else if (WHITESPACE.test(char)) {
      word = close(word)
    } else {
      word = { text: (word?.text ?? '') + char, hasDoubleQuotes: word?.hasDoubleQuotes ?? false }
    }
  }
  close(word)
  return commands.filter(command => command.length > 0)
}

// Answers the denied entry a shell command runs, if any. Every command of the
// line is checked: after `&&`, `;`, `|`, `&`, in a subshell, a group or a
// command substitution, behind an env assignment or a word that runs what
// follows it (`sudo`, `env`, `xargs`, `if`), and in the text handed to a
// shell (`bash -c "..."`, `eval`). A command that only names a denied one in
// a string (`echo "git stash"`) is let through. Git global options
// (`git -C dir stash`) are skipped, and an entry's extra words
// (`git checkout --`) must all appear.
export function deniedCommand(command: string, denied: readonly string[]): string | null {
  for (const words of commandsOf(command)) {
    const texts = withoutAssignments(words.map(word => word.text))
    const hit = denied.find(entry => runs(texts, entry.trim().split(/\s+/).filter(Boolean))) ?? scriptDenial(words, texts, denied)
    if (hit) return hit
  }
  return null
}

function withoutAssignments(texts: readonly string[]): string[] {
  const first = texts.findIndex(text => !ENV_ASSIGNMENT.test(text))
  return first < 0 ? [] : texts.slice(first)
}

function runs(texts: readonly string[], entry: readonly string[]): boolean {
  if (!texts.length || !entry.length) return false
  if (!WRAPPERS.includes(basename(texts[0]!))) return startsWith(texts, entry)
  return texts.some((_, at) => at > 0 && startsWith(texts.slice(at), entry))
}

function startsWith(texts: readonly string[], entry: readonly string[]): boolean {
  if (basename(texts[0] ?? '') !== entry[0]) return false
  if (entry.length === 1) return true
  if (entry[0] !== GIT) return entry.every((w, i) => texts[i] === w)
  const [subcommand, ...rest] = gitArgs(texts)
  return subcommand === entry[1] && entry.slice(2).every(w => rest.includes(w))
}

// The denied entry in the text a command hands to a shell: the argument of
// `-c`, what follows `eval`, and a substitution inside double quotes.
function scriptDenial(words: readonly Word[], texts: readonly string[], denied: readonly string[]): string | null {
  const shellScripts = texts.flatMap((text, at) => (SHELL_COMMAND_FLAG.test(text) && texts.slice(0, at).some(t => SHELLS.includes(basename(t))) ? [texts[at + 1] ?? ''] : []))
  const evalScripts = texts.includes(EVAL) ? [texts.slice(texts.indexOf(EVAL) + 1).join(' ')] : []
  const substitutions = words.filter(word => word.hasDoubleQuotes).flatMap(word => word.text.split(SUBSTITUTION).slice(1))
  for (const script of [...shellScripts, ...evalScripts, ...substitutions]) {
    const hit = deniedCommand(script, denied)
    if (hit) return hit
  }
  return null
}

function gitArgs(words: readonly string[]): string[] {
  let i = 1
  while (i < words.length && words[i]!.startsWith('-')) i += GIT_OPTIONS_WITH_VALUE.includes(words[i]!) ? 2 : 1
  return words.slice(i)
}

function basename(word: string): string {
  return word.slice(word.lastIndexOf('/') + 1)
}

export function policyDenial(tool: string, input: Record<string, unknown>, policy: WorkerPolicy): string | null {
  const server = mcpServerOf(tool) ?? (MCP_RESOURCE_TOOLS.includes(tool) && typeof input['server'] === 'string' ? input['server'] : null)
  if (server && !policy.allowedMcpServers.includes(server)) {
    return `Fleet workers may only use the MCP servers ${policy.allowedMcpServers.join(', ') || '(none)'}; "${server}" is not allowed.`
  }
  if (tool === 'Bash' && typeof input['command'] === 'string') {
    const hit = deniedCommand(input['command'], policy.deniedCommands)
    if (hit) return `Fleet workers may not run "${hit}": other workers share this working tree. Report it to the team lead instead.`
  }
  return null
}
