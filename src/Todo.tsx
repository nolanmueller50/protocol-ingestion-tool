import { useState } from 'react'
import { CheckOff } from './CheckOff'
import { Icon } from './Icon'
import { treatmentLabel, treatments } from './export'
import { byCode, daysBetween, groupOf, shortDate, STAGES, targetDate, today } from './logic'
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
      id: a.id, trial, kind: 'spray', label: METHODS[a.method], when: a.stage, stage: groupOf(trial, a.stage), target: null,
      text: '', mixes: treatments(a), quotes: [...new Set(a.products.map((p) => p.quote).filter(Boolean))], completion: a.completion,
      save: (c) => inTrial((t) => { const x = t.applications.find((y) => y.id === a.id); if (x) x.completion = c }),
    })),
    ...trial.tasks.flatMap((task) => task.visits.map((v): Item => ({
      id: v.id, trial, kind: 'collect', label: CATEGORIES[task.category], when: v.when, stage: groupOf(trial, v.when), target: targetDate(trial, v.when),
      text: task.what, mixes: [], quotes: task.quote ? [task.quote] : [], completion: v.completion,
      save: (c) => inTrial((t) => { const x = t.tasks.flatMap((y) => y.visits).find((y) => y.id === v.id); if (x) x.completion = c }),
    }))),
  ]
}

const options = (values: string[]) => [...new Set(values.filter(Boolean))]
const SOON = 7 // days

