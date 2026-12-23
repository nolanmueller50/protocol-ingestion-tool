import { CheckOff } from './CheckOff'
import { parseDate, shortDate, today } from './logic'
import type { Update } from './store'
import type { Trial } from './types'

export function Deadlines({ trials, user, update, openTrial }: { trials: Trial[]; user: string; update: Update; openTrial: (id: string) => void }) {
  const rows = trials.flatMap((trial) => trial.deadlines.map((d) => ({ trial, d, date: parseDate(d.date) })))
    .sort((a, b) => Number(!!a.d.completion) - Number(!!b.d.completion) || (a.date ?? '9').localeCompare(b.date ?? '9'))
  const now = today()
  return (
    <>
      <h1>Deadlines</h1>
      <p className="muted">Reports and data the companies asked for, from approved trials.</p>
      {!rows.length && <p className="empty">No deadlines in the approved trials.</p>}
      <ul className="cards">
        {rows.map(({ trial, d, date }) => (
          <li key={d.id} className="card">
            <div className="card-head">
              <button className="trial-id" onClick={() => openTrial(trial.id)} aria-label={`Open trial ${trial.code}`}>{trial.code}</button>
              <strong>{date ? shortDate(date) : d.date}</strong>
              {date && date < now && !d.completion && <span className="target late">Past due</span>}
              <span className="muted end">{trial.company}</span>
            </div>
            <p>{d.what}</p>
            <CheckOff value={d.completion} user={user} onChange={(c) => update((data) => {
              const x = data.trials.find((t) => t.id === trial.id)?.deadlines.find((y) => y.id === d.id)
              if (x) x.completion = c
            })} />
          </li>
        ))}
      </ul>
    </>
  )
}
