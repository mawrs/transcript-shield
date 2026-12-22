# Security

## Never post real transcripts

Don't put real transcripts, exports, or personal data in issues, pull requests, or screenshots. They're public, and deleting them later may not remove every copy.

Recreate the problem with invented text instead. Keep the shape and change the details: `Call Dana Reyes at 555-0142`.

If you've already posted real data, delete it, then ask [GitHub Support](https://support.github.com) to remove any cached copies.

## Missed redactions

Detection is pattern-based and will miss things, so a missed name or number is usually a bug rather than a vulnerability. Open a [public issue](https://github.com/mawrs/transcript-shield/issues) with an invented example that shows it.

## Vulnerabilities

Report these privately:

- Redacted text that can be recovered from an exported file
- An export that goes through while a detected identifier is still visible
- Transcript data leaving the browser
- A crafted file that runs code when it's imported

Use [private vulnerability reporting](https://github.com/mawrs/transcript-shield/security/advisories/new). If that page isn't available, open an issue asking for a private contact and leave out the details.

This project isn't actively maintained, so a reply or fix isn't guaranteed. Fixes only go into the latest version on `main`.

## How your data is stored

- Transcripts stay in your browser's storage. The app has no backend and doesn't send them anywhere.
- They aren't encrypted by the app. Anyone with access to your browser profile can read them, including the original text behind each redaction.
- Browser extensions with access to the page can read them too.
- Deleting site data removes everything. Exported files aren't affected.

Review every transcript yourself before sharing it.
