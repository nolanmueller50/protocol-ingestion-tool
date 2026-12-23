import { useState } from 'react'
import { Deadlines } from './Deadlines'
import { downloadWorkbook } from './export'
import { byTrialId, today } from './logic'
import { useStore } from './store'
import { Todo } from './Todo'
import { TrialEditor } from './TrialEditor'
import { Trials } from './Trials'

type View = 'todo' | 'deadlines' | 'trials'
const TABS: [View, string][] = [['todo', 'To do'], ['deadlines', 'Deadlines'], ['trials', 'Trials']]

export function App() {
  const [data, update, saveError] = useStore()
  const [view, setView] = useState<View>('todo')
  const [openId, setOpenId] = useState<string | null>(null)
  const [exportError, setExportError] = useState('')
  const live = data.trials.filter((t) => t.status === 'live').sort(byTrialId)
  const open = data.trials.find((t) => t.id === openId)

  const go = (v: View, id: string | null = null) => { setView(v); setOpenId(id); window.scrollTo(0, 0) }

  if (!data.user) {
    return (
      <main className="welcome">
        <h1>Trial To-Dos</h1>
        <form onSubmit={(e) => {
          e.preventDefault()
          const name = String(new FormData(e.currentTarget).get('name')).trim()
          if (name) update((d) => { d.user = name })
        }}>
          <label>Your name
            <input name="name" autoFocus required maxLength={60} autoComplete="name" />
          </label>
          <p className="muted">This is saved with each item you check off.</p>
          <button className="primary">Continue</button>
        </form>
      </main>
    )
  }

  return (
    <>
      <header>
        <strong className="brand">Trial To-Dos</strong>
        <nav>
          {TABS.map(([v, label]) => (
            <button key={v} className={view === v ? 'active' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => go(v)}>{label}</button>
          ))}
        </nav>
        <div className="header-end">
          <button disabled={!live.length} title={live.length ? '' : 'Approve a trial first'} onClick={() => {
            setExportError('')
            downloadWorkbook(live, `trial-summary-${today()}.xlsx`).catch(() => setExportError('The Excel file could not be created. Please try again.'))
          }}>Export to Excel</button>
          <button className="link" title="Change name" onClick={() => update((d) => { d.user = '' })}>{data.user}</button>
        </div>
      </header>
      <main>
        {(saveError || exportError) && <p className="alert" role="alert">{saveError || exportError}</p>}
        {view === 'todo' && <Todo trials={live} user={data.user} update={update} openTrial={(id) => go('trials', id)} waiting={data.trials.length - live.length} goTrials={() => go('trials')} />}
        {view === 'deadlines' && <Deadlines trials={live} user={data.user} update={update} openTrial={(id) => go('trials', id)} />}
        {view === 'trials' && (open
          ? <TrialEditor key={open.id} trial={open} standards={data.standards} update={update} back={() => go('trials')} />
          : <Trials data={data} update={update} open={(id) => go('trials', id)} />)}
      </main>
    </>
  )
}
