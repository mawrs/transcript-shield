# Transcript Shield

Redact PII, fix speaker labels, and clean up interview transcripts — entirely in your browser.

Transcript Shield is a local-first Next.js app. There is no backend, no database, and no account system. Transcripts, studies, rules, and dictionaries are stored in the browser (IndexedDB and `localStorage`) and never leave the device.

![Reviewing a transcript with names, emails, and other PII redacted](./docs/images/review.png)

## Features

- Import `.txt`, `.docx`, `.srt`, `.vtt`, and `.json` transcripts
- Automatic detection and redaction of names, emails, phone numbers, and other PII
- Speaker relabeling and filler-word cleanup
- Studies to group transcripts, with per-study rules, sources, and dictionaries
- Version history and audit trail
- Export to Word, plain text, SRT, CSV, or XML

## Getting started

Requires Node.js 22.6 or later.

```bash
git clone https://github.com/mawrs/transcript-shield.git
cd transcript-shield
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

No environment variables are required.

## Try it in a minute

1. On Home, click **Try a sample interview**. It's fictional and contains a name, emails, phone numbers, and a test card number.
2. Everything detected is already redacted. Click any black label to see the original, reveal it, or change it.
3. Highlight any other text to redact, replace, or remove it.
4. Use the **Privacy**, **Dictionary**, and **Rules** tabs to check what's left.
5. Click **Export** and pick a format. Export stays blocked while a sensitive identifier is visible.

![Export dialog with the Word format selected](./docs/images/export.png)

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm test` | Run unit tests |
| `npm run lint` | Lint |
| `npm run typecheck` | Type-check |

## Project structure

```
src/
  app/                 Routes (home, studies, transcripts, rules, dictionary)
  components/          UI
  lib/transcript/      Parsing, detection, redaction, storage, export
  lib/local-user.ts    Fixed local identity used to scope browser storage
  styles/              Design tokens and themes
```

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for how the UI, state, and storage connect.

## Deploying

It's a standard Next.js app and deploys anywhere Next.js runs (Vercel, Netlify, a Node server, Docker).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmawrs%2Ftranscript-shield)

With Docker:

```bash
docker build -t transcript-shield .
docker run --rm -p 3000:3000 transcript-shield
```

## Customizing redaction, rules, and the dictionary

See [docs/CUSTOMIZING.md](./docs/CUSTOMIZING.md) for how detection works and how to add PII types, tune name detection, write rules, seed the starter dictionary, support new file formats, and rebrand.

## Known limitations

- Detection is pattern-based and tuned for English and US formats (phone numbers, SSNs, street addresses).
- Name detection is heuristic. It can miss single-word names or flag capitalized phrases. Review every transcript before sharing.
- Fillers and hedges aren't detected automatically; mark them by highlighting text in the editor.
- Data lives in one browser. Clearing site data deletes it, and there's no sync between devices.

Transcript Shield reduces the work of de-identifying transcripts but is not a compliance guarantee (HIPAA, GDPR, etc.).

## Building on top of it

This project intentionally ships without auth, billing, or a landing page so it stays easy to fork. If you're turning it into a product:

- **Auth:** replace `LOCAL_USER` in `src/lib/local-user.ts` with your provider's user. Data is already scoped by `user.id`.
- **Sync / storage:** browser storage lives in `src/lib/transcript/*-store.ts`. Swap those for API calls to add cloud sync.
- **Integrations:** importers feed files into `useTranscriptUpload` (`src/hooks/use-transcript-upload.ts`).

## Status

This project is provided as-is and is not actively maintained. Issues and pull requests may not be reviewed. Fork freely.

Never post real transcripts in issues. See [SECURITY.md](./SECURITY.md) for how to report a problem safely, and [CHANGELOG.md](./CHANGELOG.md) for what's changed.

## License

[MIT](./LICENSE)
