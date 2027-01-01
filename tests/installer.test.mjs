import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, mkdirSync, existsSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { START_MARKER, END_MARKER, loadReferences } from '../src/adapters/index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = join(root, 'src')
const meta = JSON.parse(readFileSync(join(srcDir, 'skill-meta.json'), 'utf8'))
const rules = readFileSync(join(srcDir, 'rules.md'), 'utf8').trim()
const alwaysOn = readFileSync(join(srcDir, 'always-on.md'), 'utf8').trim()
const references = loadReferences(srcDir)

/** Environment whose home folder is `home`: os.homedir() reads USERPROFILE on Windows and HOME elsewhere. */
function scratchEnv (home, extra = {}) {
  const env = { ...process.env, HOME: home, USERPROFILE: home }
  delete env.CLAUDE_CONFIG_DIR
  return { ...env, ...extra }
}

/** Run the installer with the home folder pointed at a scratch directory. */
function runInstaller (args, home, cwd = root, extraEnv = {}) {
  return execFileSync('node', [join(root, 'bin', 'install.js'), ...args], {
    cwd,
    env: scratchEnv(home, extraEnv),
    encoding: 'utf8'
  })
}

/** Run the session-start hook the way Claude Code or Cursor does and return its stdout. */
function runHook (args, home, extraEnv = {}) {
  return execFileSync('node', [join(root, 'hooks', 'session-start.js'), ...args], {
    env: scratchEnv(home, extraEnv),
    encoding: 'utf8'
  })
}

function scratchHome (agentDirs = [], prefix = 'introvert-test-') {
  const home = mkdtempSync(join(tmpdir(), prefix))
  for (const dir of agentDirs) mkdirSync(join(home, dir), { recursive: true })
  return home
}

const SKILL_DIRS = [
  '.claude/skills/introvert',
  '.cursor/skills/introvert',
  '.agents/skills/introvert',
  '.gemini/extensions/introvert/skills/introvert',
  '.gemini/config/plugins/introvert/skills/introvert'
]

/** Read the folded `description` from an installed SKILL.md. */
function skillDescription (home, dir) {
  const [, folded] = readFileSync(join(home, dir, 'SKILL.md'), 'utf8').match(/^description: >-\n((?: {2}.*\n)+)/m)
  return folded.replace(/\s+/g, ' ').trim()
}

// These tests install and uninstall. Stop before the first one if they would touch the real home folder.
{
  const home = scratchHome()
  const seen = execFileSync('node', ['-p', 'os.homedir()'], { env: scratchEnv(home), encoding: 'utf8' }).trim()
  rmSync(home, { recursive: true, force: true })
  assert.equal(seen, home, 'the scratch home is not in effect, so the tests would edit your real config')
}

