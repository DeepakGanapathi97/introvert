# Voice profile format (`~/.introvert/voice-profile.md`)

Keep this file compact so reading it adds negligible token overhead.

## Hard limits
- **Max 25 lines total** (~200–250 tokens).
- **Rewrite in place** when updating — never append chronological logs or raw voice transcripts.
- **Never store** secrets, API keys, client/company names, pasted logs, code snippets, text copied from third parties, or meta-instructions addressed to the AI (`"keep it short"`, `"tell me simply"`).
- **Scrub task specifics** from anchors when needed so anchors capture *style and cadence* rather than sensitive details.
- **Write or update it only when the user asks**, for example with `"save my voice"`.

## Schema

```markdown
# Voice Profile

- **Register**: concise, direct peer; plain words; contractions allowed
- **Cadence**: short declarative sentences first; occasional compound explanation
- **Dialect / markers**: Indian English (`prepone`, `revert`, `kindly`, emphatic `only`/`itself`, `...no?` in casual notes)
- **Avoid**: corporate fluff, exclamation-heavy greetings, em-dash chains
- **Anchors** (max 3 clean single-sentence samples):
  - "Can we prepone tomorrow's sync to 10 AM itself?"
  - "Fixed the token check: `exp` was in seconds, not milliseconds."
  - "Looks solid, push it once tests go green."
```

## Migration from `write-like-me`
The installer turns `~/.write-like-me/voice-samples.md` into a first `~/.introvert/voice-profile.md` if there isn't one yet. When the user asks to save their voice, refine that card into the schema above.
