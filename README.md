# Protocol Ingestion Tool

Turns research protocols into to-do lists for the field crew: what to collect, what to spray, and when.

1. **Convert** protocol files to text and images: `python ingest/convert.py OUTPUT_DIR FILE...` (first `pip install -r ingest/requirements.txt`).
2. **Read** them with AI, following [ingest/INSTRUCTIONS.md](ingest/INSTRUCTIONS.md). The result is one JSON object per trial, or a list of them in one file.
3. **Import** that file on the website's Trials page, check it against the protocol wording, and approve it.
4. **Work** from the to-do list, check items off, and export to Excel in the Trial Summary layout.

## Run the website

```
npm install
npm run dev
```

`npm test` runs the tests and `npm run build` type-checks and builds.

This version keeps everything in one browser on one computer. There are no real logins or sharing yet.

## Confidential files

Protocols and trial data are confidential. Keep them in `source-data/`, which git ignores. Never commit them or use real ones in tests.
