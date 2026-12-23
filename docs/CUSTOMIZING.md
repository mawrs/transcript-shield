# Customizing Transcript Shield

This guide covers how cleanup works and where to change it: PII redaction, rules, the dictionary, file formats, storage, and branding. Every path below is relative to `src/`.

## How a transcript is processed

1. **Import.** `lib/transcript/read-transcript-text.ts` reads the file (`.docx` via `mammoth`). `parse-transcript.ts` splits it into speaker turns.
2. **Detect.** `lib/transcript/detect.ts` scans each turn for PII and dictionary matches. Everything runs locally with regular expressions — no network calls, no AI.
3. **Segment.** `build-segmented-turns.ts` turns each match into a segment the editor can toggle on or off (`pii`, `term`, `fill`, `meaning`).
4. **Review.** In the editor, people toggle redactions, apply dictionary fixes, and highlight text to mark fillers or protected meaning (`manual-cleanup.ts`).
5. **Check rules.** `static-checks.ts` evaluates the active rules against the current text.
6. **Export.** `export-guards.ts` blocks export while any hard identifier is still visible, or while a critical rule is unresolved.

## PII redaction

All patterns live in `lib/transcript/detect.ts`.

### What's detected

| Kind | Placeholder | How |
| --- | --- | --- |
| `name` | `[name]` | Two or more capitalized words (`NAME_PATTERN`) plus heuristics, see below |
| `email` | `[email]` | `EMAIL_PATTERN` |
| `phone` | `[phone]` | US/NANP formats, `PHONE_PATTERN` |
| `ssn` | `[ssn]` | `123-45-6789` |
| `tax_id` | `[tax ID]` | "TIN/EIN" followed by a number |
| `credit_card` | `[card]` | 13–19 digits that pass a Luhn check |
| `bank_account`, `account_number` | `[bank account]`, `[account number]` | Keyword ("bank account", "routing", "account number") followed by a number |
| `passport`, `drivers_license` | `[passport]`, `[driver license]` | Keyword followed by an ID |
| `date_of_birth` | `[date of birth]` | "DOB" / "date of birth" followed by a date |
| `healthcare_number`, `medical_record_number` | `[healthcare number]`, `[medical record number]` | Keyword followed by an ID |
| `ip`, `mac_address` | `[IP address]`, `[device address]` | IPv4 and MAC formats |
| `username` | `[username]` | `@handle` or "username: …" |
| `address` | `[address]` | Number, street name, and a suffix such as St/Ave/Rd, with optional unit |
| `vehicle_id` | `[vehicle identifier]` | 17-character VIN or "license plate …" |
| `precise_location` | `[precise location]` | Latitude/longitude pairs |

Most keyword-based patterns only match when the keyword is present (for example "passport number AB123456"), to avoid false positives on random numbers.

### Tuning name detection

Name detection is heuristic. Three lists in `detect.ts` control it:

- `NAME_BLOCKLIST`: capitalized phrases that are never names ("New York", "Product Design"). Add your own product, team, or place names here.
- `NAME_LEADING_WORDS`: words stripped from the front of a match, so "Hi John" redacts only "John".
- `NON_PERSON_SUFFIXES`: if a match ends with one of these ("Inc", "Bank", "University"), it's treated as an organization.

Transcript titles use the same detection when you export, but words in `TITLE_WORDS` (`export-title.ts`) are kept, so "Customer Interview" stays and "Jane Smith Interview" becomes "[name] Interview". Add your own common title words there.

Single-word names ("John") are only caught after a leading word such as "Hi" or "Thanks". People can always redact anything else by highlighting it in the editor.

### Adding a new PII type

Example: redacting employee IDs like `EMP-123456`.

1. Add the kind to `PiiKind` in `lib/transcript/types.ts`:
   ```ts
   | "employee_id"
   ```
2. In `detect.ts`, add a pattern, a placeholder, and register the kind:
   ```ts
   const EMPLOYEE_ID_PATTERN = /\bEMP-\d{6}\b/g;
   ```
   - Add `employee_id: "[employee ID]"` to `PII_PLACEHOLDERS`.
   - Add `"employee_id"` to `PII_KINDS`.
   - Add it to `HARD_PII_KINDS` if export should be blocked while it's visible.
   - Add `...spansFromRegex(content, EMPLOYEE_ID_PATTERN, "employee_id")` to `detectFromTextContent`.
