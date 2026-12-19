import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderSurface } from 'claude-code'

import type { Note } from '../types'
import {
  HELP,
  INK,
  MAX_NOTES,
  PALETTE,
  STORE_BUSY,
  boardNotice,
  failureText,
  isFailureText,
  listText,
  makeNote,
  nextNoteId,
  noticeIn,
  parseNoteArgs,
  projectName,
  readNotes,
  reasonOf,
  stamp,
} from './core'
import type { NoteCommand } from './core'

const PANE = 'notes-board'
const COMMAND = 'note'
const STORE_KEY = 'notes'
// The highest note number ever given. Its own key, so the notes stay the list
// an earlier version of the plugin reads.
const LAST_ID_KEY = 'lastId'
const MAX_WRITE_ATTEMPTS = 5
const CARD_COLUMNS = 26
const CARD_GAP = 1
// Between a note's text and its details (number, time, delete, project).
const DETAILS_GAP = 1
// Drawn on a card's delete button, which keeps the word as its name.
const DELETE_GLYPH = '✕'
const DELETE_LABEL = 'apagar'
const OPENED = 'Quadro de post-its aberto.'
// Said where the surface draws no pane, or the terminal is too narrow for one.
const NO_PANE = 'Esta tela não mostra painéis. Use /note para ver as notas.'

// Change the tag when a note's fields change: it declines what an earlier
// version kept in the session's state.
const board = atom({ plugin: 'notes', key: 'board' } as const, [] as Note[], { shape: 'notes-1' })
const view = atom({ plugin: 'notes', key: 'view' } as const, { isComposing: false })

type $ = EngineInterface

const openBoard = ($: $) => $.ui.open({ id: PANE, title: 'Post-its' })

// `text` is for the person alone: no answer of `/note` goes in a request.
const answer = (text: string) => ({ text, isTextDisplayOnly: true as const })

// The store is the source of truth across sessions; the atom redraws the pane.
const publish = ($: $, notes: Note[]) => update($, board, () => notes)

// Another session may have written since this one last read.
async function loadBoard($: $): Promise<Note[]> {
  const notes = readNotes(await $.store.get(STORE_KEY))
  await publish($, notes)
  return notes
}

// Sessions share the store: a write lands only on the version it read, and is
// made again from what the other session left.
async function rewrite<T>($: $, key: string, change: (stored: unknown) => T): Promise<T> {
  for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
    const held = await $.store.get(key, { isVersioned: true })
    const value = change(held.value)
    const { isSet } = await $.store.set(key, value, { ifVersion: held.version })
    if (isSet) return value
  }
  throw new Error(STORE_BUSY)
}

async function reserveId($: $): Promise<number> {
  const notes = readNotes(await $.store.get(STORE_KEY))
  return rewrite($, LAST_ID_KEY, lastId => nextNoteId(notes, lastId))
}

async function addNote($: $, text: string): Promise<Note> {
  const note = makeNote(await reserveId($), text, projectName(await $.session.root()), Date.now())
  await publish($, await rewrite($, STORE_KEY, stored => [...readNotes(stored), note].slice(-MAX_NOTES)))
  return note
}

async function removeNote($: $, id: number): Promise<boolean> {
  const notes = await loadBoard($)
  if (!notes.some(n => n.id === id)) return false
  await publish($, await rewrite($, STORE_KEY, stored => readNotes(stored).filter(n => n.id !== id)))
  return true
}

// A press has no chat row to answer in, so a failed write is said in a toast.
async function reportFailure($: $, kind: NoteCommand['kind'], work: Promise<unknown>) {
  try {
    await work
  } catch (error) {
    $.ui.toast(failureText(kind, reasonOf(error)))
  }
}

async function composeNote($: $, value: string) {
  await update($, view, s => ({ ...s, isComposing: false }))
  const text = value.trim()
  if (text) await addNote($, text)
}

type Parts = ReturnType<EngineInterface['ui']['resolve']>
type CardLook = { width: number; surface: RenderSurface }

// The note reads larger than its details. The terminal has one text size, so
// there a heavier weight stands for the larger one.
const noteTextLook = (surface: RenderSurface) =>
  surface === 'terminal' ? { weight: 'semibold' as const } : { size: 'heading' as const }

