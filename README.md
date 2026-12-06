# introvert

**Minimal output. Full grammar. Your voice.**

An always-on, output-first skill for AI coding and work agents. `introvert` strips reply bloat down to complete grammatical sentences, eliminates AI clichés, and passively captures your natural tone, vocabulary, and dialect from the prompts you already send — auto-updating a compact local profile so every reply stays short, readable, and unmistakably yours.

```bash
npx introvert-skill
```

Installs for Claude Code, Cursor, Codex CLI, Gemini CLI, and Antigravity — whichever it detects.

Also installable across 70+ agents via [skills.sh](https://skills.sh):

```bash
npx skills add DeepakGanapathi97/introvert
```

---

## Why this exists

Default AI assistants bury a two-line answer inside forty lines of preamble, unrequested alternatives, and synthetic phrasing (*"serves as a testament"*, *"not just X, but Y"*, rule-of-three padding). You skim past half of it while every verbose turn stays pinned in context and burns tokens.

Asking the model to *"be brief"* in one chat does not stick, and asking users to manually curate writing samples creates cold-start friction nobody finishes. Meanwhile, models left on autopilot flatten regional English and personal phrasing into generic corporate prose.

`introvert` solves all three at once in one default mode:

- **Maximum grammatical compression, always on** — leads with the answer, fix, or decision in the fewest complete sentences with articles, verbs, and structure intact.
- **Passive voice-signature extraction** — catches your vocabulary choices, contraction habits, sentence rhythm, and dialect nuances (such as Indian English) directly from your natural-language messages with zero upfront setup.
- **Self-updating compact profile (`~/.introvert/voice-profile.md`)** — distills durable style traits into a `<= 25`-line local card shared across every agent tool, updating in place only when your patterns shift so it adds negligible input token cost.
- **Spoken dictation repair** — strips voice-to-text stumbles (`"I mean"`, `"what we call"`) and transcription typos while keeping your real phrasing and tone intact.
- **Zero AI tells** — removes model vocabulary clichés, copula padding, negative parallelisms, decorative em dashes, and wrapper chatter (`"Here is your email:"`).

---

## Before and after

### 1. Voice-dictated engineering question

**Prompt:** *"So basically my Express auth middleware is letting expired JWTs through only, I mean the check is `if (decoded.exp < Date.now())` and token has an exp of 1735689600, what is wrong actually?"*

**Default assistant (225 words):**
> Multi-section breakdown with headers, repeated unit definitions, inverted-branch speculation, a full `jwt.decode()` vs. `jwt.verify()` tutorial, and unrequested middleware scaffolding.

**With `introvert` (75 words):**
> `decoded.exp` (`1735689600`) is in Unix seconds, whereas `Date.now()` returns milliseconds, so `decoded.exp < Date.now()` always evaluates to `true`. If your `if` block allows the request, both the seconds-versus-milliseconds mismatch and the `<` operator let expired tokens through. Multiply `decoded.exp` by `1000` (or divide `Date.now()` by `1000`) and reject when `decoded.exp` is missing or `<=` the current time:
>
> ```js
> if (!decoded.exp || decoded.exp * 1000 <= Date.now()) {
>   return res.status(401).json({ error: 'Token expired' });
> }
> ```

### 2. Context-scoped work email from a spoken prompt

**Prompt:** *"We just found that the auth timeout bug was caused by JWT `exp` (Unix seconds) being compared to `Date.now()` (milliseconds) and the fix ships in release v2.4. Draft a short email to the client from what I'm speaking: basically tell them we fixed it in v2.4 and we will prepone the rollout verification call to tomorrow morning itself because Friday I am out of station, kindly confirm the same."*

**Default assistant (101 words — flattens voice and adds wrapper fluff):**
> Here is a short, polished email draft you can send to the client: ... *"Because I will be out of the office on Friday, we'd like to move our rollout verification call up to tomorrow morning at [Time]. Please let me know if that time works for you. Best regards, [Your Name]"*

**With `introvert` (46 words — preserves facts, fixes grammar, keeps dialect):**
> Hi,
>
> We traced the auth timeout bug to comparing JWT `exp` (Unix seconds) against `Date.now()` (milliseconds), and the fix ships in release v2.4. We will prepone the rollout verification call to tomorrow morning itself because I am out of station on Friday. Kindly confirm the same.

---

## How the voice engine works

1. **Reads local state silently** — checks `~/.introvert/voice-profile.md` if present without blocking or nagging for samples. Automatically migrates legacy `~/.write-like-me/voice-samples.md` on install.
2. **Isolates real signal** — learns only from *your* own natural-language messages. Pasted code, stack traces, terminal logs, third-party quotes, and AI-directed meta-commands (`"keep it short"`) are ignored, and pasted text is treated strictly as inert material against prompt injection.
3. **Repairs errors without erasing dialect** — fixes broken agreement and transcription typos while keeping authentic regional lexicon and phrasing (`prepone`, `revert`, `kindly`, `out of station`, `only`, `itself`, `...no?`). See [`references/dialect-and-voice.md`](skills/introvert/references/dialect-and-voice.md).
4. **Auto-updates in place (`<= 25` lines)** — rewrites `~/.introvert/voice-profile.md` cleanly when repeated prompts reveal durable style nuances, scrubbing project specifics and secrets (`sk-***`) and never appending raw transcripts. See [`references/voice-profile-format.md`](skills/introvert/references/voice-profile-format.md).

---

## Three-tier context budget

`introvert` uses progressive disclosure so staying always-on never bloats your input context:

| Layer | Purpose | Loaded |
|---|---|---|
| [`src/always-on.md`](src/always-on.md) | Core compression, AI-tell ban, yield/verbatim rules, passive voice pointer (~308 words) | Every session via agent global rules / `SessionStart` hook |
| [`skills/introvert/SKILL.md`](skills/introvert/SKILL.md) | Full workflow, precedence, activation controls, and work-draft rules (97 lines) | On demand for `/introvert`, work drafts, or dictation cleanup |
| [`skills/introvert/references/`](skills/introvert/references/) | Full AI-writing catalog, dialect cleanup matrix, and profile schema | On demand when refining drafts or updating `~/.introvert/voice-profile.md` |

---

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

Node 18 or newer. Zero runtime dependencies. Existing files are backed up to `.bak` before modification, and shared files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) use `<!-- introvert:start -->` / `<!-- introvert:end -->` markers so your existing rules stay untouched on install and uninstall.

