import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import type { Note } from '../types'
import { MAX_NOTES, MAX_TEXT, STORE_BUSY, failureText, isFailureText, makeNote, nextNoteId, noticeIn, parseNoteArgs, readNotes } from './core'

const PANE = {
  plugin: 'notes',
  component: 'Pane',
  requestId: 'notes-board',
  props: {
    title: 'Post-its',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const SURFACES = ['terminal', 'desktop', 'vscode', 'mobile'] as const
const SEEDED_VERSION = 1
const OPENED = 'Quadro de post-its aberto.'

const stored = (id: number, text: string, project = 'acme-shop'): Note => ({ id, text, createdAt: 0, color: 0, project })

// Stands for the engine: a store in memory that keeps a version per key, a
// project root, a pane that opens, and the toasts shown.
function engine(on: On, seed: Record<string, unknown> = {}, isPlaced = true) {
  const values: Record<string, unknown> = { ...seed }
  const versions: Record<string, number> = Object.fromEntries(Object.keys(seed).map(key => [key, SEEDED_VERSION]))
  const rivalWrites: Record<string, (() => void)[]> = {}
  const write = (key: string, value: unknown) => {
    values[key] = JSON.parse(JSON.stringify(value))
    versions[key] = (versions[key] ?? 0) + 1
  }
  const world = {
    values,
    toasts: [] as string[],
    isStoreDown: false,
    // Every conditional write finds that another session wrote first.
    isContended: false,
    otherSessionWrites: write,
    // What another session does between this one's read of `key` and its write.
    beforeWrite(key: string, act: () => void) {
      rivalWrites[key] = [...(rivalWrites[key] ?? []), act]
    },
  }
  on('store.get', (_, e) => {
    if (world.isStoreDown) throw new Error('store down')
    return { value: values[e.key], version: versions[e.key] ?? 0 }
  })
  on('store.set', (_, e) => {
    if (world.isStoreDown) throw new Error('store down')
    rivalWrites[e.key]?.shift()?.()
    if (world.isContended) write(e.key, values[e.key] ?? null)
    const version = versions[e.key] ?? 0
    if (e.ifVersion !== undefined && e.ifVersion !== version) return { value: { isSet: false, version } }
    write(e.key, e.value)
    return { value: e.ifVersion === undefined ? undefined : { isSet: true, version: version + 1 } }
  })
  on('session.root', () => ({ value: '/home/dev/acme-shop' }))
  on('command.register', (_, e) => ({ value: { command: e.name } }))
  on('ui.open', () => ({ value: isPlaced ? { isPlaced: true } : { isPlaced: false, reason: 'no-surface' } }))
  on('ui.toast', (_, e) => {
    world.toasts.push(e.text)
    return { value: undefined }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return world
}

const note = ($: Engine, args: string) =>
  $.command.run({ command: 'note', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 80 } })

const start = ($: Engine, surface: (typeof SURFACES)[number] = 'desktop') =>
  $.session.start({ cwd: '/home/dev/acme-shop', surface, isInteractive: true })

const row = ($: Engine, surface: (typeof SURFACES)[number], args: string, text: string) =>
  $.ui.mount({ plugin: 'notes', surface, component: 'CommandOutput', props: { command: 'note', args, text, isErrored: false } })

test('parses the /note arguments', async () => {
  expect(parseNoteArgs('')).toEqual({ kind: 'open' })
  expect(parseNoteArgs('  comprar café  ')).toEqual({ kind: 'add', text: 'comprar café' })
  expect(parseNoteArgs('rm 3')).toEqual({ kind: 'remove', id: 3 })
  expect(parseNoteArgs('apagar #12')).toEqual({ kind: 'remove', id: 12 })
  expect(parseNoteArgs('rm o cache do build')).toEqual({ kind: 'add', text: 'rm o cache do build' })
  expect(parseNoteArgs('lista')).toEqual({ kind: 'open' })
  expect(parseNoteArgs('ajuda')).toEqual({ kind: 'help' })
})

test('a note keeps at most MAX_TEXT characters', () => {
  expect(makeNote(1, 'a'.repeat(MAX_TEXT + 1), 'acme-shop', 0).text).toHaveLength(MAX_TEXT)
  expect(makeNote(1, 'curta', 'acme-shop', 0).text).toBe('curta')
})

test('the next number is past every number ever given', () => {
  expect(nextNoteId([], undefined)).toBe(1)
  expect(nextNoteId([stored(1, 'a'), stored(7, 'b')], undefined)).toBe(8)
  expect(nextNoteId([stored(1, 'a')], 7)).toBe(8)
  expect(nextNoteId([stored(9, 'a')], 7)).toBe(10)
  expect(nextNoteId([], 'sete')).toBe(1)
})

test('a failure line names what failed and is told apart from a list', () => {
  expect(failureText('add', 'disco cheio')).toBe('Não consegui salvar a nota: disco cheio')
  expect(failureText('remove', 'x')).toBe('Não consegui apagar a nota: x')
  expect(failureText('open', 'x')).toBe('Não consegui ler as notas: x')
  expect(isFailureText(failureText('open', 'x'))).toBe(true)
  expect(isFailureText('#1 Não consegui falar com o fornecedor  (01/01 10:00)')).toBe(false)
  expect(isFailureText('Nenhuma nota ainda. Use /note <texto>.')).toBe(false)
})

test('the notice of an answer is its closing line', () => {
  const notice = 'O quadro não aparece nesta tela, então as notas estão listadas aqui. Motivo: no-surface'
  expect(noticeIn(`#1 primeira  (01/01 10:00)\n\n${notice}`)).toBe(notice)
  expect(noticeIn('#1 primeira  (01/01 10:00)')).toBe('')
})

test('malformed stored notes are left out', () => {
  expect(readNotes('notas')).toEqual([])
  expect(readNotes([stored(1, 'boa'), { id: '2', text: 'id errado' }, null, 'solta'])).toEqual([stored(1, 'boa')])
})

test('/note <text> stores a post-it and the pane draws it, on every surface', async ($, on) => {
  const world = engine(on)
  await start($)

  expect((await note($, 'Revisar o PR do checkout')).text).toBe('Nota #1 anotada.')
  expect((await note($, 'Ligar para o fornecedor às 15h')).text).toBe('Nota #2 anotada.')
  expect(world.values.notes).toHaveLength(2)

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Revisar o PR/ }))?.text).toBe('Revisar o PR do checkout')
    expect((await ui.find({ type: 'Text', text: /notas/ }))?.text).toBe('2 notas')
    await ui.unmount()
  }
})