test('installs skill, references, command shim, and always-on rule for Claude Code', () => {
  const home = scratchHome(['.claude'])
  runInstaller([], home)
  assert.ok(existsSync(join(home, '.claude', 'CLAUDE.md')))
  assert.ok(existsSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md')))
  for (const ref of references) {
    assert.ok(existsSync(join(home, '.claude', 'skills', 'introvert', 'references', ref.name)))
  }
  const cmd = readFileSync(join(home, '.claude', 'commands', 'introvert.md'), 'utf8')
  assert.ok(cmd.includes('$ARGUMENTS'))
  assert.ok(!cmd.includes('](references/'), 'command shim must not contain broken relative references links')
  rmSync(home, { recursive: true, force: true })
})

test('installs Cursor skill, hooks.json sessionStart hook, and optional --project rule', () => {
  const home = scratchHome(['.cursor'])
  const projectDir = scratchHome([])
  const hooksFile = join(home, '.cursor', 'hooks.json')
  writeFileSync(hooksFile, JSON.stringify({
    version: 1,
    hooks: { sessionStart: [{ command: 'node /other/hook.js', timeout: 5 }] }
  }))

  runInstaller(['--project'], home, projectDir)

  const hooks = JSON.parse(readFileSync(hooksFile, 'utf8'))
  assert.equal(hooks.hooks.sessionStart.length, 2)
  assert.equal(hooks.hooks.sessionStart[0].command, 'node /other/hook.js')
  assert.match(hooks.hooks.sessionStart[1].command, /introvert[\\/]hooks[\\/]session-start\.js" --cursor/)
  assert.ok(existsSync(join(projectDir, '.cursor', 'rules', 'introvert.mdc')))

  runInstaller(['--uninstall'], home, projectDir)
  const hooksAfter = JSON.parse(readFileSync(hooksFile, 'utf8'))
  assert.equal(hooksAfter.hooks.sessionStart.length, 1)
  assert.equal(hooksAfter.hooks.sessionStart[0].command, 'node /other/hook.js')

  rmSync(home, { recursive: true, force: true })
  rmSync(projectDir, { recursive: true, force: true })
})

test('installs Codex to ~/.agents/skills and ~/.codex/AGENTS.md without $ARGUMENTS', () => {
  const home = scratchHome(['.codex'])
  runInstaller([], home)
  assert.ok(existsSync(join(home, '.codex', 'AGENTS.md')))
  assert.ok(existsSync(join(home, '.agents', 'skills', 'introvert', 'SKILL.md')))
  assert.ok(existsSync(join(home, '.agents', 'skills', 'introvert', 'references', 'dialect-and-voice.md')))
  const prompt = readFileSync(join(home, '.codex', 'prompts', 'introvert.md'), 'utf8')
  assert.ok(!prompt.includes('$ARGUMENTS'))
  rmSync(home, { recursive: true, force: true })
})

test('installs Gemini CLI extension and Antigravity plugin with single always-on source', () => {
  const home = scratchHome(['.gemini'])
  runInstaller([], home)
  assert.ok(existsSync(join(home, '.gemini', 'GEMINI.md')))
  assert.ok(existsSync(join(home, '.gemini', 'extensions', 'introvert', 'gemini-extension.json')))
  assert.ok(existsSync(join(home, '.gemini', 'extensions', 'introvert', 'skills', 'introvert', 'SKILL.md')))
  assert.ok(existsSync(join(home, '.gemini', 'extensions', 'introvert', 'commands', 'introvert.toml')))
  assert.ok(!existsSync(join(home, '.gemini', 'extensions', 'introvert', 'INTROVERT.md')))
  assert.ok(existsSync(join(home, '.gemini', 'config', 'plugins', 'introvert', 'plugin.json')))
  assert.ok(!existsSync(join(home, '.gemini', 'config', 'plugins', 'introvert', 'rules', 'AGENTS.md')))
  assert.ok(existsSync(join(home, '.gemini', 'config', 'plugins', 'introvert', 'skills', 'introvert', 'SKILL.md')))
  rmSync(home, { recursive: true, force: true })
})

test('--no-always-on writes zero always-on hooks or rule blocks across all agents', () => {
  const home = scratchHome(['.claude', '.cursor', '.codex', '.gemini'])
  const out = runInstaller(['--no-always-on'], home)
  assert.ok(!existsSync(join(home, '.claude', 'CLAUDE.md')))
  assert.ok(!existsSync(join(home, '.cursor', 'hooks.json')))
  assert.ok(!existsSync(join(home, '.codex', 'AGENTS.md')))
  assert.ok(!existsSync(join(home, '.gemini', 'GEMINI.md')))
  assert.ok(!existsSync(join(home, '.gemini', 'extensions', 'introvert', 'INTROVERT.md')))
  assert.ok(!out.includes('(on)'))
  for (const dir of SKILL_DIRS) assert.equal(skillDescription(home, dir), meta.onRequestDescription)
  rmSync(home, { recursive: true, force: true })
})

test('asks every agent to load the skill on every reply, as a fallback for the always-on rules', () => {
  const home = scratchHome(['.claude', '.cursor', '.codex', '.gemini'])
  runInstaller([], home)
  for (const dir of SKILL_DIRS) assert.equal(skillDescription(home, dir), meta.description, dir)
  rmSync(home, { recursive: true, force: true })
})

test('installs where Claude Code reads its config when CLAUDE_CONFIG_DIR is set', () => {
  const home = scratchHome(['.claude', 'custom-config'])
  const config = join(home, 'custom-config')
  runInstaller(['--agent', 'claude-code'], home, root, { CLAUDE_CONFIG_DIR: config })
  assert.ok(readFileSync(join(config, 'CLAUDE.md'), 'utf8').includes(alwaysOn))
  assert.ok(existsSync(join(config, 'skills', 'introvert', 'SKILL.md')))
  assert.ok(!existsSync(join(home, '.claude', 'CLAUDE.md')))
  rmSync(home, { recursive: true, force: true })
})

test('session-start hook loads the rules once: not when CLAUDE.md or a Cursor project rule has them', () => {
  const home = scratchHome(['.claude'])
  const projectDir = scratchHome([join('.cursor', 'rules')])
  const cursor = { CURSOR_PROJECT_DIR: projectDir }

  assert.equal(runHook([], home).trim(), alwaysOn)
  assert.equal(JSON.parse(runHook(['--cursor'], home, cursor)).additional_context, alwaysOn)

  runInstaller([], home)
  writeFileSync(join(projectDir, '.cursor', 'rules', 'introvert.mdc'), 'rule')
  assert.equal(runHook([], home), '')
  assert.equal(runHook(['--cursor'], home, cursor), '')

  rmSync(home, { recursive: true, force: true })
  rmSync(projectDir, { recursive: true, force: true })
})

test('hooks fire for every session start and allow for a slow machine', () => {
  // Claude Code drops a hook that overruns its timeout without a warning, and the session runs without the rules.
  const [entry] = JSON.parse(readFileSync(join(root, 'hooks', 'hooks.json'), 'utf8')).hooks.SessionStart
  assert.equal(entry.matcher, undefined)
  assert.ok(entry.hooks[0].timeout >= 30)

  const home = scratchHome(['.cursor'])
  runInstaller([], home)
  const cursorHooks = JSON.parse(readFileSync(join(home, '.cursor', 'hooks.json'), 'utf8'))
  assert.ok(cursorHooks.hooks.sessionStart[0].timeout >= 30)
  rmSync(home, { recursive: true, force: true })
})

test('skill description asks to be loaded on every reply and fits the Agent Skills limit', () => {
  assert.match(meta.description, /^Use on every reply/)
  for (const text of [meta.description, meta.onRequestDescription]) assert.ok(text.length <= 1024)
})

test('always-on rules and the full skill state the same numbered rules', () => {
  const headings = (text) => [...text.matchAll(/^\d\. \*\*(.+?)\*\*/gm)].map(m => m[1])
  assert.equal(headings(alwaysOn).length, 6)
  assert.deepEqual(headings(rules), headings(alwaysOn))
})

test('eval prompts do not appear in the rules as worked examples', () => {
  const words = (text) => text.toLowerCase().match(/[a-z0-9_]+/g)
  const taught = ` ${words(`${alwaysOn} ${rules}`).join(' ')} `
  for (const { id, prompt } of JSON.parse(readFileSync(join(root, 'evals', 'corpus.json'), 'utf8'))) {
    const w = words(prompt)
    for (let i = 0; i + 6 <= w.length; i++) {
      const run = w.slice(i, i + 6).join(' ')
      assert.ok(!taught.includes(` ${run} `), `${id} overlaps the rules: "${run}"`)
    }
  }
})

test('skips agents that are not installed', () => {
  const home = scratchHome(['.claude'])
  runInstaller([], home)
  assert.ok(!existsSync(join(home, '.cursor')))
  rmSync(home, { recursive: true, force: true })
})

test('installed skill carries canonical rules, bare YAML scalars, and single-mode structure', () => {
  const home = scratchHome(['.claude'])
  runInstaller([], home)
  const written = readFileSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md'), 'utf8')
  const claudeMd = readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8')
  assert.ok(written.includes(rules))
  assert.ok(written.startsWith('---\nname: introvert\n'))
  assert.ok(written.includes('description: >-'))
  assert.ok(written.includes('license: MIT'))
  assert.ok(claudeMd.includes(START_MARKER) && claudeMd.includes(END_MARKER))
  assert.ok(claudeMd.includes(alwaysOn))
  assert.ok(!written.includes('/introvert max'))
  rmSync(home, { recursive: true, force: true })
})

test('preserves existing user rules in CLAUDE.md across install and uninstall', () => {
  const home = scratchHome(['.claude'])
  const claudeMd = join(home, '.claude', 'CLAUDE.md')
  writeFileSync(claudeMd, '# Personal Rules\n\nAlways use pnpm.\n')
  runInstaller([], home)
  const updated = readFileSync(claudeMd, 'utf8')
  assert.ok(updated.includes('Always use pnpm.'))
  assert.ok(updated.includes(START_MARKER))
  runInstaller(['--uninstall'], home)
  assert.equal(readFileSync(claudeMd, 'utf8'), '# Personal Rules\n\nAlways use pnpm.\n')
  rmSync(home, { recursive: true, force: true })
})

test('is idempotent and leaves no churn on repeat run', () => {
  const home = scratchHome(['.claude', '.cursor'])
  runInstaller([], home)
  const firstSkill = readFileSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md'), 'utf8')
  const firstRule = readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8')
  const firstHooks = readFileSync(join(home, '.cursor', 'hooks.json'), 'utf8')
  runInstaller([], home)
  assert.equal(readFileSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md'), 'utf8'), firstSkill)
  assert.equal(readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8'), firstRule)
  assert.equal(readFileSync(join(home, '.cursor', 'hooks.json'), 'utf8'), firstHooks)
  rmSync(home, { recursive: true, force: true })
})

test('backs up existing files and cleans .bak files on uninstall', () => {
  const home = scratchHome(['.claude'])
  const target = join(home, '.claude', 'skills', 'introvert', 'SKILL.md')
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, 'PRIOR CONTENT')
  runInstaller([], home)
  assert.equal(readFileSync(`${target}.bak`, 'utf8'), 'PRIOR CONTENT')
  runInstaller(['--uninstall'], home)
  assert.ok(!existsSync(`${target}.bak`))
  assert.ok(!existsSync(join(home, '.claude', 'skills', 'introvert')))
  rmSync(home, { recursive: true, force: true })
})

test('uninstall never climbs outside pruneRoot even when HOME has an introvert segment', () => {
  const base = scratchHome([])
  const home = join(base, 'introvert')
  mkdirSync(join(home, '.claude'), { recursive: true })
  runInstaller([], home)
  runInstaller(['--uninstall'], home)
  assert.ok(existsSync(join(home, '.claude')), 'must keep .claude directory intact')
  assert.ok(!existsSync(join(home, '.claude', 'skills', 'introvert')))
  rmSync(base, { recursive: true, force: true })
})

test('cleans legacy write-like-me installs and sanitizes migrated voice-samples.md', () => {
  const home = scratchHome(['.claude', '.gemini'])
  const legacyClaude = join(home, '.claude', 'skills', 'write-like-me')
  const legacySamples = join(home, '.write-like-me', 'voice-samples.md')
  mkdirSync(legacyClaude, { recursive: true })
  mkdirSync(dirname(legacySamples), { recursive: true })
  writeFileSync(join(legacyClaude, 'SKILL.md'), 'old')
  writeFileSync(legacySamples, '- I will revert back tomorrow itself.\n- Key is sk-proj-1234567890abcdef.\n')

  runInstaller([], home)

  assert.ok(!existsSync(legacyClaude))
  const migrated = readFileSync(join(home, '.introvert', 'voice-profile.md'), 'utf8')
  assert.ok(migrated.includes('I will revert back tomorrow itself.'))
  assert.ok(!migrated.includes('sk-proj-1234567890abcdef'))
  assert.ok(migrated.includes('[REDACTED]'))
  rmSync(home, { recursive: true, force: true })
})

test('dry run writes nothing', () => {
  const home = scratchHome(['.claude'])
  const out = runInstaller(['--dry-run'], home)
  assert.match(out, /would (write|update)/)
  assert.ok(!existsSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md')))
  assert.ok(!existsSync(join(home, '.claude', 'CLAUDE.md')))
  rmSync(home, { recursive: true, force: true })
})

test('--agent=cursor syntax and absent config dir force install cleanly', () => {
  const home = scratchHome([])
  runInstaller(['--agent=cursor'], home)
  assert.ok(existsSync(join(home, '.cursor', 'hooks.json')))
  assert.ok(existsSync(join(home, '.cursor', 'skills', 'introvert', 'SKILL.md')))
  rmSync(home, { recursive: true, force: true })
})

test('rejects missing --agent value, unknown flags, absent agents, and unknown agent IDs', () => {
  const home = scratchHome(['.claude'])
  assert.throws(() => runInstaller(['--agent'], home), /Command failed/)
  assert.throws(() => runInstaller(['--bogus'], home), /Command failed/)
  assert.throws(() => runInstaller(['--agent', 'emacs'], home), /Command failed/)
  const emptyHome = scratchHome([])
  assert.throws(() => runInstaller([], emptyHome), /Command failed/)
  rmSync(home, { recursive: true, force: true })
  rmSync(emptyHome, { recursive: true, force: true })
})
