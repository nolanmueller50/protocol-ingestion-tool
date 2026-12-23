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

export function Account({ name, email, unsaved, close }: { name: string; email: string; unsaved: boolean; close: () => void }) {
  const [message, setMessage] = useState('')
  return (
    <section className="panel">
      <div className="title-row"><h2>{name} <span className="count">{email}</span></h2><button className="link" onClick={close}>Close</button></div>
      <form className="check-form" onSubmit={async (e) => {
        e.preventDefault()
        const form = e.currentTarget
        const { error } = await supabase.auth.updateUser({ password: String(new FormData(form).get('password')) })
        setMessage(error ? `Password not changed. ${error.message}` : 'Password changed.')
        if (!error) form.reset()
      }}>
        <input type="hidden" name="username" value={email} autoComplete="username" />
        <label className="grow">New password (10 characters or more) <input name="password" type="password" minLength={10} required autoComplete="new-password" /></label>
        <button>Change password</button>
      </form>
      {message && <p role="status">{message}</p>}
      <div className="actions">
        <button disabled={unsaved} title={unsaved ? 'Wait for your changes to finish saving' : ''} onClick={() => supabase.auth.signOut({ scope: 'local' })}>Sign out</button>
      </div>
    </section>
  )
}
