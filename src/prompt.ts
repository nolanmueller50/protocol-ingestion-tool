import instructions from '../ingest/INSTRUCTIONS.md?raw'

export interface ProtocolDetails { code: string; farm: string; season: number }

/** The message a person gives Claude or ChatGPT along with the protocol. */
export function buildPrompt({ code, farm, season }: ProtocolDetails): string {
  const fixed = { trial_id: code.trim(), season, ...(farm.trim() ? { farm: farm.trim() } : {}) }
  return `Read the attached field trial protocol and turn it into JSON by following the instructions below.

- If more than one file is attached, they all belong to this one trial.
- If no protocol is attached, or you can't read all of it, tell me instead of answering.
- Start the JSON object with exactly these values: ${JSON.stringify(fixed)}
- Reply with only the complete JSON object in one code block. Don't shorten it or leave anything out.

${instructions.trim()}
`
}
