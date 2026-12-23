import {
  CATEGORIES, METHODS,
  type AppData, type Application, type Category, type Method, type StandardTask, type Task, type Trial, type Visit,
} from './types'

export const newId = () => crypto.randomUUID()

// ---------- Import ----------

type Raw = Record<string, unknown>
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const list = (o: Raw, key: string): unknown[] => {
  if (o[key] == null) return []
  if (!Array.isArray(o[key])) throw new Error(`"${key}" should be a list`)
  return o[key]
}
const objects = (o: Raw, key: string) =>
  list(o, key).map((v, i) => {
    if (!isObj(v)) throw new Error(`"${key}" item ${i + 1} is not in the expected form`)
    return v
  })

export const toVisits = (timings: string[]): Visit[] => {
  const clean = timings.map((t) => t.trim()).filter(Boolean)
  return (clean.length ? clean : ['not specified']).map((when) => ({ id: newId(), when }))
}

export function parseTrial(raw: unknown, season: number): Trial {
  if (!isObj(raw)) throw new Error('not a trial')
  const code = str(raw.trial_id)
  if (!code) throw new Error('"trial_id" is missing')

  const tasks: Task[] = objects(raw, 'collect').map((c) => {
    const category = str(c.category)
    if (!(category in CATEGORIES)) throw new Error(`unknown category "${category}"`)
    if (!str(c.what)) throw new Error('a collection item has no description')
    return {
      id: newId(),
      category: category as Category,
      what: str(c.what),
      quote: str(c.quote),
      source: 'protocol',
      visits: toVisits(Array.isArray(c.when) ? c.when.map(str) : str(c.when).split(';')),
    }
  })

  const applications: Application[] = []
  for (const s of objects(raw, 'spray')) {
    const method = str(s.method)
    if (!(method in METHODS)) throw new Error(`unknown application method "${method}"`)
    if (!str(s.product)) throw new Error('an application has no product')
    const stage = str(s.stage) || 'not specified'
    let app = applications.find((a) => a.method === method && a.stage === stage)
    if (!app) applications.push((app = { id: newId(), method: method as Method, stage, products: [] }))
    app.products.push({ treatment: str(s.treatment), product: str(s.product), rate: str(s.rate), quote: str(s.quote) })
  }

  const id = newId()
  return {
    id,
    season: Number(str(raw.season)) || season,
    code,
    title: str(raw.title),
    topic: str(raw.topic),
    company: str(raw.company),
    crop: str(raw.crop),
    farm: str(raw.farm),
    planting: { id },
    status: 'review',
    cropDestruct: str(raw.crop_destruct) || 'not stated',
    tasks,
    applications,
    deadlines: objects(raw, 'due_dates').map((d) => ({ id: newId(), what: str(d.what), date: str(d.date), quote: str(d.quote) })),
    questions: list(raw, 'questions').map((q) => ({
      id: newId(),
      text: isObj(q) ? str(q.text) : str(q),
      priority: isObj(q) && q.priority === 'must' ? ('must' as const) : ('minor' as const),
      answer: '',
    })),
  }
}

export interface ImportResult { added: Trial[]; skipped: string[]; errors: string[] }

export const trialKey = (t: { season: number; code: string }) => `${t.season}/${t.code}`

/** Protocols arrive over the winter, so from September on the next season is the likely one. */
export const upcomingSeason = (d = new Date()) => d.getFullYear() + (d.getMonth() >= 8 ? 1 : 0)

/** Accepts one trial or a list of trials. Trials already in the app are never overwritten. */
export function importTrials(json: string, existing: string[], season: number): ImportResult {
  const result: ImportResult = { added: [], skipped: [], errors: [] }
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { ...result, errors: ['This is not a valid JSON file.'] }
  }
  const seen = new Set(existing)
  for (const [i, raw] of (Array.isArray(data) ? data : [data]).entries()) {
    const label = (isObj(raw) && str(raw.trial_id)) || `Item ${i + 1}`
    try {
      const trial = parseTrial(raw, season)
      if (seen.has(trialKey(trial))) result.skipped.push(trial.code)
      else {
        seen.add(trialKey(trial))
        result.added.push(trial)
      }
    } catch (e) {
      result.errors.push(`${label}: ${(e as Error).message}`)
    }
  }
  return result
}

// ---------- Stages and dates ----------

