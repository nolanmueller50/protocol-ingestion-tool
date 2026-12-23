import { describe, expect, it } from 'vitest'
import { buildSheets } from './export'
import { buildPrompt } from './prompt'
import { CATEGORIES, METHODS } from './types'
import { DEFAULT_STANDARDS, groupOf, importTrials, missingStandards, parseDate, parseTrial, stageOf, targetDate, upcomingSeason } from './logic'

// Made-up trial. Real protocols must never be put in this repository.
const raw = () => ({
  trial_id: '9_1', title: 'Example study', company: 'Example Co', crop: 'Corn', farm: 'North',
  collect: [
    { category: 'disease', what: 'Rate leaves', when: ['14 DAA', '28 DAA'], quote: 'q' },
    { category: 'harvest', what: 'Yield', when: 'at harvest', quote: 'q' },
  ],
  spray: [
    { treatment: '2', product: 'Alpha', rate: '8 oz', method: 'foliar', stage: 'VT/R1', quote: 'q' },
    { treatment: '2', product: 'Sticker', rate: null, method: 'foliar', stage: 'VT/R1', quote: 'q' },
    { treatment: '3', product: 'Beta', rate: '4 oz', method: 'foliar', stage: 'VT/R1', quote: 'q' },
  ],
  due_dates: [{ what: 'Report', date: 'Nov-30-2026', quote: 'q' }],
  crop_destruct: 'no',
  questions: [{ text: 'Which leaf?', priority: 'must' }, 'Plain question'],
})
const done = (date: string) => ({ status: 'done' as const, by: 'A', date, note: '' })

describe('import', () => {
  it('gives each visit its own check-off and groups products by application', () => {
    const t = parseTrial(raw(), 2026)
    expect(t.tasks[0].visits.map((v) => v.when)).toEqual(['14 DAA', '28 DAA'])
    expect(t.applications).toHaveLength(1)
    expect(t.applications[0].products).toHaveLength(3)
    expect(t.questions.map((q) => q.priority)).toEqual(['must', 'minor'])
    expect(t.status).toBe('review')
  })
  it('keeps good trials, skips existing ones and reports bad ones', () => {
    const bad = { ...raw(), trial_id: '9_3', collect: [{ category: 'nope', what: 'x', when: [] }] }
    const r = importTrials(JSON.stringify([raw(), { ...raw(), trial_id: '9_2' }, bad]), ['2026/9_1', '2025/9_2'], 2026)
    expect(r.added.map((t) => t.code)).toEqual(['9_2'])
    expect(r.skipped).toEqual(['9_1'])
    expect(r.errors[0]).toContain('9_3')
    expect(importTrials('not json', [], 2026).errors).toHaveLength(1)
  })
})

it('puts winter imports in the coming season, unless the file names one', () => {
  expect(upcomingSeason(new Date(2026, 11, 23))).toBe(2027)
  expect(upcomingSeason(new Date(2027, 2, 1))).toBe(2027)
  expect(parseTrial({ ...raw(), planted: '2026-05-01' }, 2027).season).toBe(2027)
  expect(parseTrial({ ...raw(), season: 2026 }, 2027).season).toBe(2026)
})

it('reads an answer pasted from a chat, and the typed details win', () => {
  const reply = `Here is the trial:\n\`\`\`json\n${JSON.stringify(raw(), null, 2)}\n\`\`\`\nLet me know!`
  const [t] = importTrials(reply, [], 2027, { code: ' 4_9 ', farm: '' }).added
  expect([t.code, t.season, t.farm]).toEqual(['4_9', 2027, 'North'])
  expect(importTrials(reply, ['2027/4_9'], 2027, { code: '4_9', farm: '' }).skipped).toEqual(['4_9'])
  expect(importTrials(reply.slice(0, 200), [], 2027).errors[0]).toContain('incomplete')
  expect(importTrials('Sorry, I can’t open that.', [], 2027).errors[0]).toContain('no trial data')
})

it('puts the trial details and the reading rules in the AI instructions', () => {
  const prompt = buildPrompt({ code: '4_9', farm: 'North "40"', season: 2027 })
  expect(prompt).toContain('{"trial_id":"4_9","season":2027,"farm":"North \\"40\\""}')
  for (const word of [...Object.keys(CATEGORIES), ...Object.keys(METHODS)]) expect(prompt).toContain(`\`${word}\``)
})

