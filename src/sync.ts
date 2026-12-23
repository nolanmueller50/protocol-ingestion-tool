import type { AppData, Completion, Trial } from './types'

export interface CheckOffRow { item_id: string; trial_id: string; status: Completion['status']; date: string; note: string; name: string }
export interface TrialRow { id: string; season: number; code: string; version: number; data: TrialData }
export type TrialData = Omit<Trial, 'id' | 'season' | 'code'>

type Checkable = { id: string; completion?: Completion }
const checkables = (t: Pick<Trial, 'planting' | 'tasks' | 'applications' | 'deadlines'>): Checkable[] =>
  [t.planting, ...t.applications, ...t.tasks.flatMap((x) => x.visits), ...t.deadlines]

/** The trial as stored: check-offs live in their own table, so they are left out. */
export function toRow(trial: Trial): Omit<TrialRow, 'version'> {
  const { id, season, code, ...data } = structuredClone(trial)
  for (const x of checkables(data)) delete x.completion
  return { id, season, code, data }
}

export function fromRows(rows: TrialRow[], checkOffs: CheckOffRow[]): Trial[] {
  const byItem = new Map(checkOffs.map((c) => [c.item_id, c]))
  return rows.map((r) => {
    const trial: Trial = { ...structuredClone(r.data), id: r.id, season: r.season, code: r.code, planting: { id: r.id } }
    for (const x of checkables(trial)) {
      const c = byItem.get(x.id)
      if (c) x.completion = { status: c.status, by: c.name, date: c.date, note: c.note }
    }
    return trial
  })
}

export interface Changes {
  added: Trial[]
  removed: string[]
  edited: string[]
  checked: { item_id: string; trial_id: string; completion: Completion }[]
  unchecked: string[]
  standards: boolean
}

/** What a person just changed, so that only that is sent to the database. */
export function diff(before: AppData, after: AppData): Changes {
  const old = new Map(before.trials.map((t) => [t.id, t]))
  const ids = new Set(after.trials.map((t) => t.id))
  const c: Changes = {
    added: after.trials.filter((t) => !old.has(t.id)),
    removed: before.trials.filter((t) => !ids.has(t.id)).map((t) => t.id),
    edited: [], checked: [], unchecked: [],
    standards: JSON.stringify(before.standards) !== JSON.stringify(after.standards),
  }
  for (const t of after.trials) {
    const was = old.get(t.id)
    if (!was || JSON.stringify(was) === JSON.stringify(t)) continue
    if (JSON.stringify(toRow(was)) !== JSON.stringify(toRow(t))) c.edited.push(t.id)
    const wasDone = new Map(checkables(was).map((x) => [x.id, x.completion]))
    for (const x of checkables(t)) {
      if (x.completion && !wasDone.get(x.id)) c.checked.push({ item_id: x.id, trial_id: t.id, completion: x.completion })
      if (!x.completion && wasDone.get(x.id)) c.unchecked.push(x.id)
    }
  }
  return c
}
