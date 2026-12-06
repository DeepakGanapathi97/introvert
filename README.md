# introvert

**Say it once. Say it in your voice. Stop.**

An always-on skill for AI coding agents that dynamically cuts output tokens without breaking grammar, strips AI writing tells, and adapts to your natural voice from the prompts you already send.

```bash
npx introvert-skill
```

Installs for Claude Code, Cursor, Codex CLI, Gemini CLI, and Antigravity — whichever it detects.

Also installable through [skills.sh](https://skills.sh):

```bash
npx skills add DeepakGanapathi97/introvert
```

---

## Why this exists

[Caveman](https://github.com/JuliusBrussee/caveman) cuts tokens by dropping articles, verbs, and sentence structure. That works for throwaway notes, not for code reviews, client replies, or incident threads you actually want to read and paste unedited.

Normal assistant prose has the opposite problem: long run-ups, cliché AI phrasing (*delve*, *crucial*, *serves as*, *not just X, but Y*), and sterile corporate tone that flattens how you actually speak.

**introvert v2.0** combines dynamic compression with passive voice matching (superseding `write-like-me`):

- **Always on by default** — injects a compact always-on rule block (~300 words) into your agent's global instruction file so every new session starts concise without burning input tokens.
- **Dynamic minimum length, complete grammar** — no arbitrary sentence cap. Answers scale to the fewest complete grammatical sentences that carry every necessary fact.
- **Passive voice signature & dictation cleanup** — reads your natural vocabulary, contraction habits, sentence rhythm, and dialect (including Indian English markers like `prepone`, `revert`, `kindly`, `only`, `itself`, `...no?`) directly from your prompts. Fixes broken grammar and voice-transcription typos while keeping your voice intact.
- **Tiny local profile** — maintains a distilled `<= 25`-line style card at `~/.introvert/voice-profile.md` (never raw transcripts, code, logs, or secrets) and automatically migrates legacy `~/.write-like-me/voice-samples.md`.
- **Zero AI tells** — strips model clichés, copula padding, negative parallelisms, rule-of-three padding, and meta-narration (`"Here is a draft..."`).

## Install

```bash
npx introvert-skill                 # install for every detected agent + wire always-on rules
npx introvert-skill --dry-run       # preview changes without writing
npx introvert-skill --agent cursor  # target one agent (claude-code, cursor, codex, gemini)
npx introvert-skill --no-always-on  # install skill/commands only without global always-on rules
npx introvert-skill --keep-legacy   # leave existing write-like-me folders untouched
npx introvert-skill --uninstall     # remove introvert rules, skills, and commands cleanly
```

Node 18 or newer. Zero runtime dependencies. Existing files are backed up to `.bak` before modification, and shared files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) use `<!-- introvert:start -->` / `<!-- introvert:end -->` markers so your own rules stay untouched on install and uninstall.

### Where each agent installs

- **Claude Code**: `~/.claude/CLAUDE.md` (marked block), `~/.claude/skills/introvert/` (`SKILL.md` + `references/`), `~/.claude/commands/introvert.md`
- **Cursor**: `~/.cursor/rules/introvert.mdc` (`alwaysApply: true`), `~/.cursor/skills/introvert/` (`SKILL.md` + `references/`)
- **Codex CLI**: `~/.codex/AGENTS.md` (marked block), `~/.agents/skills/introvert/` (`SKILL.md` + `references/`), `~/.codex/prompts/introvert.md`
- **Gemini CLI & Antigravity**: `~/.gemini/GEMINI.md` (marked block), `~/.gemini/extensions/introvert/`, `~/.gemini/config/plugins/introvert/` (`plugin.json`, `rules/AGENTS.md`, `skills/introvert/`)

**Claude Code plugin marketplace:** point your marketplace at `DeepakGanapathi97/introvert`.

## Controls

Because `introvert` installs as always-on, you only need commands when switching modes:

```
/introvert            restore default dynamic compression + voice matching (standard)
/introvert max        tightest grammatical floor
/introvert off        disable for the current session
```

Natural phrases (`"introvert mode"`, `"talk less"`, `"fewer tokens"`, `"write like me"`, `"sound human"`, `"stop introvert"`, `"normal mode"`) work as well.

## Precedence, yield, and verbatim rules

When rules compete, `introvert` applies them in strict order:

1. **Safety, yield, and verbatim integrity** — code blocks, identifiers, file paths, CLI commands, commit/PR bodies, and error strings stay verbatim (except real credentials like `sk-***`, which are always redacted and flagged). Compression suspends automatically for security warnings, destructive confirmations, ordered production steps, clarification requests, or when another skill specifies the output format.
2. **Dynamic compression & zero AI tells** — drops preamble, sign-offs, hedging, prompt restatement, spoken fillers (`"I mean"`, `"what we call"`), and AI-tell patterns (`references/ai-writing-signs.md`).
3. **User signature & dialect** — repairs broken grammar and dictation errors while preserving authentic register and dialect (`references/dialect-and-voice.md`).

## Validation

Measured in a controlled 10-case parallel A/B test (Gemini 4 Hydrogen, default `standard` mode vs. neutral baseline across coding Q&A, ordered migrations, destructive warnings, credential redaction, signal isolation against prompt injection, and voice-dictated Indian English drafts):

- **60.0% overall word reduction** (2,507 → 1,002 words; 62.0% character reduction) across all 10 cases including safety-yield prompts, and **67%–85% word reduction** on standard engineering Q&A and prose drafts.
- **Zero grammatical fragments**, **zero AI-tell hits**, full ordered-step and security-warning retention, automatic `sk-***` credential redaction, and preserved speaker dialect where baseline flattened it into corporate phrasing.

You can also run the automated test and Claude CLI live-eval suite locally:

```bash
npm run build     # regenerate skills/, commands/, and .claude-plugin/ from src/
npm run check     # verify committed artifacts match src/
npm test          # installer and adapter unit tests
npm run eval      # live model evaluation against evals/corpus.json (requires claude CLI)
```

## Credit

[caveman](https://github.com/JuliusBrussee/caveman) proved developers will trade prose style for token efficiency. `introvert` takes the grammatical side of that trade and pairs it with [Wikipedia's Signs of AI Writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and dialect-preservation research ([Fleisig et al., 2024](https://arxiv.org/abs/2406.08818)).

## License

MIT
