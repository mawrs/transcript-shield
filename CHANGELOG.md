# Changelog

Notable changes to Transcript Shield. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [0.1.1] - 2026-12-22

### Fixed

- Titles such as "Customer Interview" no longer block Word, text, and XML exports or copying
- Names and other identifiers in a title are redacted in exported files and their file names. Before this, SRT and CSV file names included the original title.

## [0.1.0] - 2026-12-22

First tagged release. The app imports transcripts, redacts personal data, and exports clean copies, all in the browser. See the [README](./README.md) for the full feature list.

These are the changes since the source was first published on 2026-12-18.

### Added

- "Try a sample interview" button on Home
- Customization and architecture guides, a README walkthrough, and screenshots
- Dockerfile, CI workflow, and pinned Node.js version
- Security policy

### Changed

- Word export creates a real `.docx` file
- The starter dictionary is empty
- The transcript editor is typed and split into smaller files
- Upgraded to Next.js 16.5.3
- Node.js 22.6 or later is required

### Removed

- `.doc` import, which didn't work. Save old files as `.docx` first.

### Fixed

- "Hi John" now redacts only the name, not the greeting
- Titles ending in a capitalized word, such as "Team sync Tuesday", no longer block text and Word exports
- Active styles now appear on the media panel and menu buttons

### Known issues

- A title that looks like a person's name, such as "Customer Interview", blocks Word, text, and XML exports. Titles come from the file name or the first line of the transcript, so change that and import it again. Fixed in 0.1.1.

[0.1.1]: https://github.com/mawrs/transcript-shield/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/mawrs/transcript-shield/releases/tag/v0.1.0
