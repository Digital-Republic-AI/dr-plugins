// A roster entry for the tests, as the engine's `$.agent.list` answers one:
// the fields a test names, the rest at rest.
import type { AgentInfo } from 'claude-code'

export function agentInfo(fields: Partial<AgentInfo> & Pick<AgentInfo, 'id' | 'status'>): AgentInfo {
  return {
    description: '',
    type: 'teammate',
    kind: 'in_process_teammate',
    taskStatus: 'running',
    label: fields.name ?? fields.id,
    startTime: 0,
    cwd: '/repo',
    tokenCount: 0,
    tokenSamples: [],
    hasRow: false,
    ...fields,
  }
}
