import { Progress } from './Icon'
import { newId, progress } from './logic'
import type { Update } from './store'
import { CATEGORIES, type AppData, type Category, type Trial } from './types'

export function Trials({ data, trials, season, update, open, add }: { add: () => void; data: AppData; trials: Trial[]; season?: number; update: Update; open: (id: string) => void }) {
  return (
    <>
      <div className="title-row">
        <h1>Trials {season && <span className="count">{season}</span>}</h1>
        <button className="primary" onClick={add}>Add a protocol</button>
      </div>
      {!trials.length && <p className="empty">No trials yet. Add your first protocol to get started.</p>}
      {([['review', 'Needs review'], ['live', 'Approved']] as const).map(([status, heading]) => {
        const group = trials.filter((t) => t.status === status)
        if (!group.length) return null
        return (
          <section key={status}>
            <h2>{heading} <span className="count">{group.length}</span></h2>
            <ul className="trial-list">
              {group.map((t) => {
                const must = t.questions.filter((q) => q.priority === 'must' && !q.answer.trim()).length
                return (
                  <li key={t.id}>
                    <button onClick={() => open(t.id)}>
                      <span className="trial-id">{t.code}</span>
                      <span className="grow"><strong>{t.company || 'No company'}</strong><span className="muted">{t.title}</span></span>
                      <span className="muted farm">{t.farm}</span>
                      {must > 0 && <span className="due soon">{must} to answer</span>}
                      {status === 'live' && <Progress {...progress(t)} />}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}

      <details className="panel">
        <summary>Standard tasks</summary>
        <p className="muted">Work your team always does, even when the protocol doesn’t ask for it. Add these from a trial’s review page.</p>
        {data.standards.map((s) => {
          const set = (key: 'crop' | 'what' | 'when', value: string) => update((d) => { const x = d.standards.find((y) => y.id === s.id); if (x) x[key] = value })
          return (
            <div className="edit-row" key={s.id}>
              <label>Crop <input value={s.crop} placeholder="Every crop" onChange={(e) => set('crop', e.target.value)} /></label>
              <label>Type <select value={s.category} onChange={(e) => update((d) => { const x = d.standards.find((y) => y.id === s.id); if (x) x.category = e.target.value as Category })}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className="grow">Task <input value={s.what} onChange={(e) => set('what', e.target.value)} /></label>
              <label>When (; between visits) <input value={s.when} onChange={(e) => set('when', e.target.value)} /></label>
              <button className="link danger" onClick={() => update((d) => { d.standards = d.standards.filter((y) => y.id !== s.id) })}>Remove</button>
            </div>
          )
        })}
        <button onClick={() => update((d) => { d.standards.push({ id: newId(), crop: '', category: 'other', what: '', when: '' }) })}>Add standard task</button>
      </details>
    </>
  )
}
