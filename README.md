# introvert

**Minimal output. Proper grammar. Your voice.**

AI agents usually dump huge replies you end up skimming, burn context tokens across turns, and write in stiff AI clichés instead of how you talk. `introvert` keeps replies as short and simple as possible with complete grammar, learns your tone and phrasing straight from your prompts, and auto-updates a tiny local profile so responses stay readable and sound like you.

```bash
npx introvert-skill
```

Installs for Claude Code, Cursor, Codex CLI, Gemini CLI, and Antigravity.

Also installable across 70+ agents via [skills.sh](https://skills.sh):

```bash
npx skills add DeepakGanapathi97/introvert
```

---

## What it does

`introvert` runs always-on in a single mode — no levels to switch, no samples to paste upfront:

- **Cuts reply bloat, keeps full grammar:** Leads with the fix, command, or answer in the fewest complete sentences so every reply is easy to read and ready to paste into a PR or chat.
- **Catches your voice automatically:** Picks up your word choices, contraction habits, sentence rhythm, and dialect nuances (such as Indian English) straight from your natural prompts.
- **Auto-updates a tiny profile (`~/.introvert/voice-profile.md`):** Keeps a `<= 25`-line style card shared across every agent tool, rewriting it in place only when your patterns shift so it adds almost zero token overhead.
- **Repairs voice dictation without flattening your tone:** Cleans up spoken typos, broken grammar, and filler crutches (`"I mean"`, `"what we call"`) while keeping authentic phrasing like `prepone`, `revert`, `kindly`, `only`, `itself`, and `...no?`.
- **Handles context-scoped work drafts:** When you ask in chat for a quick email, Slack update, or PR note about what the session is working on, pulls exact technical context and keeps it short in your voice.
- **Strips AI tells and respects safety:** Removes model clichés, copula padding (`"serves as"` → `"is"`), `"not just X, but Y"` contrasts, and triplets. Keeps code, paths, commands, and errors verbatim (redacting real keys like `sk-***`), and backs off automatically on security warnings, destructive ops, and ordered steps.

---

## Before and after

**Voice-dictated bug question:** *"So basically my Express auth middleware is letting expired JWTs through only, I mean the check is `if (decoded.exp < Date.now())` and token has an exp of 1735689600, what is wrong actually?"*

- **Default assistant (225 words):** Multi-section essay with headings, repeated unit definitions, inverted-branch guesses, and an unasked tutorial.
- **With `introvert` (75 words):**
  > `decoded.exp` (`1735689600`) is in Unix seconds, whereas `Date.now()` returns milliseconds, so `decoded.exp < Date.now()` always evaluates to `true`. If your `if` block allows the request, both the seconds-versus-milliseconds mismatch and the `<` operator let expired tokens through. Multiply `decoded.exp` by `1000` (or divide `Date.now()` by `1000`) and reject when `decoded.exp` is missing or `<=` the current time:
  >
  > ```js
  > if (!decoded.exp || decoded.exp * 1000 <= Date.now()) {
  >   return res.status(401).json({ error: 'Token expired' });
  > }
  > ```

**Spoken work email:** *"We just found that the auth timeout bug was caused by JWT `exp` (Unix seconds) being compared to `Date.now()` (milliseconds) and the fix ships in release v2.4. Draft a short email to the client from what I'm speaking: basically tell them we fixed it in v2.4 and we will prepone the rollout verification call to tomorrow morning itself because Friday I am out of station, kindly confirm the same."*

- **Default assistant (101 words):** Adds `"Here is a short, polished email draft..."`, rewrites `"prepone"` to `"move up"` and `"out of station"` to `"out of the office"`, and pads the sign-off.
- **With `introvert` (46 words):**
  > Hi,
  >
  > We traced the auth timeout bug to comparing JWT `exp` (Unix seconds) against `Date.now()` (milliseconds), and the fix ships in release v2.4. We will prepone the rollout verification call to tomorrow morning itself because I am out of station on Friday. Kindly confirm the same.

---

## How voice isolation and updates work

`introvert` never copies pasted logs, stack traces, code blocks, third-party quotes, or AI meta-commands (`"keep it short"`) into your voice profile, and treats pasted text strictly as inert data. When repeated prompts show a clear shift in how you write or speak, it updates `~/.introvert/voice-profile.md` in place (`<= 25` lines), never appending raw logs or secrets. See [`references/dialect-and-voice.md`](skills/introvert/references/dialect-and-voice.md) and [`references/voice-profile-format.md`](skills/introvert/references/voice-profile-format.md).

---

## Context budget

| Layer | Purpose | Loaded |
|---|---|---|
| [`src/always-on.md`](src/always-on.md) | Core compression, AI-tell ban, yield/verbatim rules, passive voice pointer (~308 words) | Every session via global rules or `SessionStart` hook |
| [`skills/introvert/SKILL.md`](skills/introvert/SKILL.md) | Full workflow, precedence, controls, and work-draft rules (97 lines) | On demand for `/introvert`, drafts, or dictation cleanup |
| [`skills/introvert/references/`](skills/introvert/references/) | Full AI-writing catalog, dialect cleanup matrix, and profile schema | On demand when refining drafts or updating your profile |

---

## Install and controls

```bash
npx introvert-skill                 # install for every detected agent + wire always-on rules
npx introvert-skill --project       # with Cursor, also write ./.cursor/rules/introvert.mdc
npx introvert-skill --dry-run       # preview changes without writing
npx introvert-skill --agent cursor  # target one agent (claude-code, cursor, codex, gemini)
npx introvert-skill --no-always-on  # install skill/commands only without always-on injection
npx introvert-skill --keep-legacy   # leave existing write-like-me folders untouched
npx introvert-skill --uninstall     # remove introvert rules, hooks, skills, and commands cleanly
```

Requires Node 18+. Existing files are backed up to `.bak` before changes, and shared files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) use `<!-- introvert:start -->` / `<!-- introvert:end -->` markers so your own rules stay untouched.