test('notes from an earlier session load, and the pane button deletes one', async ($, on) => {
  const world = engine(on, { notes: [stored(7, 'Atualizar o changelog')] })
  await start($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /changelog/ }))?.text).toBe('Atualizar o changelog')
  await ui.press({ key: 'del-7' })
  expect(world.values.notes).toEqual([])
  expect((await ui.find({ type: 'Text', text: /Nenhuma nota/ }))?.text).toBe('Nenhuma nota ainda. Use /note <texto>.')
  await ui.unmount()
})

test('/note rm answers in the chat', async ($, on) => {
  const world = engine(on)
  await start($, 'terminal')
  await note($, 'Primeira')
  await note($, 'Segunda')

  expect((await note($, 'rm 1')).text).toBe('Nota #1 apagada.')
  expect((await note($, 'rm 9')).text).toBe('Não existe nota #9.')
  expect((world.values.notes as Note[]).map(n => n.text)).toEqual(['Segunda'])
})

test('where the pane shows, the notes are drawn there and not in the chat', async ($, on) => {
  engine(on, { notes: [stored(1, 'só no quadro')] })
  await start($, 'terminal')

  for (const args of ['', 'lista', 'list']) {
    const text = (await note($, args)).text ?? ''
    expect(text).toBe(OPENED)
    for (const surface of SURFACES) {
      const ui = await row($, surface, args, text)
      expect(await ui.find({ type: 'Button', key: 'del-1' })).toBeUndefined()
      expect(await ui.find({ type: 'Text', text: /só no quadro/ })).toBeUndefined()
      await ui.unmount()
    }
  }
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /quadro/ }))?.text).toBe('só no quadro')
  await ui.unmount()
})

