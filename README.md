# Protocol Ingestion Tool

Turns research protocols into to-do lists for the field crew: what to collect, what to spray, and when.

**Website:** https://nolanmueller50.github.io/protocol-ingestion-tool/ (needs a login)

**One protocol:** on the website, go to Trials > Add a protocol. It gives you instructions to use with Claude or ChatGPT, and a box to paste the answer into.

**Many at once:**

1. **Convert** protocol files to text and images: `python ingest/convert.py OUTPUT_DIR FILE...` (first `pip install -r ingest/requirements.txt`).
2. **Read** them with AI, following [ingest/INSTRUCTIONS.md](ingest/INSTRUCTIONS.md). The result is one JSON object per trial, or a list of them in one file.
3. **Import** that file with Trials > Add a protocol > Choose a .json file, check it against the protocol wording, and approve it.
4. **Work** from the to-do list, check items off, and export to Excel in the Trial Summary layout.

## Set up Supabase (once)

1. Run all of [supabase/setup.sql](supabase/setup.sql) in the Supabase SQL Editor.
2. Turn off new sign-ups: Authentication > Sign In / Providers > Allow new users to sign up.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key. Never use a secret or `service_role` key.

**To add a person:** create their login with a random temporary password under Authentication > Users (the site makes them replace it at first sign-in), and add their email (lowercase) and name to the `team` table. Both are needed.
**To remove a person:** delete their row in `team`. Their access stops right away and their check-offs stay.

## Run the website

```
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` type-checks and builds.

The tests also check the database access rules on a temporary local database.

## Publishing

Every push to `main` runs the tests and, if they pass, updates the website on GitHub Pages. The Supabase URL and publishable key come from the repository variables `VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` (Settings > Secrets and variables > Actions > Variables).

## Confidential files

This repository is public. Protocols and trial data are confidential. Keep them in `source-data/`, which git ignores. Never commit them or use real ones in tests.
