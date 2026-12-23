import { CheckOff } from './CheckOff'
import { daysBetween, parseDate, shortDate, today } from './logic'
import type { Update } from './store'
import type { Trial } from './types'

function countdown(days: number) {
  if (days === 0) return 'Today'
  const n = Math.abs(days)
  return `${n} ${n === 1 ? 'day' : 'days'} ${days < 0 ? 'late' : 'left'}`
}

export function Deadlines({ trials, user, update, openTrial }: { trials: Trial[]; user: string; update: Update; openTrial: (id: string) => void }) {
  const rows = trials.flatMap((trial) => trial.deadlines.map((d) => ({ trial, d, date: parseDate(d.date) })))
    .sort((a, b) => Number(!!a.d.completion) - Number(!!b.d.completion) || (a.date ?? '9').localeCompare(b.date ?? '9'))
  const now = today()
  return (
    <>
      <h1>Deadlines</h1>
      <p className="muted">Reports and data the companies asked for, from approved trials.</p>
      {!rows.length && <p className="empty">No deadlines in the approved trials.</p>}
      {rows.length > 0 && (
        <ul className="trial-card deadlines">
          {rows.map(({ trial, d, date }) => {
            const days = date && !d.completion ? daysBetween(now, date) : null
            return (
              <li key={d.id} className={`row${d.completion ? ' finished' : ''}`}>
                <div className="date-block"><strong>{date ? shortDate(date) : 'No set date'}</strong>
                  {days !== null && <span className={`due${days < 0 ? ' late' : days <= 14 ? ' soon' : ''}`}>{countdown(days)}</span>}</div>
                <div className="row-body">
                  <div className="row-head"><button className="trial-id" onClick={() => openTrial(trial.id)} aria-label={`Open trial ${trial.code}`}>{trial.code}</button><strong>{trial.company}</strong></div>
                  <p>{d.what}{!date && ` (${d.date})`}</p>
                </div>
                <CheckOff value={d.completion} user={user} onChange={(c) => update((data) => {
                  const x = data.trials.find((t) => t.id === trial.id)?.deadlines.find((y) => y.id === d.id)
                  if (x) x.completion = c
                })} />
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
