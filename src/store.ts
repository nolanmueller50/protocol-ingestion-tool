import { useCallback, useEffect, useRef, useState } from 'react'
import { emptyData } from './logic'
import { supabase } from './supabase'
import { diff, fromRows, toRow, type CheckOffRow, type TrialRow } from './sync'
import type { AppData, StandardTask } from './types'

export type Update = (change: (draft: AppData) => void) => void

const PAGE = 1000 // most rows Supabase returns at once
const SAVE_DELAY = 700
const RETRY_DELAY = 4000
const REFRESH_EVERY = 60_000

/** An error worth telling the person about, as opposed to a lost connection, which is retried. */
class Rejected extends Error {}
class Offline extends Error {}

function check<T>(r: { data: T; error: { code?: string; message: string } | null; status: number }, duplicate?: string): T {
  if (!r.error) return r.data
  if (r.status === 0 || r.status >= 500) throw new Offline(r.error.message)
  if (r.error.code === '23505' && duplicate) throw new Rejected(duplicate)
  throw new Rejected('That change could not be saved.')
}

async function all<T>(table: string, key: string): Promise<T[]> {
  const rows: T[] = []
  for (;;) {
    const page = check(await supabase.from(table).select('*').order(key).range(rows.length, rows.length + PAGE - 1)) as T[]
    rows.push(...page)
    if (page.length < PAGE) return rows
  }
}

export type Status = 'loading' | 'ready' | 'failed' | 'not-on-team'

export function useStore(email: string) {
  const [data, setData] = useState(emptyData)
  const [user, setUser] = useState('')
  const [status, setStatus] = useState<Status>('loading')
  const [error, setError] = useState('')
  const [waiting, setWaiting] = useState(0)
  const [offline, setOffline] = useState(false)

  const latest = useRef(data)
  const versions = useRef(new Map<string, number>())
  const dirty = useRef(new Set<string>()) // trials edited but not yet sent; 'standards' for the standard tasks
  const queue = useRef(Promise.resolve())
  const queued = useRef(0)
  const changeCount = useRef(0)
  const reload = useRef(false) // a change was rejected, so load the saved version once everything is sent
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const show = useCallback((next: AppData) => { latest.current = next; setData(next) }, [])
  const count = useCallback(() => setWaiting(queued.current + dirty.current.size), [])

  /** Loads everything. Edits that have not been sent yet are kept. */
  const refresh = useCallback(async (force = false): Promise<void> => {
    if (!force && (queued.current || dirty.current.size)) return
    const started = changeCount.current
    const [team, rows, checks, settings] = await Promise.all([
      all<{ email: string; name: string }>('team', 'email'),
      all<TrialRow>('trials', 'id'),
      all<CheckOffRow>('check_offs', 'item_id'),
      all<{ key: string; value: unknown }>('settings', 'key'),
    ])
    const me = team.find((t) => t.email === email.toLowerCase())
    if (!me) return setStatus('not-on-team')
    setUser(me.name)
    if (started !== changeCount.current) { // something changed meanwhile, so this copy is out of date
      if (force) reload.current = true
      if (force && !queued.current) return refresh(true)
      return
    }
    const local = new Map(latest.current.trials.map((t) => [t.id, t]))
    const trials = fromRows(rows, checks).map((t) => (dirty.current.has(t.id) && local.get(t.id)) || t)
    for (const r of rows) if (!dirty.current.has(r.id)) versions.current.set(r.id, r.version)
    const saved = settings.find((s) => s.key === 'standards')?.value as StandardTask[] | undefined
    show({ trials, standards: dirty.current.has('standards') || !saved ? latest.current.standards : saved })
    setStatus('ready')
  }, [email, show])

  /** Sends changes one at a time and in order. A lost connection is retried until it works. */
  const send = useCallback((job: () => Promise<void>) => {
    queued.current++
    count()
    queue.current = queue.current.then(async () => {
      for (;;) {
        try {
          await job()
          setOffline(false)
          break
        } catch (e) {
          if (e instanceof Offline) {
            setOffline(true)
            await new Promise((r) => setTimeout(r, RETRY_DELAY))
            continue
          }
          setOffline(false)
          setError(e instanceof Rejected ? e.message : 'That change could not be saved.')
          reload.current = true
          break
        }
      }
      queued.current--
      count()
      if (reload.current && !queued.current) {
        reload.current = false
        await refresh(true).catch(() => {})
      }
    })
  }, [count, refresh])

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    for (const id of dirty.current) {
      send(async () => {
        if (id === 'standards') {
          check(await supabase.from('settings').upsert({ key: 'standards', value: latest.current.standards }))
          return
        }
        const trial = latest.current.trials.find((t) => t.id === id)
        if (!trial) return
        const rows = check(await supabase.from('trials').update({ data: toRow(trial).data })
          .eq('id', id).eq('version', versions.current.get(id) ?? 0).select('version')) as { version: number }[]
        if (!rows.length) {
          dirty.current.delete(id)
          throw new Rejected(`Someone else changed trial ${trial.code} at the same time. Their version is shown now, so please make your last edit again.`)
        }
        versions.current.set(id, rows[0].version)
      })
    }
    dirty.current.clear()
    count()
  }, [count, send])

  const update = useCallback<Update>((change) => {
    const before = latest.current
    const next = structuredClone(before)
    change(next)
    const c = diff(before, next)
    changeCount.current++
    show(next)
    setError('')

    for (const trial of c.added) {
      send(async () => {
        const rows = check(await supabase.from('trials').insert(toRow(trial)).select('version'), `Trial ${trial.code} was already added by someone else.`) as { version: number }[]
        versions.current.set(trial.id, rows[0].version)
      })
    }
    for (const x of c.checked) {
      const { status, date, note } = x.completion
      send(async () => {
        check(await supabase.from('check_offs').insert({ item_id: x.item_id, trial_id: x.trial_id, status, date, note }), 'That item was already checked off. The saved entry is shown now.')
      })
    }
    for (const id of c.unchecked) send(async () => { check(await supabase.from('check_offs').delete().eq('item_id', id)) })
    for (const id of c.removed) {
      dirty.current.delete(id)
      send(async () => { check(await supabase.from('trials').delete().eq('id', id)) })
    }
    if (c.edited.length || c.standards) {
      for (const id of c.edited) dirty.current.add(id)
      if (c.standards) dirty.current.add('standards')
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, SAVE_DELAY)
      count()
    }
  }, [count, flush, send, show])

  const start = useCallback(() => {
    setStatus('loading')
    refresh(true).catch(() => setStatus('failed'))
  }, [refresh])

  useEffect(() => {
    start()
    const quiet = () => { if (document.visibilityState === 'visible') refresh().catch(() => {}) }
    const leave = (e: BeforeUnloadEvent) => { if (queued.current || dirty.current.size) e.preventDefault() }
    const every = setInterval(quiet, REFRESH_EVERY)
    document.addEventListener('visibilitychange', quiet)
    window.addEventListener('beforeunload', leave)
    return () => {
      clearInterval(every)
      document.removeEventListener('visibilitychange', quiet)
      window.removeEventListener('beforeunload', leave)
    }
  }, [refresh, start])

  return { data, user, update, status, error, waiting, offline, retry: start }
}