describe('stages', () => {
  it.each([
    ['V2', 'V2'], ['VT/R1', 'R1 (VT)'], ['R4-R6', 'R4'], ['late R5', 'R5'], ['weekly, R1-R6', 'R1 (VT)'],
    ['14 DAA', 'Days after spray'], ['5 days after R3 application', 'Days after spray'], ['21 DAP', 'Days after planting'],
    ['V12 or late vegetative', 'V12'], ['at planting', 'Planting'], ['prior to planting', 'Planting'],
    ['at harvest', 'Harvest'], ['Emergence', 'VE'], ['not specified', 'No timing given'], ['~6/10', 'Other timing'],
  ])('%s is listed under %s', (when, stage) => expect(stageOf(when)).toBe(stage))
})

describe('dates', () => {
  it.each([
    ['10/1/26', '2026-10-01'], ['02/01/2027', '2027-02-01'], ['Nov-30-2026', '2026-11-30'],
    ['November 30, 2026', '2026-11-30'], ['2026-11-30', '2026-11-30'], ['13/45/2026', null], ['Within two weeks of harvest', null],
  ])('%s reads as %s', (text, iso) => expect(parseDate(text)).toBe(iso))

  it('counts from the spray only once it is done, and only if there is one spray', () => {
    const t = parseTrial(raw(), 2026)
    expect(targetDate(t, '14 DAA')).toBeNull()
    t.applications[0].completion = done('2026-07-20')
    expect(targetDate(t, '14 DAA')).toBe('2026-08-03')
    t.applications[0].completion.status = 'skipped'
    expect(targetDate(t, '14 DAA')).toBeNull()
    t.applications[0].completion.status = 'done'
    t.applications.push({ ...t.applications[0], id: 'b', stage: 'R3' })
    expect(targetDate(t, '14 DAA')).toBeNull()
    expect(targetDate(t, '30 DAP')).toBeNull()
    t.planting.completion = done('2026-05-20')
    expect(targetDate(t, '30 DAP')).toBe('2026-06-19')
  })
})

it('groups day counts under growth stages', () => {
  const t = parseTrial(raw(), 2026)
  expect(['7 DAP', '21 DAP', '42 DAP', '14-28 DAE', '14 DAA', '5 days after R3 application', 'V3'].map((w) => groupOf(t, w)))
    .toEqual(['VE', 'V1', 'V4', 'V1', 'R1 (VT)', 'R3', 'V3'])
  expect(groupOf(t, '90 DAP')).toBe('Days after planting')
  t.applications.push({ ...t.applications[0], id: 'b', stage: 'R3' })
  expect(groupOf(t, '14 DAA')).toBe('Days after spray')
  expect(targetDate(t, '~6/10')).toBe('2026-06-10')
})

it('adds the standard tasks for the crop once', () => {
  const t = parseTrial(raw(), 2026)
  const added = missingStandards(t, DEFAULT_STANDARDS)
  expect(added.map((x) => x.visits.map((v) => v.when))).toEqual([['~6/10', '~7/20']])
  t.tasks.push(...added)
  expect(missingStandards(t, DEFAULT_STANDARDS)).toEqual([])
})

it('exports both tabs, with dates and bold for finished work', () => {
  const t = parseTrial(raw(), 2026)
  t.tasks[0].visits[0].completion = done('2026-08-03')
  t.applications[0].completion = done('2026-07-20')
  const [collect, spray] = buildSheets([t])
  const at = (s: typeof collect, col: string) => s.rows[0][s.header.indexOf(col)]
  expect(collect.header).toHaveLength(20)
  expect(spray.header).toHaveLength(25)
  expect(at(collect, 'Disease notes timing and date')).toEqual({ value: '14 DAA (8/3/26); 28 DAA: Rate leaves', bold: false })
  expect(at(collect, 'Data requested by (date)').value).toBe('11/30/26: Report')
  expect(at(spray, 'R1 (VT)')).toEqual({ value: 'VT/R1 (7/20/26)\nTrt 2: Alpha 8 oz + Sticker\nTrt 3: Beta 4 oz', bold: true })
  t.applications[0].completion = { ...done('2026-07-20'), status: 'skipped', note: 'flooded' }
  expect(at(buildSheets([t])[1], 'R1 (VT)').value).toContain('NOT DONE 7/20/26, flooded')
})
