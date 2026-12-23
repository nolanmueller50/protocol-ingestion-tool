import { useState } from 'react'
import { importTrials, trialKey, upcomingSeason } from './logic'
import { buildPrompt } from './prompt'
import type { Update } from './store'
import type { Trial } from './types'

const AI = {
  claude: { name: 'Claude', url: 'https://claude.ai/new' },
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/' },
}

export function AddProtocol({ trials, update, back, done }: {
  trials: Trial[]; update: Update; back: () => void; done: (added: Trial[], messages: string[]) => void
}) {
  const [code, setCode] = useState('')
  const [farm, setFarm] = useState('')
  const [season, setSeason] = useState(upcomingSeason)
  const [ai, setAi] = useState<keyof typeof AI>('claude')
  const [copied, setCopied] = useState('')
  const [answer, setAnswer] = useState('')
  const [errors, setErrors] = useState<string[]>([])

  const taken = trials.some((t) => trialKey(t) === trialKey({ season, code: code.trim() }))
  const ready = code.trim() !== '' && !taken
  const farms = [...new Set(trials.map((t) => t.farm).filter(Boolean))].sort()

  function add(texts: string[], details?: { code: string; farm: string }) {
    const known = trials.map(trialKey)
    const added: Trial[] = [], messages: string[] = [], problems: string[] = []
    for (const text of texts) {
      const r = importTrials(text, known, season, details)
      known.push(...r.added.map(trialKey))
      added.push(...r.added)
      if (r.skipped.length) messages.push(`Already in the app, so left unchanged: ${r.skipped.join(', ')}.`)
      problems.push(...r.errors)
    }
    if (added.length) {
      update((d) => { d.trials.push(...added) })
      for (const s of new Set(added.map((t) => t.season))) messages.unshift(`Added to ${s}: ${added.filter((t) => t.season === s).map((t) => t.code).join(', ')}.`)
      done(added, [...messages, ...problems.map((p) => `Not added. ${p}`)])
    } else setErrors([...messages, ...problems])
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(buildPrompt({ code, farm, season }))
      setCopied(`Copied. Paste it into ${AI[ai].name}.`)
    } catch {
      setCopied('Your browser blocked copying. Use Download instead.')
    }
  }

  function download() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([buildPrompt({ code, farm, season })], { type: 'text/plain' }))
    link.download = `ai-instructions-${code.trim().replace(/[^\w-]+/g, '_')}.txt`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
    setCopied(`Downloaded. Attach it to ${AI[ai].name} along with the protocol.`)
  }

  return (
    <>
      <button className="link" onClick={back}>← All trials</button>
      <h1>Add a protocol</h1>
      <p className="muted">AI reads the protocol and drafts the to-do list. You check it before the crew sees anything.</p>

      <section className="panel">
        <h2>1. Name the trial</h2>
        <div className="fields even">
          <label>Trial code <input value={code} placeholder="4_22" onChange={(e) => { setCode(e.target.value); setCopied('') }} /></label>
          <label>Farm (optional) <input value={farm} list="farms" onChange={(e) => { setFarm(e.target.value); setCopied('') }} /></label>
          <datalist id="farms">{farms.map((f) => <option key={f} value={f} />)}</datalist>
          <label>Season <select value={season} onChange={(e) => { setSeason(Number(e.target.value)); setCopied('') }}>{[-1, 0, 1].map((n) => new Date().getFullYear() + n).map((y) => <option key={y}>{y}</option>)}</select></label>
        </div>
        {taken && <p className="alert">Trial {code.trim()} is already in {season}. Use another code, or open that trial to change it.</p>}
      </section>

      <section className="panel">
        <h2>2. Give it to AI</h2>
        <div className="choice" role="group" aria-label="Which AI">
          {(Object.keys(AI) as (keyof typeof AI)[]).map((k) => <button key={k} aria-pressed={ai === k} onClick={() => { setAi(k); setCopied('') }}>{AI[k].name}</button>)}
        </div>
        <ol className="steps">
          <li>
            Get the instructions for this trial.
            <div className="actions">
              <button className="primary" disabled={!ready} onClick={copy}>Copy instructions</button>
              <button disabled={!ready} onClick={download}>Download instructions</button>
              <span className="muted" role="status">{copied || (code.trim() ? '' : 'Enter the trial code first.')}</span>
            </div>
          </li>
          <li><a href={AI[ai].url} target="_blank" rel="noreferrer">Open {AI[ai].name}</a> with your work or university account and start a new chat.</li>
          <li>Attach the protocol, paste the instructions (or attach the downloaded file), and send. If this trial has several documents, attach them all.</li>
          <li>When it finishes, copy the whole code block it gives you.</li>
        </ol>
        <details><summary>It won’t take my file</summary><p>Open the file and save or print it as a PDF, then attach that. For a paper protocol, attach a clear photo or scan.</p></details>
        {ready && <details><summary>See the instructions</summary><pre>{buildPrompt({ code, farm, season })}</pre></details>}
      </section>

      <section className="panel">
        <h2>3. Paste the answer</h2>
        <label>{AI[ai].name}’s answer <textarea className="answer" rows={6} value={answer} spellCheck={false} onChange={(e) => { setAnswer(e.target.value); setErrors([]) }} /></label>
        {errors.length > 0 && (
          <div className="alert" role="alert">
            {errors.map((e) => <p key={e}>{e}</p>)}
            <p>Nothing was added. If the answer looks complete, send this message to {AI[ai].name} and ask it to correct the JSON.</p>
          </div>
        )}
        <div className="actions">
          <button className="primary" disabled={!answer.trim() || taken} onClick={() => add([answer], { code, farm })}>Add and review</button>
          <label className="button">Choose a .json file instead<input type="file" accept=".json,application/json" multiple onChange={async (e) => {
            const input = e.currentTarget
            const texts = await Promise.all(Array.from(input.files ?? []).map((f) => f.text()))
            input.value = ''
            if (texts.length) add(texts)
          }} /></label>
        </div>
      </section>
    </>
  )
}
