import { parseDate, shortDate, stageOf } from './logic'
import { METHODS, type Application, type Category, type Completion, type Trial } from './types'

export interface Cell { value: string; bold: boolean }

// Same columns, in the same order, as the team's Trial Summary workbook.
const COLLECT_COLUMNS: [string, Category | null][] = [
  ['Trial #', null], ['Topic', null], ['Company', null], ['Study', null], ['Farm(s)', null],
  ['Soil sample timing & date taken', 'soil_sample'],
  ['Stand count timing & date(s)', 'stand_count'],
  ['Phytotoxicity timing & date', 'phytotoxicity'],
  ['Vigor timing & date', 'vigor'],
  ['UAV flights timing & date(s)', 'uav'],
  ['Canopeo or NDVI timing & date(s)', 'canopeo_ndvi'],
  ['Plot quality rating dates (1-3)', 'plot_quality'],
  ['Root sampling timing and date', 'root_sampling'],
  ['Disease notes timing and date', 'disease'],
  ['Late season ratings', 'late_season'],
  ['Harvest protocol', 'harvest'],
  ['Harvest date', null],
  ['Harvest subsamples', 'harvest_subsample'],
  ['Comments', 'other'],
  ['Data requested by (date)', null],
]
const SPRAY_COLUMNS = [
  'Trial', 'Topic', 'Company', 'Study', 'In-furrow', 'At planting', 'VE (7 DAP)', 'VC (14 DAP)', 'V1 (21 DAP)',
  'V2 (28 DAP)', 'V3', 'V4', 'V5', 'V6', 'V8', 'V10-14', 'R1 (VT)', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'Comments',
]

const plain = (value: string): Cell => ({ value, bold: false })

function mark(c?: Completion) {
  if (!c) return ''
  const note = c.note ? `, ${c.note}` : ''
  return c.status === 'done' ? ` (${shortDate(c.date)}${note})` : ` (NOT DONE ${shortDate(c.date)}${note})`
}

function collectRow(t: Trial): Cell[] {
  return COLLECT_COLUMNS.map(([name, category]) => {
    if (category) {
      const tasks = t.tasks.filter((x) => x.category === category)
      const lines = tasks.map((x) => `${x.visits.map((v) => v.when + mark(v.completion)).join('; ')}: ${x.what}`)
      return {
        value: (lines.length > 1 ? lines.map((l) => `• ${l}`) : lines).join('\n') || '-',
        bold: tasks.length > 0 && tasks.every((x) => x.visits.every((v) => v.completion?.status === 'done')),
      }
    }
    switch (name) {
      case 'Trial #': return plain(t.code)
      case 'Topic': return plain(t.topic)
      case 'Company': return plain(t.company)
      case 'Study': return plain(t.title)
      case 'Farm(s)': return plain(t.farm)
      case 'Harvest date': {
        const dates = t.tasks.filter((x) => x.category === 'harvest')
          .flatMap((x) => x.visits.flatMap((v) => (v.completion?.status === 'done' ? [v.completion.date] : [])))
        return plain([...new Set(dates)].sort().map(shortDate).join(', '))
      }
      default: return {
        value: t.deadlines.map((d) => {
          const date = parseDate(d.date)
          return `${date ? shortDate(date) : d.date}: ${d.what}${mark(d.completion)}`
        }).join('\n'),
        bold: t.deadlines.length > 0 && t.deadlines.every((d) => d.completion?.status === 'done'),
      }
    }
  })
}

function sprayColumn(a: Application): string {
  if (a.method === 'in_furrow') return 'In-furrow'
  if (a.method === 'seed_treatment') return 'At planting'
  const stage = stageOf(a.stage)
  if (stage === 'Planting') return 'At planting'
  if (/^V1[0-4]$/.test(stage)) return 'V10-14'
  return SPRAY_COLUMNS.find((c) => c === stage || c.startsWith(`${stage} (`)) ?? 'Comments'
}

export const treatmentLabel = (treatment: string) => (/^\d/.test(treatment) ? `Trt ${treatment}` : treatment || 'Treatment not given')

export function treatments(a: Application): { treatment: string; mix: string }[] {
  const groups = new Map<string, string[]>()
  for (const p of a.products) groups.set(p.treatment, [...(groups.get(p.treatment) ?? []), `${p.product} ${p.rate}`.trim()])
  return [...groups].map(([treatment, mix]) => ({ treatment, mix: mix.join(' + ') }))
}

function sprayRow(t: Trial): Cell[] {
  return SPRAY_COLUMNS.map((name) => {
    const fixed: Record<string, string> = { Trial: t.code, Topic: t.topic, Company: t.company, Study: t.title }
    if (name in fixed) return plain(fixed[name])
    const apps = t.applications.filter((a) => sprayColumn(a) === name)
    return {
      value: apps.map((a) => {
        const head = `${name === 'Comments' ? `${METHODS[a.method]}, ` : ''}${a.stage}${mark(a.completion)}`
        return [head, ...treatments(a).map((x) => `${treatmentLabel(x.treatment)}: ${x.mix}`)].join('\n')
      }).join('\n\n'),
      bold: apps.length > 0 && apps.every((a) => a.completion?.status === 'done'),
    }
  })
}

export function buildSheets(trials: Trial[]) {
  return [
    { sheet: 'Data collection', header: COLLECT_COLUMNS.map(([n]) => n), rows: trials.map(collectRow) },
    { sheet: 'Fungicide application', header: SPRAY_COLUMNS, rows: trials.map(sprayRow) },
  ]
}

const MAX_CELL = 32767 // Excel's limit

export async function downloadWorkbook(trials: Trial[], filename: string) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  await writeExcelFile(
    buildSheets(trials).map(({ sheet, header, rows }) => ({
      sheet,
      stickyRowsCount: 1,
      stickyColumnsCount: 1,
      columns: header.map((_, i) => ({ width: i === 0 ? 9 : 28 })),
      data: [
        header.map((value) => ({ value, type: String, fontWeight: 'bold' as const, wrap: true })),
        ...rows.map((r) => r.map((c) => c.value
          ? { value: c.value.slice(0, MAX_CELL), type: String, wrap: true, alignVertical: 'top' as const, ...(c.bold ? { fontWeight: 'bold' as const } : {}) }
          : null)),
      ],
    })),
  ).toFile(filename)
}
