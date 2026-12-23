import type { Session } from '@supabase/supabase-js'
import { useEffect, useState } from 'react'
import { Account, ChoosePassword, Login } from './Account'
import { AddProtocol } from './AddProtocol'
import { Deadlines } from './Deadlines'
import { downloadWorkbook } from './export'
import { byCode, today } from './logic'
import { useStore } from './store'
import { supabase } from './supabase'
import { Todo } from './Todo'
import { TrialEditor } from './TrialEditor'
import { Trials } from './Trials'

type View = 'todo' | 'deadlines' | 'trials'
const TABS: [View, string][] = [['todo', 'To do'], ['deadlines', 'Deadlines'], ['trials', 'Trials']]

export function App() {
  const [session, setSession] = useState<Session | null | undefined>()
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <p className="empty">Loading…</p>
  if (!session) return <Login />
  const email = session.user.email ?? ''
  if (!session.user.user_metadata?.password_set) return <ChoosePassword email={email} />
  return <Site key={session.user.id} email={email} />
}

function Site({ email }: { email: string }) {
  const { data, user, update, status, error, waiting, offline, retry } = useStore(email)
  const [view, setView] = useState<View>('todo')
  const [openId, setOpenId] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [message, setMessage] = useState<string[]>([])
  const [account, setAccount] = useState(false)
  const [chosenSeason, setSeason] = useState<number | null>(null)
  const [exportError, setExportError] = useState('')

  if (status !== 'ready') {
    return (
      <main className="empty">
        {status === 'loading' && <p>Loading…</p>}
        {status === 'failed' && <><p>Couldn’t load the trials. Check your connection.</p><button className="primary" onClick={retry}>Try again</button></>}
        {status === 'not-on-team' && <p>{email} isn’t on the team list yet. Ask the person who runs this site to add you.</p>}
        {status !== 'loading' && <button className="link" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>}
      </main>
    )
  }

  const seasons = [...new Set(data.trials.map((t) => t.season))].sort((a, b) => b - a)
  const season = chosenSeason !== null && seasons.includes(chosenSeason) ? chosenSeason : seasons[0]
  const trials = data.trials.filter((t) => t.season === season).sort(byCode)
  const live = trials.filter((t) => t.status === 'live')
  const open = data.trials.find((t) => t.id === openId)
  const go = (v: View, id: string | null = null) => { setView(v); setOpenId(id); setAdding(false); setMessage([]); window.scrollTo(0, 0) }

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
          <span className="muted small" role="status">{waiting ? 'Saving…' : 'All changes saved'}</span>
          {seasons.length > 1 && <select aria-label="Season" value={season} onChange={(e) => { setSeason(Number(e.target.value)); setOpenId(null) }}>{seasons.map((s) => <option key={s}>{s}</option>)}</select>}
          <button disabled={!live.length} title={live.length ? '' : 'Approve a trial first'} onClick={() => {
            setExportError('')
            downloadWorkbook(live, `trial-summary-${season}-${today()}.xlsx`).catch(() => setExportError('The Excel file could not be created. Please try again.'))
          }}>Export to Excel</button>
          <button className="link" aria-expanded={account} onClick={() => setAccount(!account)}>{user}</button>
        </div>
      </header>
      <main>
        {account && <Account name={user} email={email} unsaved={waiting > 0} close={() => setAccount(false)} />}
        {offline && <p className="notice" role="alert">No connection. Your changes will save when it’s back, so keep this page open.</p>}
        {(error || exportError) && <p className="alert" role="alert">{error || exportError}</p>}
        {view === 'todo' && <Todo trials={live} user={user} update={update} openTrial={(id) => go('trials', id)} waiting={trials.length - live.length} goTrials={() => go('trials')} />}
        {view === 'deadlines' && <Deadlines trials={live} user={user} update={update} openTrial={(id) => go('trials', id)} />}
        {view === 'trials' && message.length > 0 && <div className="notice live" role="status">{message.map((m) => <p key={m}>{m}</p>)}</div>}
        {view === 'trials' && (adding
          ? <AddProtocol trials={data.trials} update={update} back={() => go('trials')} done={(added, messages) => {
              go('trials', added.length === 1 ? added[0].id : null)
              setSeason(added[0].season)
              setMessage(messages)
            }} />
          : open
          ? <TrialEditor key={open.id} trial={open} standards={data.standards} update={update} back={() => go('trials')} />
          : <Trials data={data} trials={trials} season={season} add={() => { go('trials'); setAdding(true) }} update={update} open={(id) => go('trials', id)} />)}
      </main>
    </>
  )
}
