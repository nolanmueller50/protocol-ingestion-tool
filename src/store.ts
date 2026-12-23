import { useCallback, useEffect, useState } from 'react'
import { emptyData } from './logic'
import type { AppData } from './types'

// First version: everything is kept in this browser. Supabase will replace this file.
const KEY = 'trial-todos'

function load(): AppData {
  const saved = localStorage.getItem(KEY)
  if (!saved) return emptyData()
  try {
    const data = JSON.parse(saved)
    if (data?.version === 1 && Array.isArray(data.trials)) return data
  } catch { /* handled below */ }
  localStorage.setItem(`${KEY}-unreadable-${Date.now()}`, saved) // keep it rather than overwrite it
  return emptyData()
}

export type Update = (change: (draft: AppData) => void) => void

export function useStore(): [AppData, Update, string] {
  const [data, setData] = useState(load)
  const [error, setError] = useState('')

  const update = useCallback<Update>((change) => {
    // Start from what is saved, so a second open tab does not undo the first one's work.
    const next = load()
    change(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
      setError('')
      setData(next)
    } catch {
      setError('That change could not be saved because browser storage is full or blocked.')
    }
  }, [])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) setData(load()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return [data, update, error]
}
