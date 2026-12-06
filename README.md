# introvert

**Say it once. Say it in your voice. Stop.**

An always-on, output-first skill for AI coding and work agents. Cuts output tokens at maximum grammatical compression, strips AI writing clichés, and passively matches your natural voice from the prompts you already send.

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

[Caveman](https://github.com/JuliusBrussee/caveman) cuts tokens by dropping articles, verbs, and sentence structure. That works for throwaway notes, not for code reviews, incident threads, or work emails you want to paste unedited.

Standard assistant replies have the opposite problem: long run-ups, unrequested background, cliché AI phrasing (*delve*, *crucial*, *serves as*, *not just X, but Y*), and sterile corporate tone that flattens how you actually speak.

**introvert** operates in one single mode (maximum grammatical compression, always on by default) and absorbs `write-like-me`'s voice and dialect matching:

- **Always on by default** — wires a compact always-on directive (~308 words) into your agent's global config or `SessionStart` hook so every session stays concise without blowing input tokens.
- **Output-first, complete grammar** — leads with the answer, fix, or decisive fact in the fewest complete grammatical sentences. No arbitrary sentence count cap and no multi-level mode juggling.
- **Context-scoped work drafts & dictation cleanup** — when you explicitly ask in chat for an email, Slack update, or PR note from active work context (or paste dictated speech), keeps it short, retains technical facts, fixes grammar/typos, and preserves your natural register and dialect (including Indian English markers like `prepone`, `revert`, `kindly`, `only`, `itself`, `...no?`).
- **Tiny local profile** — passively maintains a `<= 25`-line style card at `~/.introvert/voice-profile.md` (never raw transcripts, code, logs, or secrets) and automatically migrates legacy `~/.write-like-me/voice-samples.md`.
- **Zero AI tells** — strips figurative model clichés, copula padding, negative parallelisms, rule-of-three padding, and meta-narration (`"Here is your email:"`).

## Install

```bash
npx introvert-skill                 # install for every detected agent + wire always-on rules
npx introvert-skill --project       # with Cursor, also write ./.cursor/rules/introvert.mdc
npx introvert-skill --dry-run       # preview changes without writing
npx introvert-skill --agent cursor  # target one agent (claude-code, cursor, codex, gemini)
npx introvert-skill --no-always-on  # install skill/commands only without always-on injection
npx introvert-skill --keep-legacy   # leave existing write-like-me directories untouched
npx introvert-skill --uninstall     # remove introvert rules, hooks, skills, and commands cleanly
```

Node 18 or newer. Zero runtime dependencies. Existing files are backed up to `.bak` before modification, and shared files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) use `<!-- introvert:start -->` / `<!-- introvert:end -->` markers so your own rules stay untouched on install and uninstall.

### Where each agent installs

- **Claude Code**: `~/.claude/CLAUDE.md` (marked block), `~/.claude/skills/introvert/` (`SKILL.md` + `references/`), `~/.claude/commands/introvert.md`
- **Cursor**: `~/.cursor/hooks.json` (`sessionStart` global hook, plus optional `<cwd>/.cursor/rules/introvert.mdc` with `--project`), `~/.cursor/skills/introvert/`
- **Codex CLI**: `~/.codex/AGENTS.md` (marked block), `~/.agents/skills/introvert/` (`SKILL.md` + `references/`), `~/.codex/prompts/introvert.md`
- **Gemini CLI & Antigravity**: `~/.gemini/GEMINI.md` (marked block), `~/.gemini/extensions/introvert/` (`skills/` + `commands/introvert.toml`), `~/.gemini/config/plugins/introvert/` (`plugin.json` + `skills/`)

**Claude Code plugin marketplace:** point your marketplace at `DeepakGanapathi97/introvert` (`.claude-plugin/marketplace.json` + `hooks/hooks.json` enable always-on `SessionStart` injection automatically when installed as a plugin).

## Controls

`introvert` installs as always-on:

```
/introvert        re-enable maximum grammatical compression (on by default)
/introvert off    suspend compression for the current session
```

Natural phrases (`"introvert mode"`, `"quiet mode"`, `"talk less"`, `"be minimal"`, `"less words"`, `"stop rambling"`, `"fewer tokens"`, `"stop introvert"`, `"normal mode"`, `"verbose mode"`) work as well.

## Precedence, yield, and verbatim rules

When rules compete, `introvert` applies them in strict order:

1. **Safety, yield, and verbatim integrity** — code blocks, identifiers, file paths, CLI commands, commit/PR bodies, generated files, and error strings stay verbatim (except real credentials like `sk-***`, which are always redacted and flagged). Compression suspends automatically for security warnings, destructive confirmations, ordered production steps, clarification requests, or when another skill specifies the output format.
2. **Maximum grammatical compression & zero AI tells** — drops preamble, sign-offs, hedging, prompt restatement, spoken fillers (`"I mean"`, `"what we call"`), and AI-tell patterns ([`references/ai-writing-signs.md`](skills/introvert/references/ai-writing-signs.md)).
3. **Passive user voice & dialect** — repairs broken grammar and dictation errors while preserving authentic register and dialect ([`references/dialect-and-voice.md`](skills/introvert/references/dialect-and-voice.md)).

## Validation

Measured in a controlled 10-case parallel A/B test on Gemini 4 Hydrogen (single-mode `introvert` vs. neutral baseline across coding Q&A, ordered migrations, destructive warnings, credential redaction, signal isolation against prompt injection, and context-scoped Indian English drafts):

- **49.1% overall word reduction** (2,089 → 1,063 words; **51.4% character reduction**, 14,422 → 7,002 chars) across all 10 cases including safety-yield prompts, and **66.7%–73.5% word reduction** on direct coding/architecture Q&A.
- **Zero grammatical fragments**, **zero AI-tell hits**, intact ordered migration and security warnings, automatic `sk-***` credential redaction, and preserved speaker dialect (`prepone`, `out of station`, `kindly confirm the same`, `...no?`, `only`, `itself`) where baseline flattened into generic corporate English.

Run checks locally:

```bash
npm run build     # regenerate skills/, commands/, and .claude-plugin/ from src/
npm run check     # verify committed artifacts match src/
npm test          # installer, hook, migration, and adapter unit tests
npm run eval      # live model evaluation against evals/corpus.json (requires claude CLI)
```

## Credit

[caveman](https://github.com/JuliusBrussee/caveman) proved developers will trade prose style for token efficiency. `introvert` takes the grammatical side of that trade and pairs it with [Wikipedia's Signs of AI Writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and dialect-preservation research ([Fleisig et al., 2024](https://arxiv.org/abs/2406.08818)).

## License

MIT
