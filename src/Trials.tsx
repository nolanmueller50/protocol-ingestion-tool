import { useState } from 'react'
import { Progress } from './Icon'
import { importTrials, newId, progress, trialKey, upcomingSeason } from './logic'
import type { Update } from './store'
import { CATEGORIES, type AppData, type Category, type Trial } from './types'

export function Trials({ data, trials, season, update, open }: { data: AppData; trials: Trial[]; season?: number; update: Update; open: (id: string) => void }) {
  const [importSeason, setImportSeason] = useState(upcomingSeason)
  const [message, setMessage] = useState<string[]>([])

  async function onFiles(input: HTMLInputElement) {
    const lines: string[] = []
    const known = data.trials.map(trialKey)
    for (const file of Array.from(input.files ?? [])) {
      const r = importTrials(await file.text(), known, importSeason)
      known.push(...r.added.map(trialKey))
      if (r.added.length) update((d) => { d.trials.push(...r.added) })
      if (r.added.length) {
        for (const s of new Set(r.added.map((t) => t.season))) lines.push(`Added to ${s}: ${r.added.filter((t) => t.season === s).map((t) => t.code).join(', ')}.`)
      }
      if (r.skipped.length) lines.push(`Already here, so left unchanged: ${r.skipped.join(', ')}.`)
      lines.push(...r.errors.map((e) => `Not added. ${file.name}: ${e}`))
    }
    input.value = ''
    setMessage(lines)
  }

  return (
    <>
      <div className="title-row">
        <h1>Trials {season && <span className="count">{season}</span>}</h1>
        <div className="actions">
          <label className="inline">Season <select value={importSeason} onChange={(e) => setImportSeason(Number(e.target.value))}>{[-1, 0, 1].map((n) => new Date().getFullYear() + n).map((y) => <option key={y}>{y}</option>)}</select></label>
          <label className="button primary">Import trials<input type="file" accept=".json,application/json" multiple onChange={(e) => onFiles(e.currentTarget)} /></label>
        </div>
      </div>
      {message.length > 0 && <div className="notice" role="status">{message.map((m) => <p key={m}>{m}</p>)}</div>}
      {!trials.length && <p className="empty">Import the file the AI made from your protocols to get started.</p>}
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
