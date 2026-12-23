import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeAll, expect, it } from 'vitest'

const db = new PGlite()
const [ANA, BO, OUTSIDER, UNCONFIRMED, TRIAL, ITEM] = [1, 2, 3, 4, 5, 6].map((n) => `00000000-0000-4000-8000-00000000000${n}`)

/** Runs SQL the way the website would, as a signed-in user, or as a visitor when user is null. */
const as = (user: string | null, sql: string) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${user ? 'authenticated' : 'anon'}; set local app.uid = '${user ?? ''}';`)
  return (await tx.query<Record<string, unknown>>(sql)).rows
})
const addTrial = `insert into trials (id, season, code, data) values ('${TRIAL}', 2026, '9_1', '{}') returning version`

beforeAll(async () => {
  // Stand-ins for what Supabase provides, including its open default permissions.
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth, public to anon, authenticated;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    insert into auth.users values ('${ANA}', 'Ana@example.com', now()), ('${BO}', 'bo@example.com', now()),
      ('${OUTSIDER}', 'x@example.com', now()), ('${UNCONFIRMED}', 'cy@example.com', null);
  `)
  const setup = readFileSync(new URL('./setup.sql', import.meta.url), 'utf8')
  await db.exec(setup)
  await db.exec(setup) // must be safe to run twice
  await db.exec(`insert into team values ('ana@example.com', 'Ana'), ('bo@example.com', 'Bo'), ('cy@example.com', 'Cy')`)
})

it('lets the team in and stamps who did what', async () => {
  expect(await as(ANA, addTrial)).toEqual([{ version: 1 }])
  expect(await as(BO, `update trials set data = '{"a":1}', version = 50 where id = '${TRIAL}' and version = 1 returning version, updated_by`))
    .toEqual([{ version: 2, updated_by: BO }])
  expect(await as(ANA, `update trials set data = '{}' where id = '${TRIAL}' and version = 1 returning version`)).toEqual([])
  expect(await as(BO, `insert into check_offs (item_id, trial_id, status, date, name, user_id) values ('${ITEM}', '${TRIAL}', 'done', '2026-07-01', 'Ana', '${ANA}') returning name, user_id`))
    .toEqual([{ name: 'Bo', user_id: BO }])
  await expect(as(ANA, `insert into check_offs (item_id, trial_id, status, date, name, user_id) values ('${ITEM}', '${TRIAL}', 'done', '2026-07-02', '', '${ANA}')`)).rejects.toThrow(/duplicate/)
})

it.each([['a login not on the team list', OUTSIDER], ['an unconfirmed email', UNCONFIRMED]])('shows nothing to %s', async (_, user) => {
  for (const table of ['team', 'trials', 'check_offs', 'settings']) expect(await as(user, `select * from ${table}`)).toEqual([])
  await expect(as(user, addTrial.replace(TRIAL, ITEM).replace('9_1', '9_2'))).rejects.toThrow(/row-level security/)
  await as(user, 'delete from trials')
  expect((await db.query('select * from trials')).rows).toHaveLength(1)
})

it('blocks visitors who are not signed in', async () => {
  for (const table of ['team', 'trials', 'check_offs', 'settings']) await expect(as(null, `select * from ${table}`)).rejects.toThrow(/permission denied/)
})

it('does not let team members change the team list or edit a check-off', async () => {
  await expect(as(ANA, `insert into team values ('new@example.com', 'New')`)).rejects.toThrow(/permission denied/)
  await expect(as(ANA, `update check_offs set note = 'x'`)).rejects.toThrow(/permission denied/)
})