function Row({ item, user, now }: { item: Item; user: string; now: string }) {
  const [open, setOpen] = useState(false)
  const left = item.target && !item.completion ? daysBetween(now, item.target) : null
  const more = item.quotes.length > 0 || item.mixes.length > 0 || item.text.length > 140
  return (
    <li className={`row ${item.kind}${item.completion ? ' finished' : ''}`}>
      <span className="kind"><Icon name={item.kind} /></span>
      <div className="row-body">
        <div className="row-head">
          <strong>{item.label}</strong>
          <span className="when">{item.when}</span>
          {left !== null && <span className={`due${left < 0 ? ' late' : left <= SOON ? ' soon' : ''}`}>{left < 0 ? 'Was due' : left === 0 ? 'Due today' : 'Due'}{left !== 0 && ` ${shortDate(item.target!)}`}</span>}
        </div>
        {item.text && <p className={open ? '' : 'clamp'}>{item.text}</p>}
        {more && <button className="link small" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide details' : item.mixes.length ? `Show ${item.mixes.length} ${item.mixes.length === 1 ? 'treatment' : 'treatments'}` : 'Details'}</button>}
        {open && item.mixes.length > 0 && <table className="mixes"><tbody>{item.mixes.map((m) => <tr key={m.treatment}><th scope="row">{treatmentLabel(m.treatment)}</th><td>{m.mix}</td></tr>)}</tbody></table>}
        {open && item.quotes.length > 0 && <div className="quotes"><span className="small muted">Protocol wording</span>{item.quotes.map((q) => <blockquote key={q}>{q}</blockquote>)}</div>}
      </div>
      <CheckOff value={item.completion} user={user} onChange={item.save} />
    </li>
  )
}

export function Todo({ trials, user, update, openTrial, waiting, goTrials }: {
  trials: Trial[]; user: string; update: Update; openTrial: (id: string) => void; waiting: number; goTrials: () => void
}) {
  const [trialId, setTrialId] = useState('')
  const [farm, setFarm] = useState('')
  const [stage, setStage] = useState('')
  const [kind, setKind] = useState('')
  const [urgent, setUrgent] = useState<'' | 'late' | 'soon'>('')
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

  const now = today()
  const urgency = (i: Item) => {
    if (!i.target || i.completion) return ''
    const left = daysBetween(now, i.target)
    return left < 0 ? 'late' : left <= SOON ? 'soon' : ''
  }
  const inScope = trials.flatMap((t) => itemsFor(t, update)).filter((i) =>
    (!trialId || i.trial.id === trialId) && (!farm || i.trial.farm === farm) && (!kind || i.kind === kind))
  const stages = options(inScope.map((i) => i.stage)).sort((a, b) => STAGES.indexOf(a) - STAGES.indexOf(b))
  const activeStage = stages.includes(stage) ? stage : ''
  const finished = inScope.filter((i) => i.completion).length
  const late = inScope.filter((i) => urgency(i) === 'late').length
  const soon = inScope.filter((i) => urgency(i) === 'soon').length
  const shown = inScope.filter((i) => (!activeStage || i.stage === activeStage) && (!urgent || urgency(i) === urgent) && (showDone || !i.completion))
  const filtered = trialId || farm || kind || activeStage || urgent

  return (
    <>
      <div className="title-row">
        <div>
          <h1>To do</h1>
          <p className="muted">{inScope.length - finished} left, {finished} finished</p>
        </div>
        <div className="actions">
          {late > 0 && <button className="pill late" aria-pressed={urgent === 'late'} onClick={() => setUrgent(urgent === 'late' ? '' : 'late')}>{late} past due</button>}
          {soon > 0 && <button className="pill soon" aria-pressed={urgent === 'soon'} onClick={() => setUrgent(urgent === 'soon' ? '' : 'soon')}>{soon} due this week</button>}
        </div>
      </div>

      <nav className="season" aria-label="Growth stages">
        <ol>
          {stages.map((s) => {
            const items = inScope.filter((i) => i.stage === s)
            const left = items.filter((i) => !i.completion).length
            return (
              <li key={s} className={left ? '' : 'complete'}>
                <button aria-pressed={activeStage === s} aria-label={`${s}, ${left} left`} onClick={() => setStage(activeStage === s ? '' : s)}>
                  <span className="node">{left || <Icon name="check" />}</span><span className="node-name">{s}</span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      <div className="filters">
        <label>Trial <select value={trialId} onChange={(e) => setTrialId(e.target.value)}><option value="">All trials</option>{trials.map((t) => <option key={t.id} value={t.id}>{t.code} {t.company}</option>)}</select></label>
        <label>Farm <select value={farm} onChange={(e) => setFarm(e.target.value)}><option value="">All farms</option>{options(trials.map((t) => t.farm)).sort().map((f) => <option key={f}>{f}</option>)}</select></label>
        <label>Work <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All work</option><option value="plant">Plant</option><option value="collect">Collect</option><option value="spray">Spray and apply</option></select></label>
        <label className="inline"><input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Show finished</label>
        {filtered && <button className="link" onClick={() => { setTrialId(''); setFarm(''); setKind(''); setStage(''); setUrgent('') }}>Clear filters</button>}
      </div>

      {!shown.length && <p className="empty">{inScope.length === finished ? 'Everything here is finished.' : 'Nothing matches these filters.'}</p>}
      {stages.map((s) => {
        const group = shown.filter((i) => i.stage === s)
        if (!group.length) return null
        return (
          <section key={s} className="stage">
            <h2>{s}</h2>
            <div className="stage-trials">
              {trials.filter((t) => group.some((i) => i.trial.id === t.id)).sort(byCode).map((t) => (
                <article key={t.id} className="trial-card">
                  <button className="trial-head" onClick={() => openTrial(t.id)} aria-label={`Open trial ${t.code}`}>
                    <span className="trial-id">{t.code}</span><strong>{t.company}</strong><span className="muted">{t.farm}</span>
                  </button>
                  <ul>
                    {group.filter((i) => i.trial.id === t.id)
                      .sort((a, b) => Number(a.kind === 'collect') - Number(b.kind === 'collect') || (a.target ?? '9').localeCompare(b.target ?? '9') || a.when.localeCompare(b.when, undefined, { numeric: true }))
                      .map((i) => <Row key={i.id} item={i} user={user} now={now} />)}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        )
      })}
    </>
  )
}