3. Put it in a category in `lib/transcript/pii-categories.ts` so it shows up in the Privacy panel. Use an existing category, or add a new one (and add its id to `PiiCategoryId` in `types.ts`).
4. Add a test in `detect.test.mts` and run `npm test`.

### Hard vs. possible identifiers

Kinds in `HARD_PII_KINDS` are "hard" identifiers. They always use the fixed placeholder, and export is blocked until every one is redacted. Anything else is "possible", meaning people can replace it with their own text (for example `[participant]`).

## Rules

Rules are checks a transcript must pass before export. Manage them on the **Rules** page: global rules at `/rules`, or per study under the Study's Rules tab.

### Built-in templates

Defined in `lib/transcript/definition-templates.ts`:

| Rule | Severity | Check |
| --- | --- | --- |
| Hedges are preserved | advisory | Automatic: hedge words in the original still appear |
| Frequency language is preserved | advisory | Automatic: frequency words still appear |
| Figures stay exact | **critical** | Automatic: numbers and dates still match the original |
| Dictionary terms stay correct | advisory | Automatic: enabled dictionary terms still appear |
| Dictionary changes are reviewed | advisory | Manual: applied replacements need confirmation |
| Speaker attribution holds | advisory | Needs audio or video to verify |

Custom rules written in the UI are "freeform" and always need a manual review.

- **Severity:** `critical` rules block export until resolved (people can choose to proceed anyway). `advisory` rules only warn.
- **Scope:** global rules apply to transcripts on Home. Study rules apply to transcripts in that study. Logic is in `resolveDefinitionInheritance` (`project-models.ts`).

### Changing hedge and frequency words

Edit `HEDGE_TERMS` and `FREQUENCY_TERMS` in `lib/transcript/rule-patterns.ts`.

### Adding a new automatic rule

1. Add a kind to `DefinitionKind` in `lib/transcript/project-models.ts`.
2. Add a template to `DEFINITION_TEMPLATES` in `definition-templates.ts`.
3. Add a `case` to `evaluateDefinition` in `static-checks.ts` that returns `passed`, `failed`, `needs_review`, `requires_media`, or `not_applicable`. The existing `evaluateFigures` is a good example to copy.
4. If it isn't a text check, update `verificationModeForDefinitionKind` in `project-models.ts`.

## Dictionary

The dictionary fixes words that transcription commonly gets wrong: `heard` is what the transcript says, `term` is the correct spelling.

- **Starter entries** for new users are in `WORKSPACE_DICTIONARY` in `lib/transcript/workspace-dictionary.ts`. The array ships empty; add your own entries to seed every new user.
- **Global dictionary** (`/dictionary`) applies to Home. Each **study** has its own dictionary.
- Matching is whole-word and case-insensitive (`spansFromDictionary` in `detect.ts`).

## Sources

Studies can hold reference documents (discussion guides, glossaries) on the Sources tab. They're stored with the study and recorded with each transcript's setup snapshot. They don't change detection on their own.

## Supported file formats

`lib/transcript/file-types.ts` lists accepted extensions: `.txt`, `.vtt`, `.srt`, `.json`, `.docx`. To support another format, add the extension there and teach `read-transcript-text.ts` and `parse-transcript.ts` to read it.

## Where data is stored

Everything stays in the browser. Nothing is sent to a server.

- **IndexedDB:** `shield-projects:*` (studies, rules, sources, transcripts) and `shield-media:*` (attached media).
- **localStorage:** keys starting with `shield:` (sessions, dictionaries, preferences).

Data is scoped by the user ID in `lib/local-user.ts`. To reset, clear site data in your browser's dev tools.

## Branding

- **Logos:** `public/logo black.svg`, `public/logo icon only.svg` (navigation) and `public/logo.svg` (editor).
- **Colors and spacing:** `styles/primitives.css` (raw values) and `styles/themes.css` (semantic tokens used by components).
- **Fonts:** `app/fonts.ts` (Inter, DM Serif Text, IBM Plex Mono via `next/font/google`).
- **Page title and description:** `app/layout.tsx`.

## Testing

```bash
npm test         # unit tests for detection, rules, storage, export
npm run typecheck
npm run lint
```

Detection tests live next to the code (`lib/transcript/*.test.mts`). Add a case whenever you change a pattern.
