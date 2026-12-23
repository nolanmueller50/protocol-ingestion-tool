import { useState } from 'react'
import { importTrials, newId, trialKey } from './logic'
import type { Update } from './store'
import { CATEGORIES, type AppData, type Category, type Trial } from './types'

export function Trials({ data, trials, season, update, open }: { data: AppData; trials: Trial[]; season?: number; update: Update; open: (id: string) => void }) {
  const [message, setMessage] = useState<string[]>([])

  async function onFiles(input: HTMLInputElement) {
    const lines: string[] = []
    const known = data.trials.map(trialKey)
    for (const file of Array.from(input.files ?? [])) {
      const r = importTrials(await file.text(), known)
      known.push(...r.added.map(trialKey))
      if (r.added.length) update((d) => { d.trials.push(...r.added) })
      if (r.added.length) lines.push(`Added ${r.added.map((t) => t.code).join(', ')}.`)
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
        <label className="button primary">Import trials<input type="file" accept=".json,application/json" multiple onChange={(e) => onFiles(e.currentTarget)} /></label>
      </div>
      {message.length > 0 && <div className="notice" role="status">{message.map((m) => <p key={m}>{m}</p>)}</div>}
      {!trials.length && <p className="empty">Import the file the AI made from your protocols to get started.</p>}
      <ul className="trial-list">
        {trials.map((t) => {
          const must = t.questions.filter((q) => q.priority === 'must' && !q.answer.trim()).length
          return (
            <li key={t.id}>
              <button onClick={() => open(t.id)}>
                <span className="trial-id">{t.code}</span>
                <span className="grow"><strong>{t.company || 'No company'}</strong><span className="muted">{t.title}</span></span>
                {must > 0 && <span className="target late">{must} to answer</span>}
                <span className={`status ${t.status}`}>{t.status === 'live' ? 'Approved' : 'Needs review'}</span>
              </button>
            </li>
          )
        })}
      </ul>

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
