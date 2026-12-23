import { expect, it } from 'vitest'
import { parseTrial } from './logic'
import { diff, fromRows, toRow } from './sync'
import type { AppData } from './types'

const base = (): AppData => ({
  standards: [],
  trials: [parseTrial({ trial_id: '9_1', season: 2026, collect: [{ category: 'vigor', what: 'Rate', when: ['V3', 'V5'] }], spray: [], due_dates: [], questions: [] }, 2026)],
})
const none = { added: [], removed: [], edited: [], checked: [], unchecked: [], standards: false }
const completion = { status: 'done' as const, by: 'Ana', date: '2026-06-01', note: 'ok' }

it('sends a check-off without touching the trial itself', () => {
  const before = base()
  const after = structuredClone(before)
  const visit = after.trials[0].tasks[0].visits[1]
  visit.completion = completion
  expect(diff(before, after)).toEqual({ ...none, checked: [{ item_id: visit.id, trial_id: after.trials[0].id, completion }] })
  expect(diff(after, before)).toEqual({ ...none, unchecked: [visit.id] })
  expect(JSON.stringify(toRow(after.trials[0]))).not.toContain('completion')
})

it('saves planting as a check-off on the trial', () => {
  const before = base()
  const after = structuredClone(before)
  const { id } = after.trials[0]
  after.trials[0].planting.completion = completion
  expect(diff(before, after)).toEqual({ ...none, checked: [{ item_id: id, trial_id: id, completion }] })
})

it('spots edited, added and removed trials', () => {
  const before = base()
  const after = structuredClone(before)
  after.trials[0].farm = 'North'
  expect(diff(before, after)).toEqual({ ...none, edited: [before.trials[0].id] })
  expect(diff(before, before)).toEqual(none)
  expect(diff(before, { ...before, trials: [] }).removed).toEqual([before.trials[0].id])
  expect(diff({ ...before, trials: [] }, before).added).toHaveLength(1)
})

it('puts trials and check-offs back together', () => {
  const trial = base().trials[0]
  const item_id = trial.tasks[0].visits[0].id
  const [loaded] = fromRows([{ ...toRow(trial), version: 1 }], [{ item_id, trial_id: trial.id, status: 'done', date: '2026-06-01', note: 'ok', name: 'Ana' }])
  trial.tasks[0].visits[0].completion = completion
  expect(loaded).toEqual(trial)
})