test('where no pane is drawn, /note lists the notes in the chat', async ($, on) => {
  engine(on, {}, false)
  await start($, 'mobile')

  expect((await note($, 'ver no cli tambem')).text).toMatch(/^Nota #1 anotada\. Esta tela não mostra painéis/)
  expect((await note($, '')).text).toMatch(/^#1 ver no cli tambem .*\n\nO quadro não aparece nesta tela/)
})

test('the chat row of /note draws the cards where no pane shows, and says why', async ($, on) => {
  engine(on, { notes: [stored(4, 'Ver no cli também', 'dr-plugins')] }, false)
  await start($, 'mobile')
  const text = (await note($, '')).text ?? ''

  for (const surface of SURFACES) {
    const ui = await row($, surface, '', text)
    expect((await ui.find({ type: 'Text', text: /cli/ }))?.text).toBe('Ver no cli também')
    expect(await ui.find({ type: 'Button', key: 'del-4' })).toBeTruthy()
    expect((await ui.find({ type: 'Text', text: /Motivo/ }))?.text).toMatch(/^O quadro não aparece nesta tela.* Motivo: no-surface$/)
    await ui.unmount()
  }
})

test('no answer of /note reaches the model', async ($, on) => {
  engine(on, { notes: [stored(1, 'senha do staging no cofre', 'outro-projeto')] }, false)
  await start($, 'mobile')

  for (const args of ['', 'lista', 'mais uma', 'rm 1', 'rm 9', 'ajuda']) {
    const out = await note($, args)
    expect(out.isTextDisplayOnly).toBe(true)
    expect(out.context).toBeUndefined()
  }
})

test('a failed command says what failed and why', async ($, on) => {
  const world = engine(on, { notes: [stored(1, 'antiga')] })
  await start($)
  world.isStoreDown = true

  const failures = { 'outra nota': /^Não consegui salvar a nota: ./, 'rm 1': /^Não consegui apagar a nota: ./, lista: /^Não consegui ler as notas: ./ }
  for (const [args, expected] of Object.entries(failures)) {
    const out = await note($, args)
    expect(out.text).toMatch(expected)
    expect(out.text).not.toMatch(/\[object Object\]/)
    expect(out.isTextDisplayOnly).toBe(true)
  }
})

test('the chat row of a failed /note lista keeps the failure line', async ($, on) => {
  const world = engine(on, { notes: [stored(1, 'antiga')] })
  await start($)
  world.isStoreDown = true
  const text = (await note($, 'lista')).text ?? ''

  for (const surface of SURFACES) {
    const ui = await row($, surface, 'lista', text)
    expect(await ui.find({ type: 'Button', key: 'del-1' })).toBeUndefined()
    expect(await ui.find({ type: 'Text', text: /antiga/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('a note another session wrote shows in the pane after /note', async ($, on) => {
  const world = engine(on, { notes: [stored(1, 'minha')] })
  await start($)
  world.otherSessionWrites('notes', [stored(1, 'minha'), stored(2, 'de outra sessão', 'outro-projeto')])

  await note($, '')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /outra sessão/ }))?.text).toBe('de outra sessão')
  await ui.unmount()
})

test('a note another session wrote shows in the chat cards where no pane shows', async ($, on) => {
  const world = engine(on, { notes: [stored(1, 'minha')] }, false)
  await start($, 'mobile')
  world.otherSessionWrites('notes', [stored(1, 'minha'), stored(2, 'de outra sessão', 'outro-projeto')])

  const text = (await note($, '')).text ?? ''
  expect(text).toMatch(/^#2 de outra sessão/)
  const cards = await row($, 'mobile', '', text)
  expect((await cards.find({ type: 'Text', text: /notas/ }))?.text).toBe('2 notas')
  await cards.unmount()
})

test('a write keeps the note another session added in between', async ($, on) => {
  const world = engine(on, { notes: [stored(1, 'primeira')] })
  await start($)
  world.beforeWrite('notes', () => world.otherSessionWrites('notes', [stored(1, 'primeira'), stored(2, 'da outra sessão')]))

  expect((await note($, 'desta sessão')).text).toMatch(/^Nota #\d+ anotada\.$/)
  expect((world.values.notes as Note[]).map(n => n.text)).toEqual(['primeira', 'da outra sessão', 'desta sessão'])
})

test('a write that keeps losing to another session gives up and says so', async ($, on) => {
  const world = engine(on, { notes: [stored(1, 'primeira')] })
  await start($)
  world.isContended = true

  expect((await note($, 'não entra')).text).toBe(failureText('add', STORE_BUSY))
  expect((world.values.notes as Note[]).map(n => n.text)).toEqual(['primeira'])
})

test('a note number is not given again after its note is deleted', async ($, on) => {
  engine(on)
  await start($)
  await note($, 'um')
  await note($, 'dois')
  await note($, 'rm 2')

  expect((await note($, 'três')).text).toBe('Nota #3 anotada.')
})

test('a board written before the store kept the last number goes on from its highest', async ($, on) => {
  engine(on, { notes: [stored(3, 'antiga'), stored(7, 'mais nova')] })
  await start($)

  expect((await note($, 'nova')).text).toBe('Nota #8 anotada.')
})

test('the board keeps the latest MAX_NOTES notes', async ($, on) => {
  const world = engine(on, { notes: Array.from({ length: MAX_NOTES }, (_, i) => stored(i + 1, `nota ${i + 1}`)) })
  await start($)
  await note($, 'a mais nova')

  const notes = world.values.notes as Note[]
  expect(notes).toHaveLength(MAX_NOTES)
  expect(notes[0]?.id).toBe(2)
  expect(notes[notes.length - 1]?.text).toBe('a mais nova')
})

test('the pane field adds a note, cut to MAX_TEXT', async ($, on) => {
  const world = engine(on)
  await start($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'new' })
  await ui.input({ key: 'compose', text: 'a'.repeat(MAX_TEXT + 1000) })
  expect((await ui.find({ type: 'Text', text: /nota/ }))?.text).toBe('1 nota')
  expect((world.values.notes as Note[])[0]?.text).toHaveLength(MAX_TEXT)
  expect(await ui.find({ type: 'Input', key: 'compose' })).toBeUndefined()
  await ui.unmount()
})

test('a failed write from the pane is said in a toast', async ($, on) => {
  const world = engine(on, { notes: [stored(1, 'fica')] })
  await start($)

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await ui.press({ key: 'new' })
  world.isStoreDown = true
  await ui.press({ key: 'del-1' })
  await ui.input({ key: 'compose', text: 'não entra' })

  expect(world.toasts).toHaveLength(2)
  expect(world.toasts[0]).toMatch(/^Não consegui apagar a nota: ./)
  expect(world.toasts[1]).toMatch(/^Não consegui salvar a nota: ./)
  expect(world.values.notes).toEqual([stored(1, 'fica')])
  expect((await ui.find({ type: 'Text', text: /fica/ }))?.text).toBe('fica')
  await ui.unmount()
})

test('a card draws the note larger than its details, a line apart, with a glyph to delete it', async ($, on) => {
  engine(on, { notes: [stored(1, 'primeira'), stored(2, 'segunda')] })
  await start($)

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const text = await ui.find({ type: 'Text', text: /^primeira$/ })
    const details = await ui.find({ type: 'Text', text: /^#1 / })
    const project = await ui.find({ type: 'Text', text: /^acme-shop$/ })
    const remove = await ui.find({ type: 'Button', key: 'del-1' })
    const boxes = await ui.findAll({ type: 'Box' })
    const detailBoxes = boxes.filter(box => box.props.marginTop === 1)

    // The terminal has one text size: there the note is heavier instead.
    expect(text?.props.size).toBe(surface === 'terminal' ? undefined : 'heading')
    expect(text?.props.weight).toBe(surface === 'terminal' ? 'semibold' : undefined)
    expect(details?.props.size).toBe('footnote')
    expect(project?.props.size).toBe('footnote')
    expect(remove?.text).toBe('✕')
    expect(remove?.props.label).toBe('apagar')
    expect(detailBoxes).toHaveLength(2)
    expect(detailBoxes[0]?.text).toMatch(/^#\d+ .*acme-shop$/)
    await ui.unmount()
  }
})
