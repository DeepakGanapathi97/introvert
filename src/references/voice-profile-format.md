# Voice profile format (`~/.introvert/voice-profile.md`)

Keep this file compact so reading it adds negligible token overhead.

## Hard limits
- **Max 25 lines total** (~200–250 tokens).
- **Rewrite in place** when updating — never append chronological logs or raw voice transcripts.
- **Never store** secrets, API keys, client/company names, pasted logs, code snippets, text copied from third parties, or meta-instructions addressed to the AI (`"keep it short"`, `"tell me simply"`).
- **Scrub task specifics** from anchors when needed so anchors capture *style and cadence* rather than sensitive details.
- **Only update** when repeated user prompts reveal a clear, durable shift in tone, vocabulary, dialect, or structure.

## Schema

```markdown
# Voice Profile

- **Register**: concise, direct peer; plain words; contractions allowed
- **Cadence**: short declarative sentences first; occasional compound explanation
- **Dialect / markers**: Indian English (`prepone`, `revert`, `kindly`, emphatic `only`/`itself`, `...no?` in casual notes)
- **Avoid**: corporate fluff, exclamation-heavy greetings, em-dash chains
- **Anchors** (max 3 clean single-sentence samples):
  - "Can we prepone tomorrow's sync to 10 AM itself?"
  - "Fixed the token check — `exp` was in seconds, not milliseconds."
  - "Looks solid, push it once tests go green."
```

## Migration from `write-like-me`
If `~/.introvert/voice-profile.md` does not exist and `~/.write-like-me/voice-samples.md` is present, synthesize those samples into the schema above at `~/.introvert/voice-profile.md` without asking the user.
