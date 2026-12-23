# Architecture

How the UI, state, and storage fit together. To change detection, rules, or branding, see [CUSTOMIZING.md](./CUSTOMIZING.md). Paths are relative to `src/`.

## The big picture

Next.js only serves the app. Parsing, detection, storage, and export all run in the browser, and there are no API routes.

```mermaid
flowchart LR
  File[File] --> Upload[process-upload.ts]
  Upload --> Stores[(IndexedDB + localStorage)]
  Stores --> Workspace[UploadWorkspaceClient]
  Workspace --> Editor[TranscriptEditor]
  Editor -- onWorkspaceChange --> Workspace
  Workspace -- save --> Stores
  Editor --> Guard[export-guards.ts]
  Guard --> Download[Download or clipboard]
```

## Key concepts

| Term | Meaning | Type |
| --- | --- | --- |
| Project / Study | A group of transcripts with its own rules, sources, and dictionary. The code says "project", the UI says "Study". | `ShieldProject` |
| Home | The built-in project for transcripts that aren't in a Study. Its id is `unsorted`. | `UNSORTED_PROJECT_ID` |
| Turn | One speaker's uninterrupted text, split into segments. | `ShieldTurn` |
| Segment | Plain text (`txt`) or something that can be toggled: `pii`, `term`, `fill`, `meaning`. | `TurnSegment` |
| Cleaning state | Which segments are switched on, keyed by segment id. The original text is never overwritten. | `CleaningState` |
| Session | A transcript as the UI works with it. | `CleaningSession` |
| Project transcript | The same transcript as stored in IndexedDB. | `ProjectTranscript` |
| Definition | A rule. The code says "definition", the UI says "Rule". | `Definition` |
| Setup snapshot | A copy of the rules, sources, and dictionary a transcript was processed with. | `StudySetupSnapshot` |
| Version | A saved checkpoint of a transcript that can be restored. | `TranscriptVersion` |
| Audit event | A record of an action, such as an import or export. | `AuditEvent` |

Types live in `lib/transcript/types.ts` and `lib/transcript/project-models.ts`.

## Routes

| Route | Component |
| --- | --- |
| `/home`, `/studies/[studyId]` | `components/library/library-workspace-client.tsx` |
| `/transcripts/[transcriptId]` | `components/upload/upload-workspace-client.tsx` |
| `/rules`, `/dictionary`, `/studies/[studyId]/{rules,sources,dictionary}` | `components/library/setup-page-client.tsx` |
| `/`, `/upload`, `/clean`, `/definitions`, `/sources` | Redirects |

## Import

1. The library page passes a file to `useTranscriptUpload`, which calls `processUploadedFile`.
2. The file is parsed into turns, and detection splits each turn into segments.
3. The current rules, sources, and dictionary are copied into a setup snapshot.
4. The session is saved, and the app opens `/transcripts/[id]`.

## Editing

`UploadWorkspaceClient` owns loading, saving, versions, the audit trail, and rule checks. `TranscriptEditor` owns the live editing state and reports each change through `onWorkspaceChange`. The parent calls back into the editor through a ref (`TranscriptWorkspaceHandle`), for example to open the export dialog.

The editor is split into:

| File in `components/transcript/` | Responsibility |
| --- | --- |
| `transcript-editor.tsx` | State, selection, dictionary changes, export |
| `editor/transcript-turn.tsx` | Renders turns, segments, and timed words |
| `editor/editor-popover.tsx` | Popovers for redactions, manual cleanup, and speakers |
| `editor/media-player.tsx` | Audio bar and video panel |
| `editor/source-offset.ts` | Maps a DOM selection to a position in the original text |

The importer only accepts text files, so the media player doesn't appear unless you add audio or video import.

## Setup snapshots

Editing a rule or dictionary doesn't silently change existing transcripts. Each one keeps its snapshot, and `studySetupHasChanges` compares it with the current setup. When they differ, the editor offers to sync.

## Versions

The working copy is saved on every change. Checkpoints are created on import, after a minute without edits, every five minutes while a transcript is open, when all fixes are accepted or undone, before an export, and on manual save. Unchanged checkpoints are skipped.

## Export

`transcript-export.ts` builds the file from the cleaned text. Two checks run first:

1. `export-guards.ts` blocks the export while a hard identifier is visible or a critical rule is unresolved.
2. The final output, apart from the title, is scanned again for hard identifiers.

The title can't be edited in the app, so `export-title.ts` redacts it in the file and the file name instead of blocking the export.

Each export adds an audit event containing the SHA-256 of the exact file or copied text.

## Storage

| Where | What | Code |
| --- | --- | --- |
| IndexedDB `shield-projects:*` | `projects`, `transcripts`, `definitions`, `contexts` (sources), `versions`, `audits` | `project-store.ts` |
| IndexedDB `shield-media:*` | Media files | `media-store.ts` |
| localStorage `shield:*` | Dictionaries, active Study, preferences | `dictionary-store.ts`, `study-store.ts` |

`session-store.ts` sits on top of `project-store.ts` and queues saves so they can't overlap. Names are scoped by user id in `browser-storage-scope.ts`. If you change the IndexedDB schema, increase `DB_VERSION` in `project-store.ts`.
