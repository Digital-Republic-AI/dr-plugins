import { expect, test } from 'claude-code/testing'

import type { RunState, Worker } from '../types'
import { endedUnits, finishUnit, pickUnits, rebindUnit, releaseUnit, startUnit, unitWorkerName } from './run'

test('a unit is named for its items and the room cuts the units picked', () => {
  const units = [
    { id: 'T2', agent: 'a', tasks: ['T2'] },
    { id: 'T4', agent: null, tasks: ['T4'] },
  ]
  expect(unitWorkerName(units[0]!)).toBe('task-T2')
  expect(unitWorkerName({ id: 'x', agent: null, tasks: ['T2', 'T3'] })).toBe('task-T2-T3')
  expect(pickUnits(units, 1).map(u => u.id)).toEqual(['T2'])
  expect(pickUnits(units, 0)).toEqual([])
  expect(pickUnits(units, -1)).toEqual([])
})

test('a run tracks units from start to finish', () => {
  let run: RunState = { task: 't', units: {}, running: [], finished: [] }
  run = startUnit(run, 'task-T2', ['T2'])
  run = startUnit(run, 'task-T4', ['T4'])
  expect(run.running).toEqual(['T2', 'T4'])
  run = finishUnit(run, 'task-T2')
  expect(run.running).toEqual(['T4'])
  expect(run.finished).toEqual(['T2'])
  expect(finishUnit(run, 'nobody')).toEqual(run)
})

test('a queued unit follows its renamed worker, and a refused one is released and halts the run', () => {
  const reserved = startUnit({ task: 't', units: { 'task-T9': ['T9'] }, running: ['T9'], finished: [] }, 'task-T1', ['T1'])
  const moved = rebindUnit(reserved, 'task-T1', 'task-T1-2')
  expect(moved.units).toEqual({ 'task-T9': ['T9'], 'task-T1-2': ['T1'] })
  expect(moved.running).toEqual(['T9', 'T1'])
  const released = releaseUnit(reserved, 'task-T1', 'agent teams are off')
  expect(released.units).toEqual({ 'task-T9': ['T9'] })
  expect(released.running).toEqual(['T9'])
  expect(released.halted).toBe('agent teams are off')
  expect(releaseUnit(released, 'task-T9', 'later').halted).toBe('agent teams are off')
})

test('a unit is given up once its worker ended without a report and the grace passed', () => {
  const worker = (name: string, isDone: boolean, lastSeenAt = 0): Worker => ({ name, agentId: name, status: isDone ? 'completed' : 'running', startedAt: 0, lastSeenAt, isDone })
  const run: RunState = { task: 't', units: { 'task-T1': ['T1'], 'task-T2': ['T2'], 'task-T3': ['T3'], 'task-T4': ['T4'], 'task-T5': ['T5'] }, running: ['T1', 'T2', 'T4', 'T5'], finished: ['T3'] }
  const workers = [worker('task-T1', true, 100), worker('task-T2', false), worker('task-T3', true, 100), worker('task-T5', true, 900)]
  // T2 is at work, T3 already reported, T4 waits in the queue, T5 ended a moment ago.
  expect(endedUnits(run, workers, ['task-T4'], 1000, 500)).toEqual(['task-T1'])
  expect(endedUnits(run, workers, ['task-T4'], 1400, 500)).toEqual(['task-T1', 'task-T5'])
  // A worker the state does not hold is not taken for an ended one.
  expect(endedUnits(run, [], [], 1000, 0)).toEqual([])
})