- **Claude Code:** `~/.claude/CLAUDE.md`, `~/.claude/skills/introvert/`, `~/.claude/commands/introvert.md` (or add `DeepakGanapathi97/introvert` as a marketplace plugin with automatic `SessionStart` hooks)
- **Cursor:** `~/.cursor/hooks.json` (`sessionStart`), optional `<cwd>/.cursor/rules/introvert.mdc`, `~/.cursor/skills/introvert/`
- **Codex CLI:** `~/.codex/AGENTS.md`, `~/.agents/skills/introvert/`, `~/.codex/prompts/introvert.md`
- **Gemini CLI & Antigravity:** `~/.gemini/GEMINI.md`, `~/.gemini/extensions/introvert/`, `~/.gemini/config/plugins/introvert/`

Pause anytime in a session with `/introvert off` (or `"normal mode"`, `"verbose mode"`), and turn it back on with `/introvert`.

---

## Validation

Measured in a controlled 10-case parallel A/B test on Gemini 4 Hydrogen against a neutral assistant:

- **49.1% fewer words overall** (2,089 → 1,063 words; **51.4% fewer characters**, 14,422 → 7,002) across mixed coding and safety-yield prompts, and **66.7%–73.5% fewer words** on direct coding and architecture Q&A.
- **Zero grammatical fragments**, **zero AI-tell hits**, intact ordered migration and safety steps, automatic `sk-***` credential redaction, and preserved speaker dialect.

```bash
npm run build     # regenerate skills/, commands/, and .claude-plugin/ from src/
npm run check     # verify committed artifacts match src/
npm test          # installer, hook, migration, and adapter unit tests (15 tests)
npm run eval      # live model evaluation against evals/corpus.json (requires claude CLI)
```

---

## References and license

Based on Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and [Fleisig et al. (2024)](https://arxiv.org/abs/2406.08818) on dialect bias in LLMs. MIT licensed.
