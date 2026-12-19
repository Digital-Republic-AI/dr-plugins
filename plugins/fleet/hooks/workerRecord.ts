// A lead's record of the workers it started, kept in the store so a worker
// finds itself there. Nothing here touches `$`.

// `updatedAt` is null for a record written before the fleet kept the time.
export type WorkerRecord = { names: string[]; updatedAt: number | null }

function stringsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((n): n is string => typeof n === 'string') : []
}

// Reads the record as stored: the list of names an earlier version wrote, or
// the names with the time of the last one added. Null for anything else.
export function readWorkerRecord(stored: unknown): WorkerRecord | null {
  if (Array.isArray(stored)) return { names: stringsOf(stored), updatedAt: null }
  if (!stored || typeof stored !== 'object') return null
  const { names, updatedAt } = stored as { names?: unknown; updatedAt?: unknown }
  return Array.isArray(names) ? { names: stringsOf(names), updatedAt: typeof updatedAt === 'number' ? updatedAt : null } : null
}

export function withWorkerName(record: WorkerRecord | null, name: string, now: number): WorkerRecord {
  const names = record?.names ?? []
  return { names: names.includes(name) ? names : [...names, name], updatedAt: now }
}

export function isExpiredRecord(record: WorkerRecord, now: number, ttlMs: number): boolean {
  return record.updatedAt !== null && now - record.updatedAt > ttlMs
}
