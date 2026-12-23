import { useState } from 'react'
import { supabase } from './supabase'

export function Login() {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <main className="welcome">
      <h1>Trial To-Dos</h1>
      <form onSubmit={async (e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        setBusy(true)
        setError('')
        const { error } = await supabase.auth.signInWithPassword({ email: String(form.get('email')).trim(), password: String(form.get('password')) })
        setBusy(false)
        if (error) setError(error.code === 'invalid_credentials' ? 'That email and password don’t match.' : error.code === 'email_not_confirmed' ? 'This login hasn’t been confirmed yet.' : 'Couldn’t sign in. Check your connection and try again.')
      }}>
        <label>Email <input name="email" type="email" required autoFocus autoComplete="username" /></label>
        <label>Password <input name="password" type="password" required autoComplete="current-password" /></label>
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="muted small">Need a login or a new password? Ask the person who runs this site.</p>
      </form>
    </main>
  )
}

const MIN_LENGTH = 10

/** Saves the new password and notes on the login that it is the person's own, not a temporary one. */
async function savePassword(password: string): Promise<string> {
  const { error } = await supabase.auth.updateUser({ password, data: { password_set: true } })
  if (!error) return ''
  if (error.code === 'same_password') return 'That’s your current password. Choose a different one.'
  if (error.code === 'weak_password') return 'That password is too easy to guess. Choose a longer or less common one.'
  return 'The password couldn’t be saved. Check your connection and try again.'
}

/** Shown at first sign-in, before anything else, to replace the temporary password. */
export function ChoosePassword({ email }: { email: string }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <main className="welcome">
      <h1>Choose your password</h1>
      <p className="muted">Replace the temporary password you were given with one only you know.</p>
      <form onSubmit={async (e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        if (form.get('password') !== form.get('again')) return setError('The two passwords don’t match.')
        setBusy(true)
        setError(await savePassword(String(form.get('password'))))
        setBusy(false)
      }}>
        <input type="hidden" name="username" value={email} autoComplete="username" />
        <label>New password ({MIN_LENGTH} characters or more) <input name="password" type="password" minLength={MIN_LENGTH} required autoFocus autoComplete="new-password" /></label>
        <label>Type it again <input name="again" type="password" required autoComplete="new-password" /></label>
        {error && <p className="alert" role="alert">{error}</p>}
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
      </form>
      <button className="link" onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
    </main>
  )
}

export function Account({ name, email, unsaved, close }: { name: string; email: string; unsaved: boolean; close: () => void }) {
  const [message, setMessage] = useState('')
  return (
    <section className="panel">
      <div className="title-row"><h2>{name} <span className="count">{email}</span></h2><button className="link" onClick={close}>Close</button></div>
      <form className="check-form" onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const error = await savePassword(String(new FormData(form).get('password')))
        setMessage(error || 'Password changed.')
        if (!error) form.reset()
      }}>
        <input type="hidden" name="username" value={email} autoComplete="username" />
        <label className="grow">New password ({MIN_LENGTH} characters or more) <input name="password" type="password" minLength={MIN_LENGTH} required autoComplete="new-password" /></label>
        <button>Change password</button>
      </form>
      {message && <p role="status">{message}</p>}
      <div className="actions">
        <button disabled={unsaved} title={unsaved ? 'Wait for your changes to finish saving' : ''} onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
      </div>
    </section>
  )
}
