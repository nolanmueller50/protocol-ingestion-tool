import { useState } from 'react'
import { Icon } from './Icon'
import { shortDate, today } from './logic'
import type { Completion } from './types'

/** Button, small form and result line for marking one thing done or not done. */
export function CheckOff({ value, user, onChange }: { value?: Completion; user: string; onChange: (c?: Completion) => void }) {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')

  if (value) {
    return (
      <div className={`result ${value.status}`}>
        <span>{value.status === 'done' ? 'Done' : 'Not done'} {shortDate(value.date)} by {value.by}{value.note && `: ${value.note}`}</span>
        <button className="link" onClick={() => onChange(undefined)}>Undo</button>
      </div>
    )
  }
  if (!open) return <button className="check" onClick={() => { setDate(today()); setNote(''); setOpen(true) }}><Icon name="check" /><span>Check off</span></button>

  const save = (status: Completion['status']) => {
    onChange({ status, by: user, date, note: note.trim() })
    setOpen(false)
  }
  return (
    <form className="check-form" onSubmit={(e) => { e.preventDefault(); if (date) save('done') }}>
      <label>Date <input type="date" required value={date} max={today()} onChange={(e) => setDate(e.target.value)} /></label>
      <label className="grow">Note (optional) <input value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <div className="actions">
        <button className="primary">Done</button>
        <button type="button" disabled={!date} onClick={() => save('skipped')}>Couldn’t do it</button>
        <button type="button" className="link" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  )
}