// The post-its as cards, newest first; drawn in the pane and in the chat row.
function cardGrid(parts: Parts, $: $, notes: readonly Note[], look: CardLook) {
  const { Box, Text, Button } = parts
  return (
    <Box flexDirection="row" flexWrap="wrap" gap={CARD_GAP}>
      {notes.map(note => {
        const color = PALETTE[note.color % PALETTE.length]
        return (
          <Box key={`note-${note.id}`} flexDirection="column" width={look.width} borderStyle="round" borderColor={color} backgroundColor={color} paddingX={1}>
            <Text color={INK} wrap="wrap" {...noteTextLook(look.surface)}>
              {note.text}
            </Text>
            <Box flexDirection="column" marginTop={DETAILS_GAP}>
              <Box flexDirection="row" justifyContent="space-between">
                <Text color={INK} dimColor size="footnote">
                  #{note.id} {stamp(note.createdAt)}
                </Text>
                <Button key={`del-${note.id}`} plain label={DELETE_LABEL} onPress={() => reportFailure($, 'remove', removeNote($, note.id))}>
                  {DELETE_GLYPH}
                </Button>
              </Box>
              {note.project && (
                <Text color={INK} dimColor size="footnote" wrap="truncate-end">
                  {note.project}
                </Text>
              )}
            </Box>
          </Box>
        )
      })}
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Anota um post-it, ou abre o quadro sem texto',
      argumentHint: '[texto | rm <n>]',
    })
    await loadBoard($)

    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const cmd = parseNoteArgs(e.args)
    switch (cmd.kind) {
      case 'open': {
        const notes = await loadBoard($)
        const opened = await openBoard($)
        if (opened.isPlaced) return answer(OPENED)
        return answer(`${listText(notes)}\n\n${boardNotice(opened.reason)}`)
      }
      case 'add': {
        const note = await addNote($, cmd.text)
        const opened = await openBoard($)
        if (opened.isPlaced) return answer(`Nota #${note.id} anotada.`)
        return answer(`Nota #${note.id} anotada. ${NO_PANE} Motivo: ${opened.reason}`)
      }
      case 'remove':
        return answer((await removeNote($, cmd.id)) ? `Nota #${cmd.id} apagada.` : `Não existe nota #${cmd.id}.`)
      case 'help':
        return answer(HELP)
    }
  }).catch(($, e, next) => answer(failureText(parseNoteArgs(e.args).kind, next.error.message ?? next.error.kind)))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const parts = $.ui.resolve(e)
    const { Box, Text, Button } = parts
    const Input = 'Input' in parts ? parts.Input : undefined
    const notes = [...(await read($, board))].reverse()
    const v = await read($, view)
    const columns = e.props?.bodyColumns ?? 40
    const width = Math.max(16, Math.min(CARD_COLUMNS, columns))

    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" gap={1}>
          <Text bold>
            {notes.length} {notes.length === 1 ? 'nota' : 'notas'}
          </Text>
          {Input && (
            <Button key="new" plain hotkey="n" label={v.isComposing ? 'cancelar' : 'nova'} onPress={() => update($, view, s => ({ ...s, isComposing: !s.isComposing }))} />
          )}
        </Box>
        {v.isComposing && Input && (
          <Input
            key="compose"
            placeholder="Escreva a nota e tecle Enter"
            submitLabel="Anotar"
            autoFocus
            onSubmit={(value: string) => reportFailure($, 'add', composeNote($, value))}
          />
        )}
        {notes.length === 0 && <Text dimColor>Nenhuma nota ainda. Use /note &lt;texto&gt;.</Text>}
        {cardGrid(parts, $, notes, { width, surface: e.surface })}
      </Box>
    )
  })
  // The notes show in one place: the pane, or where none shows (the mobile
  // app) the chat row of `/note`, as cards instead of plain lines. A failure
  // keeps its line, and the row keeps why the board did not open.
  on('ui.render', { component: 'CommandOutput', props: { command: COMMAND } }, async ($, e, next) => {
    const cmd = parseNoteArgs(e.props.args)
    const isBoard = cmd.kind === 'open' && e.props.text !== OPENED
    if (!isBoard || e.props.isErrored || isFailureText(e.props.text)) return next(e)
    const notice = noticeIn(e.props.text)
    const parts = $.ui.resolve(e)
    const { Box, Text } = parts
    const notes = [...(await read($, board))].reverse()
    const width = Math.max(16, Math.min(CARD_COLUMNS, e.viewport?.columns ?? 40))

    return (
      <Box flexDirection="column" gap={1}>
        <Text bold>
          {notes.length} {notes.length === 1 ? 'nota' : 'notas'}
        </Text>
        {notes.length === 0 && <Text dimColor>Nenhuma nota ainda. Use /note &lt;texto&gt;.</Text>}
        {cardGrid(parts, $, notes, { width, surface: e.surface })}
        {notice && (
          <Text dimColor wrap="wrap">
            {notice}
          </Text>
        )}
      </Box>
    )
  })
}
