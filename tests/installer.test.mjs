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

/** Run the installer with HOME pointed at a scratch directory. */
function runInstaller (args, home) {
  return execFileSync('node', [join(root, 'bin', 'install.js'), ...args], {
    env: { ...process.env, HOME: home },
    encoding: 'utf8'
  })
}

function scratchHome (agentDirs = []) {
  const home = mkdtempSync(join(tmpdir(), 'introvert-test-'))
  for (const dir of agentDirs) mkdirSync(join(home, dir), { recursive: true })
  return home
}

test('installs skill, references, command, and always-on rule for Claude Code', () => {
  const home = scratchHome(['.claude'])
  runInstaller([], home)
  assert.ok(existsSync(join(home, '.claude', 'CLAUDE.md')))
  assert.ok(existsSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md')))
  for (const ref of references) {
    assert.ok(existsSync(join(home, '.claude', 'skills', 'introvert', 'references', ref.name)))
  }
  assert.ok(existsSync(join(home, '.claude', 'commands', 'introvert.md')))
  rmSync(home, { recursive: true, force: true })
})

test('installs Codex to ~/.agents/skills and ~/.codex/AGENTS.md', () => {
  const home = scratchHome(['.codex'])
  runInstaller([], home)
  assert.ok(existsSync(join(home, '.codex', 'AGENTS.md')))
  assert.ok(existsSync(join(home, '.agents', 'skills', 'introvert', 'SKILL.md')))
  assert.ok(existsSync(join(home, '.agents', 'skills', 'introvert', 'references', 'dialect-and-voice.md')))
  assert.ok(existsSync(join(home, '.codex', 'prompts', 'introvert.md')))
  rmSync(home, { recursive: true, force: true })
})

test('installs Antigravity plugin and Gemini CLI extension for .gemini', () => {
  const home = scratchHome(['.gemini'])
  runInstaller([], home)
  assert.ok(existsSync(join(home, '.gemini', 'GEMINI.md')))
  assert.ok(existsSync(join(home, '.gemini', 'extensions', 'introvert', 'gemini-extension.json')))
  assert.ok(existsSync(join(home, '.gemini', 'extensions', 'introvert', 'INTROVERT.md')))
  assert.ok(existsSync(join(home, '.gemini', 'config', 'plugins', 'introvert', 'plugin.json')))
  assert.ok(existsSync(join(home, '.gemini', 'config', 'plugins', 'introvert', 'rules', 'AGENTS.md')))
  assert.ok(existsSync(join(home, '.gemini', 'config', 'plugins', 'introvert', 'skills', 'introvert', 'SKILL.md')))
  rmSync(home, { recursive: true, force: true })
})

test('skips agents that are not installed', () => {
  const home = scratchHome(['.claude'])
  runInstaller([], home)
  assert.ok(!existsSync(join(home, '.cursor')), 'must not create config for an absent agent')
  rmSync(home, { recursive: true, force: true })
})

test('installed skill carries the canonical rules and compact always-on rule', () => {
  const home = scratchHome(['.claude'])
  runInstaller([], home)
  const written = readFileSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md'), 'utf8')
  const claudeMd = readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8')
  assert.ok(written.includes(rules), 'rules.md must reach the installed file unmodified')
  assert.ok(written.startsWith('---\n'), 'must carry YAML frontmatter')
  assert.ok(written.includes('description: >'), 'long description must use a folded block scalar')
  const normalize = (s) => s.replace(/\s+/g, ' ').trim()
  assert.ok(normalize(written).includes(normalize(meta.description)), 'folded body must contain the source text')
  assert.ok(claudeMd.includes(START_MARKER) && claudeMd.includes(END_MARKER))
  assert.ok(claudeMd.includes(alwaysOn))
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
  const afterUninstall = readFileSync(claudeMd, 'utf8')
  assert.equal(afterUninstall, '# Personal Rules\n\nAlways use pnpm.\n')
  rmSync(home, { recursive: true, force: true })
})

test('--no-always-on skips writing global always-on rules', () => {
  const home = scratchHome(['.claude', '.cursor'])
  runInstaller(['--no-always-on'], home)
  assert.ok(!existsSync(join(home, '.claude', 'CLAUDE.md')))
  assert.ok(!existsSync(join(home, '.cursor', 'rules', 'introvert.mdc')))
  assert.ok(existsSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md')))
  rmSync(home, { recursive: true, force: true })
})

test('is idempotent and leaves no churn on repeat run', () => {
  const home = scratchHome(['.claude', '.cursor'])
  runInstaller([], home)
  const firstSkill = readFileSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md'), 'utf8')
  const firstRule = readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8')
  const firstMdc = readFileSync(join(home, '.cursor', 'rules', 'introvert.mdc'), 'utf8')
  runInstaller([], home)
  assert.equal(readFileSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md'), 'utf8'), firstSkill)
  assert.equal(readFileSync(join(home, '.claude', 'CLAUDE.md'), 'utf8'), firstRule)
  assert.equal(readFileSync(join(home, '.cursor', 'rules', 'introvert.mdc'), 'utf8'), firstMdc)
  rmSync(home, { recursive: true, force: true })
})

test('backs up an existing file before overwriting it', () => {
  const home = scratchHome(['.claude'])
  const target = join(home, '.claude', 'skills', 'introvert', 'SKILL.md')
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, 'PRIOR CONTENT')
  runInstaller([], home)
  assert.equal(readFileSync(`${target}.bak`, 'utf8'), 'PRIOR CONTENT')
  assert.notEqual(readFileSync(target, 'utf8'), 'PRIOR CONTENT')
  rmSync(home, { recursive: true, force: true })
})

test('cleans legacy write-like-me installs and migrates voice-samples.md', () => {
  const home = scratchHome(['.claude', '.gemini'])
  const legacyClaude = join(home, '.claude', 'skills', 'write-like-me')
  const legacyGemini = join(home, '.gemini', 'extensions', 'write-like-me')
  const legacySamples = join(home, '.write-like-me', 'voice-samples.md')
  mkdirSync(legacyClaude, { recursive: true })
  mkdirSync(legacyGemini, { recursive: true })
  mkdirSync(dirname(legacySamples), { recursive: true })
  writeFileSync(join(legacyClaude, 'SKILL.md'), 'old')
  writeFileSync(join(legacyGemini, 'WRITE_LIKE_ME.md'), 'old')
  writeFileSync(legacySamples, 'I will revert back tomorrow itself.\nKindly confirm the same.\n')

  runInstaller([], home)

  assert.ok(!existsSync(legacyClaude))
  assert.ok(!existsSync(legacyGemini))
  const migrated = readFileSync(join(home, '.introvert', 'voice-profile.md'), 'utf8')
  assert.ok(migrated.includes('I will revert back tomorrow itself.'))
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

test('uninstall removes exactly what was installed', () => {
  const home = scratchHome(['.claude', '.gemini'])
  runInstaller([], home)
  runInstaller(['--uninstall'], home)
  assert.ok(!existsSync(join(home, '.claude', 'CLAUDE.md')))
  assert.ok(!existsSync(join(home, '.claude', 'skills', 'introvert', 'SKILL.md')))
  assert.ok(!existsSync(join(home, '.claude', 'commands', 'introvert.md')))
  assert.ok(!existsSync(join(home, '.gemini', 'config', 'plugins', 'introvert')))
  assert.ok(existsSync(join(home, '.claude')), 'must not remove the agent config directory itself')
  rmSync(home, { recursive: true, force: true })
})

test('--agent forces a target the detector would skip', () => {
  const home = scratchHome(['.cursor'])
  runInstaller(['--agent', 'cursor'], home)
  assert.ok(existsSync(join(home, '.cursor', 'rules', 'introvert.mdc')))
  assert.ok(existsSync(join(home, '.cursor', 'skills', 'introvert', 'SKILL.md')))
  rmSync(home, { recursive: true, force: true })
})

test('exits non-zero when no agent is detected', () => {
  const home = scratchHome([])
  assert.throws(() => runInstaller([], home), /Command failed/)
  rmSync(home, { recursive: true, force: true })
})

test('exits non-zero on an unknown --agent', () => {
  const home = scratchHome(['.claude'])
  assert.throws(() => runInstaller(['--agent', 'emacs'], home), /Command failed/)
  rmSync(home, { recursive: true, force: true })
})