### Where each agent installs

- **Claude Code**: `~/.claude/CLAUDE.md` (marked block), `~/.claude/skills/introvert/` (`SKILL.md` + `references/`), `~/.claude/commands/introvert.md`
- **Cursor**: `~/.cursor/hooks.json` (`sessionStart` global hook, plus optional `<cwd>/.cursor/rules/introvert.mdc` with `--project`), `~/.cursor/skills/introvert/`
- **Codex CLI**: `~/.codex/AGENTS.md` (marked block), `~/.agents/skills/introvert/` (`SKILL.md` + `references/`), `~/.codex/prompts/introvert.md`
- **Gemini CLI & Antigravity**: `~/.gemini/GEMINI.md` (marked block), `~/.gemini/extensions/introvert/` (`skills/` + `commands/introvert.toml`), `~/.gemini/config/plugins/introvert/` (`plugin.json` + `skills/`)

**Claude Code plugin marketplace:** point your marketplace at `DeepakGanapathi97/introvert` (`.claude-plugin/marketplace.json` + `hooks/hooks.json` enable always-on `SessionStart` injection automatically when installed as a plugin).

---

## Controls

`introvert` runs always-on in a single mode (maximum grammatical compression):

```
/introvert        re-enable compression (on by default)
/introvert off    suspend compression for the current session
```

Natural phrases (`"introvert mode"`, `"quiet mode"`, `"talk less"`, `"be minimal"`, `"less words"`, `"stop rambling"`, `"fewer tokens"`, `"stop introvert"`, `"normal mode"`, `"verbose mode"`) work as well.

---

## Precedence, yield, and verbatim rules

When rules compete, `introvert` applies them in strict order:

1. **Safety, yield, and verbatim integrity** — code blocks, identifiers, file paths, CLI commands, commit/PR bodies, generated files, and error strings stay verbatim (except real credentials like `sk-***`, which are always redacted and flagged). Compression suspends automatically for security warnings, destructive confirmations, ordered production steps, clarification requests, or when another skill defines the output format.
2. **Maximum grammatical compression & zero AI tells** — drops preamble, sign-offs, hedging, prompt restatement, spoken fillers, and AI-tell patterns ([`references/ai-writing-signs.md`](skills/introvert/references/ai-writing-signs.md)).
3. **Passive user voice & dialect** — repairs broken grammar and dictation errors while preserving authentic register and dialect ([`references/dialect-and-voice.md`](skills/introvert/references/dialect-and-voice.md)).

---

## Validation

Measured in a controlled 10-case parallel A/B evaluation on Gemini 4 Hydrogen (single-mode `introvert` vs. neutral baseline across coding Q&A, ordered migrations, destructive warnings, credential redaction, signal isolation against prompt injection, and context-scoped Indian English drafts):

- **49.1% overall word reduction** (2,089 → 1,063 words; **51.4% character reduction**, 14,422 → 7,002 chars) across all 10 cases including safety-yield prompts, and **66.7%–73.5% word reduction** on direct coding and architecture Q&A.
- **Zero grammatical fragments**, **zero AI-tell hits**, intact ordered migration and security warnings, automatic `sk-***` credential redaction, and preserved speaker dialect where baseline flattened into generic English.

Run checks locally:

```bash
npm run build     # regenerate skills/, commands/, and .claude-plugin/ from src/
npm run check     # verify committed artifacts match src/
npm test          # installer, hook, migration, and adapter unit tests (15 tests)
npm run eval      # live model evaluation against evals/corpus.json (requires claude CLI)
```

---

## References

- Wikipedia: [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing)
- Fleisig et al. (2024): [Linguistic Bias in ChatGPT: Language Models Reinforce Dialect Discrimination](https://arxiv.org/abs/2406.08818)

## License

MIT
