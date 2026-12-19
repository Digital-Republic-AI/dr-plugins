import { expect, test } from 'claude-code/testing'

import { isExpiredRecord, readWorkerRecord, withWorkerName } from './workerRecord'

test('a record is read as written now or as an earlier version wrote it', () => {
  expect(readWorkerRecord({ names: ['w1', 7, 'w2'], updatedAt: 40 })).toEqual({ names: ['w1', 'w2'], updatedAt: 40 })
  // The list of names alone, from before the fleet kept the time.
  expect(readWorkerRecord(['w1', 'w2'])).toEqual({ names: ['w1', 'w2'], updatedAt: null })
  expect(readWorkerRecord(undefined)).toBeNull()
  expect(readWorkerRecord('w1')).toBeNull()
  expect(readWorkerRecord({ updatedAt: 3 })).toBeNull()
})

test('a name is added once and stamps the record', () => {
  expect(withWorkerName(null, 'w1', 5)).toEqual({ names: ['w1'], updatedAt: 5 })
  expect(withWorkerName({ names: ['w1'], updatedAt: 5 }, 'w2', 9)).toEqual({ names: ['w1', 'w2'], updatedAt: 9 })
  expect(withWorkerName({ names: ['w1'], updatedAt: null }, 'w1', 9)).toEqual({ names: ['w1'], updatedAt: 9 })
})

test('a record expires by its time, and one without a time does not', () => {
  expect(isExpiredRecord({ names: [], updatedAt: 0 }, 101, 100)).toBe(true)
  expect(isExpiredRecord({ names: [], updatedAt: 0 }, 100, 100)).toBe(false)
  expect(isExpiredRecord({ names: [], updatedAt: null }, 10_000, 100)).toBe(false)
})