const VEG = ['VE', 'VC', ...Array.from({ length: 20 }, (_, i) => `V${i + 1}`)]
export const STAGES = [
  'Planting', 'Days after planting', ...VEG, 'R1 (VT)', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8',
  'Days after spray', 'Harvest', 'Other timing', 'No timing given',
]

/** The heading a timing is listed under. A range such as R4-R6 is listed where it starts. */
export function stageOf(when: string): string {
  if (!when.trim() || /^not (specified|stated)/i.test(when.trim())) return 'No timing given'
  if (/\b(DAA|DAT|WAA)\b|days? after (the )?(\w+ )?(application|spray|treatment)/i.test(when)) return 'Days after spray'
  if (/\b(DAP|DAE)\b|days? after (planting|emergence)/i.test(when)) return 'Days after planting'
  const m = when.match(/\b(V[ECT]|V\d{1,2}|R[1-8])(?!\d)/i)
  if (m) {
    const s = m[1].toUpperCase()
    const stage = s === 'VT' || s === 'R1' ? 'R1 (VT)' : s
    return STAGES.includes(stage) ? stage : 'Other timing'
  }
  if (/harvest|maturity/i.test(when)) return 'Harvest'
  if (/plant(ing)?\b|seed treat/i.test(when)) return 'Planting'
  if (/^(at )?emergence/i.test(when)) return 'VE'
  return 'Other timing'
}

const pad = (n: number) => String(n).padStart(2, '0')
export const today = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Works out a calendar date for "30 DAP" from the day planting was checked off and "14 DAA" from the spray date.
 * With more than one spray it is unclear which one a DAA counts from, so no date is given.
 */
export function targetDate(trial: Trial, when: string): string | null {
  const m = when.trim().match(/^(\d{1,3})\s*(DAP|DAA|DAT)\b/i)
  if (!m) return null
  if (m[2].toUpperCase() === 'DAP') {
    const planting = trial.planting.completion
    return planting?.status === 'done' ? addDays(planting.date, Number(m[1])) : null
  }
  const sprays = trial.applications.filter((a) => a.method === 'foliar' || a.method === 'not_stated')
  if (sprays.length !== 1 || sprays[0].completion?.status !== 'done') return null
  return addDays(sprays[0].completion.date, Number(m[1]))
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

/** Reads the date styles used in protocols. Returns null for wording such as "two weeks after harvest". */
export function parseDate(text: string): string | null {
  const t = text.trim()
  let y = 0, mo = 0, d = 0
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/)
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]]
  else if ((m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})$/))) [mo, d, y] = [+m[1], +m[2], +m[3]]
  else if ((m = t.match(/^([a-z]{3})[a-z]*\.?[-\s]+(\d{1,2})(?:st|nd|rd|th)?,?[-\s]+(\d{4})$/i)))
    [mo, d, y] = [MONTHS.indexOf(m[1].toLowerCase()) + 1, +m[2], +m[3]]
  else return null
  if (y < 100) y += 2000
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCMonth() === mo - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null
}

export const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${m}/${d}/${y % 100}`
}

export const byCode = (a: { code: string }, b: { code: string }) => a.code.localeCompare(b.code, undefined, { numeric: true })

// ---------- Standard tasks ----------

export const DEFAULT_STANDARDS: StandardTask[] = [
  { id: 'corn-quality', crop: 'corn', category: 'plot_quality', what: 'Plot quality rating (1-3)', when: '~6/10; ~7/20' },
  { id: 'soy-quality', crop: 'soybean', category: 'plot_quality', what: 'Plot quality rating (1-3)', when: '~6/15; ~8/1' },
]

/** The team's own tasks that fit this trial's crop and are not on it yet. */
export function missingStandards(trial: Trial, standards: StandardTask[]): Task[] {
  return standards
    .filter((s) => s.what.trim() && (!s.crop || trial.crop.toLowerCase().includes(s.crop.trim().toLowerCase())))
    .filter((s) => !trial.tasks.some((t) => t.source === 'team' && t.category === s.category && t.what === s.what))
    .map((s) => ({ id: newId(), category: s.category, what: s.what, quote: '', source: 'team', visits: toVisits(s.when.split(';')) }))
}

export const emptyData = (): AppData => ({ trials: [], standards: DEFAULT_STANDARDS })
