import { useState } from 'react'
import { treatmentLabel, treatments } from './export'
import { missingStandards, newId, toVisits } from './logic'
import type { Update } from './store'
import { CATEGORIES, METHODS, type Category, type Method, type StandardTask, type Trial } from './types'

const Quote = ({ text }: { text: string }) => text ? <blockquote>{text}</blockquote> : <p className="muted small">Added by your team</p>

export function TrialEditor({ trial, standards, update, back }: { trial: Trial; standards: StandardTask[]; update: Update; back: () => void }) {
  const [editing, setEditing] = useState<string[]>([])
  const startEdit = (id: string) => setEditing((x) => [...x, id])
  const stopEdit = (id: string) => setEditing((x) => x.filter((y) => y !== id))
  const [confirming, setConfirming] = useState(false)
  const edit = (change: (t: Trial) => void) => update((d) => { const t = d.trials.find((x) => x.id === trial.id); if (t) change(t) })
  const field = (key: 'title' | 'company' | 'crop' | 'farm' | 'topic' | 'cropDestruct', label: string) => (
    <label key={key}>{label} <input value={trial[key]} onChange={(e) => edit((t) => { t[key] = e.target.value })} /></label>
  )
  const standardTasks = missingStandards(trial, standards)
  const openMust = trial.questions.filter((q) => q.priority === 'must' && !q.answer.trim()).length
  const questions = [...trial.questions].sort((a, b) => Number(b.priority === 'must') - Number(a.priority === 'must'))
  const minor = questions.filter((q) => q.priority === 'minor')
  const started = [trial.planting, ...trial.applications, ...trial.deadlines, ...trial.tasks.flatMap((t) => t.visits)].some((x) => x.completion)

  const question = (q: Trial['questions'][number]) => (
    <label key={q.id} className="question">{q.text}
      <input value={q.answer} placeholder="Answer or decision" onChange={(e) => edit((t) => { const x = t.questions.find((y) => y.id === q.id); if (x) x.answer = e.target.value })} />
    </label>
  )

  return (
    <>
      <button className="link" onClick={back}>← All trials</button>
      <div className="title-row">
        <div><h1><span className="trial-id">{trial.code}</span> {trial.company}</h1><p className="muted">{trial.title}</p></div>
        {trial.status === 'review'
          ? <button key="approve" className="primary" onClick={() => edit((t) => { t.status = 'live' })}>{openMust ? `Approve with ${openMust} unanswered` : 'Approve trial'}</button>
          : <button key="remove" onClick={() => edit((t) => { t.status = 'review' })}>Take off to-do list</button>}
      </div>
      <p className={`notice ${trial.status}`}>{trial.status === 'review'
        ? 'Check each item against the protocol wording below it. The crew sees nothing from this trial until you approve it.'
        : 'Approved. This trial is on the to-do list, and changes here show up there right away.'}</p>

      <section className="panel">
        <h2>Trial details</h2>
        <div className="fields">
          {field('title', 'Study')}{field('company', 'Company')}{field('topic', 'Topic')}{field('crop', 'Crop')}{field('farm', 'Farm')}
          {field('cropDestruct', 'Crop destruct')}
        </div>
      </section>

      {questions.length > 0 && (
        <section className="panel">
          <h2>Questions to settle</h2>
          {questions.filter((q) => q.priority === 'must').map(question)}
          {minor.length > 0 && <details><summary>{minor.length} minor</summary>{minor.map(question)}</details>}
        </section>
      )}

      <section className="panel">
        <h2>Collect</h2>
        {trial.tasks.map((task) => {
          const editTask = (change: (x: Trial['tasks'][number]) => void) => edit((t) => { const x = t.tasks.find((y) => y.id === task.id); if (x) change(x) })
          if (!editing.includes(task.id)) {
            return (
              <div className="read-item" key={task.id}>
                <div className="row-body">
                  <div className="row-head"><strong>{CATEGORIES[task.category]}</strong>{task.visits.map((v) => <span key={v.id} className="when">{v.when || 'not specified'}{v.completion && (v.completion.status === 'done' ? ' ✓' : ' ✕')}</span>)}</div>
                  <p>{task.what || 'No description yet'}</p>
                  <Quote text={task.quote} />
                </div>
                <button aria-label={`Edit ${CATEGORIES[task.category]}`} onClick={() => startEdit(task.id)}>Edit</button>
              </div>
            )
          }
          return (
            <div className="edit-item" key={task.id}>
              <div className="edit-row">
                <label>Type <select value={task.category} onChange={(e) => editTask((x) => { x.category = e.target.value as Category })}>{Object.entries(CATEGORIES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="grow">What <textarea rows={2} value={task.what} onChange={(e) => editTask((x) => { x.what = e.target.value })} /></label>
                <div className="visits"><span className="label">When (one per visit)</span>
                  {task.visits.map((v) => (
                    <div key={v.id} className="visit">
                      <input aria-label="When" value={v.when} onChange={(e) => editTask((x) => { const y = x.visits.find((z) => z.id === v.id); if (y) y.when = e.target.value })} />
                      {task.visits.length > 1 && !v.completion && <button className="link" aria-label={`Remove visit ${v.when}`} onClick={() => editTask((x) => { x.visits = x.visits.filter((z) => z.id !== v.id) })}>×</button>}
                      {v.completion && <span title="Checked off">{v.completion.status === 'done' ? '✓' : '✕'}</span>}
                    </div>
                  ))}
                  <button className="link" onClick={() => editTask((x) => { x.visits.push({ id: newId(), when: '' }) })}>+ Visit</button>
                </div>
              </div>
              <div className="edit-foot"><Quote text={task.quote} />
                <button onClick={() => stopEdit(task.id)}>Close</button>
                <button className="link danger" disabled={task.visits.some((v) => v.completion)} title={task.visits.some((v) => v.completion) ? 'Undo the check-offs first' : ''} onClick={() => edit((t) => { t.tasks = t.tasks.filter((y) => y.id !== task.id) })}>Remove</button>
              </div>
            </div>
          )
        })}
        <div className="actions">
          <button onClick={() => { const id = newId(); startEdit(id); edit((t) => { t.tasks.push({ id, category: 'other', what: '', quote: '', source: 'team', visits: toVisits([]) }) }) }}>Add task</button>
          {standardTasks.length > 0 && <button onClick={() => edit((t) => { t.tasks.push(...missingStandards(t, standards)) })}>Add {standardTasks.length} standard {standardTasks.length === 1 ? 'task' : 'tasks'}</button>}
        </div>
      </section>

      <section className="panel">
        <h2>Spray and apply</h2>
        {trial.applications.map((a) => {
          const editApp = (change: (x: Trial['applications'][number]) => void) => edit((t) => { const x = t.applications.find((y) => y.id === a.id); if (x) change(x) })
          if (!editing.includes(a.id)) {
            return (
              <div className="read-item" key={a.id}>
                <div className="row-body">
                  <div className="row-head"><strong>{METHODS[a.method]}</strong><span className="when spray-when">{a.stage || 'not specified'}{a.completion && (a.completion.status === 'done' ? ' ✓' : ' ✕')}</span></div>
                  <table className="mixes"><tbody>{treatments(a).map((m) => <tr key={m.treatment}><th scope="row">{treatmentLabel(m.treatment)}</th><td>{m.mix}</td></tr>)}</tbody></table>
                  <details><summary>Protocol wording</summary>{[...new Set(a.products.map((p) => p.quote))].map((q) => <Quote key={q} text={q} />)}</details>
                </div>
                <button aria-label={`Edit ${METHODS[a.method]} ${a.stage}`} onClick={() => startEdit(a.id)}>Edit</button>
              </div>
            )
          }
          return (
            <div className="edit-item" key={a.id}>
              <div className="edit-row">
                <label>Method <select value={a.method} onChange={(e) => editApp((x) => { x.method = e.target.value as Method })}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
                <label className="grow">Stage <input value={a.stage} onChange={(e) => editApp((x) => { x.stage = e.target.value })} /></label>
                <button className="link danger" disabled={!!a.completion} title={a.completion ? 'Undo the check-off first' : ''} onClick={() => edit((t) => { t.applications = t.applications.filter((y) => y.id !== a.id) })}>Remove</button>
              </div>
              <div className="table-scroll"><table className="products">
                <thead><tr><th>Treatment</th><th>Product</th><th>Rate</th><th>Protocol wording</th><th /></tr></thead>
                <tbody>{a.products.map((p, i) => {
                  const cell = (key: 'treatment' | 'product' | 'rate') => <td><input aria-label={key} value={p[key]} onChange={(e) => editApp((x) => { x.products[i][key] = e.target.value })} /></td>
                  return <tr key={i}>{cell('treatment')}{cell('product')}{cell('rate')}<td className="small muted">{p.quote || 'Added by your team'}</td><td><button className="link" aria-label={`Remove ${p.product}`} onClick={() => editApp((x) => { x.products.splice(i, 1) })}>×</button></td></tr>
                })}</tbody>
              </table></div>
              <button className="link" onClick={() => editApp((x) => { x.products.push({ treatment: '', product: '', rate: '', quote: '' }) })}>+ Product</button>
              <button onClick={() => stopEdit(a.id)}>Close</button>
            </div>
          )
        })}
        <button onClick={() => { const id = newId(); startEdit(id); edit((t) => { t.applications.push({ id, method: 'foliar', stage: '', products: [{ treatment: '', product: '', rate: '', quote: '' }] }) }) }}>Add application</button>
      </section>

      <section className="panel">
        <h2>Deadlines</h2>
        {trial.deadlines.map((d) => (
          <div className="edit-item" key={d.id}>
            <div className="edit-row">
              <label className="grow">What <input value={d.what} onChange={(e) => edit((t) => { const x = t.deadlines.find((y) => y.id === d.id); if (x) x.what = e.target.value })} /></label>
              <label>Date <input value={d.date} placeholder="11/30/2026" onChange={(e) => edit((t) => { const x = t.deadlines.find((y) => y.id === d.id); if (x) x.date = e.target.value })} /></label>
              <button className="link danger" disabled={!!d.completion} onClick={() => edit((t) => { t.deadlines = t.deadlines.filter((y) => y.id !== d.id) })}>Remove</button>
            </div>
            <Quote text={d.quote} />
          </div>
        ))}
        <button onClick={() => edit((t) => { t.deadlines.push({ id: newId(), what: '', date: '', quote: '' }) })}>Add deadline</button>
      </section>

      <section className="panel">
        {confirming
          ? <div className="actions"><span>Delete trial {trial.code}{started ? ' and its check-offs' : ''}? This can’t be undone.</span>
              <button className="danger-button" onClick={() => { back(); update((d) => { d.trials = d.trials.filter((t) => t.id !== trial.id) }) }}>Delete trial</button>
              <button onClick={() => setConfirming(false)}>Keep it</button></div>
          : <button className="link danger" onClick={() => setConfirming(true)}>Delete this trial</button>}
      </section>
    </>
  )
}
