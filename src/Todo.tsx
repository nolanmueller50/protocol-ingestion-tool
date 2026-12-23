import { useState } from 'react'
import { CheckOff } from './CheckOff'
import { treatmentLabel, treatments } from './export'
import { byCode, shortDate, STAGES, stageOf, targetDate, today } from './logic'
import type { Update } from './store'
import { CATEGORIES, METHODS, type Completion, type Trial } from './types'

interface Item {
  id: string
  trial: Trial
  kind: 'plant' | 'spray' | 'collect'
  label: string
  when: string
  stage: string
  target: string | null
  text: string
  mixes: { treatment: string; mix: string }[]
  quotes: string[]
  completion?: Completion
  save: (c?: Completion) => void
}

function itemsFor(trial: Trial, update: Update): Item[] {
  const inTrial = (change: (t: Trial) => void) => update((d) => {
    const t = d.trials.find((x) => x.id === trial.id)
    if (t) change(t)
  })
  return [
    {
      id: trial.id, trial, kind: 'plant', label: 'Plant trial', when: 'at planting', stage: 'Planting', target: null,
      text: '', mixes: [], quotes: [], completion: trial.planting.completion,
      save: (c) => inTrial((t) => { t.planting.completion = c }),
    },
    ...trial.applications.map((a): Item => ({
      id: a.id, trial, kind: 'spray', label: METHODS[a.method], when: a.stage, stage: stageOf(a.stage), target: null,
      text: '', mixes: treatments(a), quotes: [...new Set(a.products.map((p) => p.quote).filter(Boolean))], completion: a.completion,
      save: (c) => inTrial((t) => { const x = t.applications.find((y) => y.id === a.id); if (x) x.completion = c }),
    })),
    ...trial.tasks.flatMap((task) => task.visits.map((v): Item => ({
      id: v.id, trial, kind: 'collect', label: CATEGORIES[task.category], when: v.when, stage: stageOf(v.when), target: targetDate(trial, v.when),
      text: task.what, mixes: [], quotes: task.quote ? [task.quote] : [], completion: v.completion,
      save: (c) => inTrial((t) => { const x = t.tasks.flatMap((y) => y.visits).find((y) => y.id === v.id); if (x) x.completion = c }),
    }))),
  ]
}

const options = (values: string[]) => [...new Set(values.filter(Boolean))]

export function Todo({ trials, user, update, openTrial, waiting, goTrials }: {
  trials: Trial[]; user: string; update: Update; openTrial: (id: string) => void; waiting: number; goTrials: () => void
}) {
  const [trialId, setTrialId] = useState('')
  const [farm, setFarm] = useState('')
  const [stage, setStage] = useState('')
  const [kind, setKind] = useState('')
  const [showDone, setShowDone] = useState(false)

  if (!trials.length) {
    return (
      <section className="empty">
        <h1>Nothing to do yet</h1>
        <p>{waiting ? `${waiting} ${waiting === 1 ? 'trial is' : 'trials are'} waiting for review. Work shows up here once a trial is approved.` : 'Import trials, then approve them to see the work here.'}</p>
        <button className="primary" onClick={goTrials}>Go to trials</button>
      </section>
    )
  }

  const matching = trials.flatMap((t) => itemsFor(t, update)).filter((i) =>
    (!trialId || i.trial.id === trialId) && (!farm || i.trial.farm === farm) && (!stage || i.stage === stage) && (!kind || i.kind === kind))
  const left = matching.filter((i) => !i.completion).length
  const shown = matching.filter((i) => showDone || !i.completion)
  const stagesInUse = options(trials.flatMap((t) => itemsFor(t, update)).map((i) => i.stage)).sort((a, b) => STAGES.indexOf(a) - STAGES.indexOf(b))
  const now = today()

  return (
    <>
      <div className="title-row">
        <h1>To do</h1>
        <span className="muted">{left} left, {matching.length - left} finished</span>
      </div>
      <div className="filters">
        <label>Trial <select value={trialId} onChange={(e) => setTrialId(e.target.value)}><option value="">All</option>{trials.map((t) => <option key={t.id} value={t.id}>{t.code} {t.company}</option>)}</select></label>
        <label>Farm <select value={farm} onChange={(e) => setFarm(e.target.value)}><option value="">All</option>{options(trials.map((t) => t.farm)).sort().map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Stage <select value={stage} onChange={(e) => setStage(e.target.value)}><option value="">All</option>{stagesInUse.map((s) => <option key={s}>{s}</option>)}</select></label>
        <label>Work <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All</option><option value="plant">Plant</option><option value="collect">Collect</option><option value="spray">Spray and apply</option></select></label>
        <label className="inline"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show finished</label>
      </div>
      {!shown.length && <p className="empty">{matching.length ? 'Everything here is finished.' : 'Nothing matches these filters.'}</p>}
      {stagesInUse.map((s) => {
        const group = shown.filter((i) => i.stage === s).sort((a, b) =>
          (a.target ?? '9').localeCompare(b.target ?? '9') || byCode(a.trial, b.trial))
        if (!group.length) return null
        return (
          <section key={s}>
            <h2>{s} <span className="count">{group.length}</span></h2>
            <ul className="cards">
              {group.map((i) => (
                <li key={i.id} className={`card ${i.kind}`}>
                  <div className="card-head">
                    <button className="trial-id" onClick={() => openTrial(i.trial.id)} aria-label={`Open trial ${i.trial.code}`}>{i.trial.code}</button>
                    <strong>{i.label}</strong>
                    <span className="when">{i.when}</span>
                    {i.target && !i.completion && <span className={i.target < now ? 'target late' : 'target'}>{i.target < now ? 'Was due' : 'Due'} {shortDate(i.target)}</span>}
                    <span className="muted end">{[i.trial.company, i.trial.farm].filter(Boolean).join(', ')}</span>
                  </div>
                  {i.text && <p>{i.text}</p>}
                  {i.mixes.length > 0 && (
                    <table><tbody>{i.mixes.map((m) => <tr key={m.treatment}><th scope="row">{treatmentLabel(m.treatment)}</th><td>{m.mix}</td></tr>)}</tbody></table>
                  )}
                  {i.quotes.length > 0 && <details><summary>Protocol wording</summary>{i.quotes.map((q) => <blockquote key={q}>{q}</blockquote>)}</details>}
                  <CheckOff value={i.completion} user={user} onChange={i.save} />
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}
