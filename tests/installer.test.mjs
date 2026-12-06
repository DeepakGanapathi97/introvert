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
function runInstaller (args, home, cwd = root) {
  return execFileSync('node', [join(root, 'bin', 'install.js'), ...args], {
    cwd,
    env: { ...process.env, HOME: home },
    encoding: 'utf8'
  })
}

function scratchHome (agentDirs = [], prefix = 'introvert-test-') {
  const home = mkdtempSync(join(tmpdir(), prefix))
  for (const dir of agentDirs) mkdirSync(join(home, dir), { recursive: true })
  return home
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
  assert.match(hooks.hooks.sessionStart[1].command, /introvert\/hooks\/session-start\.js" --cursor/)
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
  rmSync(home, { recursive: true, force: true })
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
  const normalize = (s) => s.replace(/\s+/g, ' ').trim()
  assert.ok(normalize(written).includes(normalize(meta.description)))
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
