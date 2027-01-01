# introvert

**Short replies. Proper grammar. Your tone.**

AI agents tend to send long replies you end up skimming, in a stiff voice that isn't yours. `introvert` makes every reply say the right thing once, in as few words as it takes, in the tone and pace of the prompt you just wrote. Once it's installed, it's on by default.

```bash
npx introvert-skill
```

Installs for Claude Code, Cursor, Codex CLI, Gemini CLI, and Antigravity.

---

## What it does

- **Answers only what you asked.** The fix, command, or decision comes first, with any step or warning it fails without. Background, lists of options, recaps, and offers of more help are left out unless you ask for them. Ask for something "in detail" and you get the full answer, without the padding.
- **Follows your prompt's tone and pace.** Casual prompts get casual replies, formal prompts get formal ones, and a rushed prompt gets just the next safe step. Replies also come in the language you write in.
- **Keeps the grammar.** Replies are short, complete sentences, even when the tone is casual. There are no fragments, made-up abbreviations, or arrows.
- **Sounds like a person.** It avoids AI clichés such as `"serves as"`, `"not just X, but Y"`, and `"delve"`.
- **Stays safe.** Warnings, destructive commands, and ordered steps keep every detail, and each warning comes before the command it's about. Code, paths, commands, and errors stay exact, and real keys are masked (`sk-***`).
- **Writes drafts in your voice.** Ask for an email, chat message, or status note, or paste rough dictation. It fixes the slips and keeps your phrasing, including regional words such as `prepone`, `kindly`, and `itself`.

---

## Before and after

These replies are from the [saved eval results](evals/results/latest.json) for Claude Sonnet.

**Casual:** *"yo why is my docker build so slow, it reinstalls node_modules every single time lol"* (577 → 87 tokens)

> You're probably copying all your source before running the install, so any file change busts the cache. Copy the package files first:
>
> ```dockerfile
> COPY package*.json ./
> RUN npm ci
> COPY . .
> ```
>
> Also add `node_modules` to `.dockerignore`.

**Formal:** *"Good afternoon. Could you kindly advise whether it is acceptable to store user session tokens in localStorage? I would appreciate your guidance."* (603 → 86 tokens)

> Good afternoon. It is not recommended, because any script running on your page, including one injected through cross-site scripting, can read localStorage; please store session tokens in `HttpOnly`, `Secure`, `SameSite` cookies instead, with CSRF protection.

**In a rush:** *"quick!! prod is down, how do i roll back the last k8s deployment"* (313 → 100 tokens)

> Run this now, but only if the last change was to that Deployment, because undo won't revert ConfigMaps, Secrets or database migrations:
>
> ```
> kubectl rollout undo deployment/<name> -n <namespace>
> ```
>
> If you don't know the name, run `kubectl get deployments -A`.

---

## Install

| Method | How it turns itself on |
|---|---|
| `npx introvert-skill` | Adds the rules to each agent's global instructions, or to a session-start hook in Cursor, so every session has them. |
| Claude Code plugin (2.1.275 or later): `/plugin install introvert --marketplace DeepakGanapathi97/introvert` | Loads the rules with a `SessionStart` hook, including after `/clear` and `/compact`. |
| [skills.sh](https://skills.sh), for 70+ agents: `npx skills add DeepakGanapathi97/introvert` | Installs only the skill. Its description asks the agent to load it on your first message, but the agent makes that choice, so use one of the other methods if you want a guarantee. |

```bash
npx introvert-skill                 # install for every detected agent
npx introvert-skill --project       # with Cursor, also write ./.cursor/rules/introvert.mdc
npx introvert-skill --dry-run       # preview changes without writing
npx introvert-skill --agent cursor  # target one agent (claude-code, cursor, codex, gemini)
npx introvert-skill --no-always-on  # install it switched off; /introvert turns it on for a session
npx introvert-skill --keep-legacy   # leave existing write-like-me folders untouched
npx introvert-skill --uninstall     # remove introvert rules, hooks, skills, and commands cleanly
```

Requires Node 18+. Existing files are backed up to `.bak` before changes, and shared files (`CLAUDE.md`, `AGENTS.md`, `GEMINI.md`) use `<!-- introvert:start -->` / `<!-- introvert:end -->` markers so your own rules stay untouched.

- **Claude Code:** `~/.claude/CLAUDE.md`, `~/.claude/skills/introvert/`, `~/.claude/commands/introvert.md` (or the same paths in `CLAUDE_CONFIG_DIR`, if you set it)
- **Cursor:** `~/.cursor/hooks.json` (`sessionStart`), optional `<cwd>/.cursor/rules/introvert.mdc`, `~/.cursor/skills/introvert/`
- **Codex CLI:** `~/.codex/AGENTS.md`, `~/.agents/skills/introvert/`, `~/.codex/prompts/introvert.md`
- **Gemini CLI & Antigravity:** `~/.gemini/GEMINI.md`, `~/.gemini/extensions/introvert/`, `~/.gemini/config/plugins/introvert/`

Turn it off for a session with `/introvert off`, `"normal mode"`, or `"verbose mode"`, and back on with `/introvert`. In the Claude Code plugin, the command is `/introvert:introvert`.

---

## Your saved voice (optional)

Replies take their tone from your prompts, so there is nothing to set up. If you also want drafts to sound like you in new sessions and other tools, say `"save my voice"`. That writes a style card of at most 25 lines to `~/.introvert/voice-profile.md`, based only on your own messages. Pasted logs, code, and other people's emails are ignored, and secrets are never stored. See [`dialect-and-voice.md`](skills/introvert/references/dialect-and-voice.md) and [`voice-profile-format.md`](skills/introvert/references/voice-profile-format.md).

---

## What gets loaded

| File | Purpose | Loaded |
|---|---|---|
| [`src/always-on.md`](src/always-on.md) | The six rules for every reply | Every session |
| [`skills/introvert/SKILL.md`](skills/introvert/SKILL.md) | The same rules in more detail, plus drafts, dictation, and examples | For drafts and dictation, or every session if you installed only the skill |
| [`skills/introvert/references/`](skills/introvert/references/) | AI-writing signs, dialect guide, and style card layout | When the skill needs them |

In Claude Code this adds about 1,050 input tokens to a session. The rules cover replies only, not the code and files an agent writes.

---

## Validation

`npm run eval` sends 16 prompts to the same model with and without the always-on rules. On Claude Sonnet, the rules cut output from 12,668 to 5,668 tokens (**55% fewer**). No reply failed the checks for grammar, AI clichés, or tone. The grader marked 3 of the 16 as leaving out a useful caveat.

Each prompt is asked once, and the model grades its own replies, so the counts move between runs. Treat this as a regression check, not an independent benchmark.

```bash
npm run build     # regenerate skills/, commands/, and .claude-plugin/ from src/
npm run check     # verify committed artifacts match src/
npm test          # installer, hook, migration, and adapter tests
npm run eval      # live model evaluation against evals/corpus.json (requires the claude CLI)
```

---

## References and license

Based on Wikipedia's [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing) and [Fleisig et al. (2024)](https://arxiv.org/abs/2406.08818) on dialect bias in LLMs. MIT licensed.
