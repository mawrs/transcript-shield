# Transcript Shield

Redact PII, fix speaker labels, and clean up interview transcripts — entirely in your browser.

Transcript Shield is a local-first Next.js app. There is no backend, no database, and no account system. Transcripts, studies, rules, and dictionaries are stored in the browser (IndexedDB and `localStorage`) and never leave the device.

## Features

- Import `.txt`, `.docx`, `.srt`, `.vtt`, and `.json` transcripts
- Automatic detection and redaction of names, emails, phone numbers, and other PII
- Speaker relabeling and filler-word cleanup
- Studies to group transcripts, with per-study rules, sources, and dictionaries
- Version history and audit trail
- Export cleaned transcripts

## Getting started

Requires Node.js 22+.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

No environment variables are required.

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

## Deploying

It's a standard Next.js app and deploys anywhere Next.js runs (Vercel, Netlify, a Node server, Docker).

## Building on top of it

This project intentionally ships without auth, billing, or a landing page so it stays easy to fork. If you're turning it into a product:

- **Auth:** replace `LOCAL_USER` in `src/lib/local-user.ts` with your provider's user. Data is already scoped by `user.id`.
- **Sync / storage:** browser storage lives in `src/lib/transcript/*-store.ts`. Swap those for API calls to add cloud sync.
- **Integrations:** importers feed files into `useTranscriptUpload` (`src/hooks/use-transcript-upload.ts`).

## Status

This project is provided as-is and is not actively maintained. Issues and pull requests may not be reviewed. Fork freely.

## License

[MIT](./LICENSE)
