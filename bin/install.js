#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync, readdirSync, rmdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  createAdapters,
  loadReferences,
  upsertMarkedBlock,
  removeMarkedBlock
} from '../src/adapters/index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = join(root, 'src')
const meta = JSON.parse(readFileSync(join(srcDir, 'skill-meta.json'), 'utf8'))
const rules = readFileSync(join(srcDir, 'rules.md'), 'utf8').trim()
const alwaysOn = readFileSync(join(srcDir, 'always-on.md'), 'utf8').trim()
const sessionStartHook = readFileSync(join(root, 'hooks', 'session-start.js'), 'utf8')
const references = loadReferences(srcDir)

const home = homedir()
const cwd = process.cwd()
const adapters = createAdapters(home, cwd)

const HELP = `
introvert — short, precise, human replies in the tone of your own prompts, always on

Usage:
  npx introvert-skill [options]

Options:
  --agent <id>     Install for one agent only (${adapters.map(a => a.id).join(', ')})
  --project        With Cursor, also write ./.cursor/rules/introvert.mdc in the current directory
  --no-always-on   Install skill/commands only without wiring global always-on rules
  --keep-legacy    Leave legacy write-like-me directories untouched
  --dry-run        Show what would change without modifying files
  --uninstall      Remove introvert rules, hooks, skills, and commands cleanly
  --help           Show this message
`

function parseArgs (argv) {
  const opts = {
    dryRun: false,
    uninstall: false,
    noAlwaysOn: false,
    keepLegacy: false,
    project: false,
    help: false,
    only: null
  }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') opts.dryRun = true
    else if (arg === '--uninstall') opts.uninstall = true
    else if (arg === '--no-always-on') opts.noAlwaysOn = true
    else if (arg === '--keep-legacy') opts.keepLegacy = true
    else if (arg === '--project') opts.project = true
    else if (arg === '--help' || arg === '-h') opts.help = true
    else if (arg === '--agent') {
      const next = argv[++i]
      if (!next || next.startsWith('-')) {
        console.error('Missing value for --agent.')
        process.exit(1)
      }
      opts.only = next
    } else if (arg.startsWith('--agent=')) {
      const val = arg.slice('--agent='.length)
      if (!val) {
        console.error('Missing value for --agent=.')
        process.exit(1)
      }
      opts.only = val
    } else {
      console.error(`Unknown option "${arg}". Run with --help for usage.`)
      process.exit(1)
    }
  }
  return opts
}

const opts = parseArgs(process.argv.slice(2))

if (opts.help) {
  console.log(HELP.trim())
  process.exit(0)
}

if (opts.only && !adapters.some(a => a.id === opts.only)) {
  console.error(`Unknown agent "${opts.only}". Supported: ${adapters.map(a => a.id).join(', ')}`)
  process.exit(1)
}

const targets = adapters
  .filter(a => (opts.only ? a.id === opts.only : a.detect.some(existsSync)))

if (targets.length === 0) {
  console.error(
    `No supported agents detected.\nSupported: ${adapters.map(a => a.id).join(', ')}\nForce one with --agent <id>.`
  )
  process.exit(1)
}

const SECRET_RE = /\b(sk-[a-zA-Z0-9_-]{8,}|gh[pousr]_[a-zA-Z0-9_]{12,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{20,})\b/g

function sanitizeSampleLine (line) {
  return line
    .replace(/^[-*>\s]+/, '')
    .replace(SECRET_RE, '[REDACTED]')
    .trim()
}

function migrateLegacyProfile () {
  const legacySamples = join(home, '.write-like-me', 'voice-samples.md')
  const profilePath = join(home, '.introvert', 'voice-profile.md')
  if (!existsSync(legacySamples) || existsSync(profilePath)) return

  try {
    let inFence = false
    const samples = []
    for (const raw of readFileSync(legacySamples, 'utf8').split('\n')) {
      const trimmed = raw.trim()
      if (trimmed.startsWith('```')) {
        inFence = !inFence
        continue
      }
      if (inFence || !trimmed || trimmed.startsWith('#')) continue
      const clean = sanitizeSampleLine(trimmed)
      if (clean) samples.push(clean)
      if (samples.length >= 3) break
    }
    if (samples.length === 0) return

    const content = [
      '# Voice Profile',
      '',
      '- **Register**: inferred from migrated legacy samples (refine in place as new messages arrive)',
      '- **Anchors**:',
      ...samples.map(s => `  - "${s.replace(/"/g, '\\"')}"`)
    ].join('\n') + '\n'

    if (opts.dryRun) {
      console.log(`\nVoice profile`)
      console.log(`  would migrate ${legacySamples} -> ${profilePath}`)
      return
    }

    mkdirSync(dirname(profilePath), { recursive: true })
    writeFileSync(profilePath, content)
    console.log(`\nVoice profile`)
    console.log(`  migrated     ${legacySamples} -> ${profilePath}`)
  } catch (err) {
    console.error(`  warning: skipped migrating ${legacySamples}: ${err.message}`)
  }
}

function backupAndWrite (filePath, nextContent, label) {
  const existing = existsSync(filePath) ? readFileSync(filePath, 'utf8') : null
  if (existing === nextContent) {
    console.log(`  unchanged    ${filePath}`)
    return
  }
  mkdirSync(dirname(filePath), { recursive: true })
  if (existing !== null) {
    const backup = `${filePath}.bak`
    copyFileSync(filePath, backup)
    console.log(`  backed up    ${backup}`)
  }
  writeFileSync(filePath, nextContent)
  console.log(`  ${label.padEnd(12)} ${filePath}`)
}

function writeMarkedFile (filePath, alwaysOnContent) {
  const existing = existsSync(filePath) ? readFileSync(filePath, 'utf8') : ''
  const next = upsertMarkedBlock(existing, alwaysOnContent)
  backupAndWrite(filePath, next, 'updated')
}

function removeMarkedFile (filePath) {
  if (!existsSync(filePath)) return
  const existing = readFileSync(filePath, 'utf8')
  const next = removeMarkedBlock(existing)
  if (next === existing) return

  if (opts.dryRun) {
    console.log(`would strip always-on block from  ${filePath}`)
    return
  }
  if (!next.trim()) {
    rmSync(filePath)
    if (existsSync(`${filePath}.bak`)) rmSync(`${filePath}.bak`)
    console.log(`removed  ${filePath}`)
  } else {
    writeFileSync(filePath, next)
    console.log(`updated  ${filePath} (removed always-on rule)`)
  }
}

const INTROVERT_CURSOR_HOOK = /[\\/]introvert[\\/]hooks[\\/]session-start\.js(?=["'\s]|$)/

function readHooksJson (filePath) {
  let config = {}
  try {
    config = JSON.parse(readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    if (err.code !== 'ENOENT') {
      throw new Error(`${filePath} has invalid JSON; skipping to avoid clobbering existing hooks`)
    }
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error(`${filePath} must contain a JSON object`)
  }
  if (config.hooks === undefined) config.hooks = {}
  if (!config.hooks || typeof config.hooks !== 'object' || Array.isArray(config.hooks)) {
    throw new Error(`${filePath}: "hooks" must be an object`)
  }
  return config
}

function writeCursorHook (filePath, command) {
  const config = readHooksJson(filePath)
  if (config.version === undefined) config.version = 1
  const currentList = Array.isArray(config.hooks.sessionStart) ? config.hooks.sessionStart : []
  const filtered = currentList.filter(e => !(e && typeof e.command === 'string' && INTROVERT_CURSOR_HOOK.test(e.command)))
  // A hook that overruns its limit is dropped without a warning, so leave room for a busy machine.
  const nextList = [...filtered, { command, timeout: 30 }]
  const nextConfig = { ...config, hooks: { ...config.hooks, sessionStart: nextList } }
  const nextContent = JSON.stringify(nextConfig, null, 2) + '\n'
  if (opts.dryRun) {
    console.log(`  would update  ${filePath} (sessionStart hook)`)
    return
  }
  backupAndWrite(filePath, nextContent, 'updated')
}

function removeCursorHook (filePath) {
  if (!existsSync(filePath)) return
  const config = readHooksJson(filePath)
  const list = config.hooks.sessionStart
  if (!Array.isArray(list)) return
  const kept = list.filter(e => !(e && typeof e.command === 'string' && INTROVERT_CURSOR_HOOK.test(e.command)))
  if (kept.length === list.length) return

  if (opts.dryRun) {
    console.log(`would remove introvert hook from  ${filePath}`)
    return
  }
  if (kept.length === 0) delete config.hooks.sessionStart
  else config.hooks.sessionStart = kept

  const hasOtherHooks = Object.keys(config.hooks).length > 0
  if (!hasOtherHooks && Object.keys(config).every(k => k === 'hooks' || k === 'version')) {
    rmSync(filePath)
    if (existsSync(`${filePath}.bak`)) rmSync(`${filePath}.bak`)
    console.log(`removed  ${filePath}`)
  } else {
    writeFileSync(filePath, JSON.stringify(config, null, 2) + '\n')
    console.log(`updated  ${filePath} (removed introvert hook)`)
  }
}

/** Prune empty directories within an adapter's own `pruneRoot`, never climbing past it. */
function pruneEmptyDirs (dirPath, pruneRoot) {
  if (!pruneRoot) return
  const stopParent = resolve(dirname(pruneRoot))
  let cur = resolve(dirPath)
  while (cur && cur !== stopParent && cur.startsWith(resolve(pruneRoot))) {
    try {
      if (readdirSync(cur).length > 0) break
      rmdirSync(cur)
      if (cur === resolve(pruneRoot)) break
      cur = dirname(cur)
    } catch {
      break
    }
  }
}

function pruneStaleReferences (skillDir, expectedNames) {
  const refDir = join(skillDir, 'references')
  if (!existsSync(refDir)) return
  for (const name of readdirSync(refDir)) {
    if (!expectedNames.has(name)) {
      const target = join(refDir, name)
      if (opts.dryRun) {
        console.log(`  would remove stale   ${target}`)
      } else {
        rmSync(target, { recursive: true, force: true })
        console.log(`  removed stale        ${target}`)
      }
    }
  }
}

let failures = 0

if (!opts.uninstall) {
  migrateLegacyProfile()
}

const expectedRefNames = new Set(references.map(r => r.name))

// The default description asks agents to load the skill on every reply. That is the fallback when the
// always-on rules don't reach a session, so only --no-always-on replaces it.
const skillMeta = opts.noAlwaysOn ? { ...meta, description: meta.onRequestDescription } : meta

for (const agent of targets) {
  const files = agent.files({
    meta: skillMeta,
    rules,
    alwaysOn,
    references,
    sessionStartHook,
    includeAlwaysOn: opts.uninstall ? true : !opts.noAlwaysOn,
    project: opts.project
  })

  if (opts.uninstall) {
    for (const file of files) {
      if (file.kind === 'marked-block') {
        try {
          removeMarkedFile(file.path)
        } catch (err) {
          console.error(`failed to update ${file.path}: ${err.message}`)
          failures++
        }
        continue
      }
      if (file.kind === 'cursor-hook') {
        try {
          removeCursorHook(file.path)
        } catch (err) {
          console.error(`failed to update ${file.path}: ${err.message}`)
          failures++
        }
        continue
      }
      if (!existsSync(file.path)) continue
      if (opts.dryRun) {
        console.log(`would remove  ${file.path}`)
        continue
      }
      try {
        rmSync(file.path)
        if (existsSync(`${file.path}.bak`)) rmSync(`${file.path}.bak`)
        console.log(`removed  ${file.path}`)
        pruneEmptyDirs(dirname(file.path), file.pruneRoot)
      } catch (err) {
        console.error(`failed to remove ${file.path}: ${err.message}`)
        failures++
      }
    }
    continue
  }

  console.log(`\n${agent.label}`)

  if (!opts.keepLegacy && agent.legacyPaths) {
    for (const legacyPath of agent.legacyPaths) {
      if (!existsSync(legacyPath)) continue
      if (opts.dryRun) {
        console.log(`  would remove legacy  ${legacyPath}`)
        continue
      }
      try {
        rmSync(legacyPath, { recursive: true, force: true })
        console.log(`  removed legacy       ${legacyPath}`)
      } catch (err) {
        console.error(`  failed legacy clean  ${legacyPath}: ${err.message}`)
        failures++
      }
    }
  }

  if (agent.managedSkillDirs) {
    for (const dir of agent.managedSkillDirs) {
      pruneStaleReferences(dir, expectedRefNames)
    }
  }

  for (const file of files) {
    if (file.kind === 'cursor-hook') {
      try {
        writeCursorHook(file.path, file.command)
      } catch (err) {
        console.error(`  failed       ${file.path}: ${err.message}`)
        failures++
      }
      continue
    }
    if (opts.dryRun) {
      console.log(`  ${file.kind === 'marked-block' ? 'would update' : 'would write '}  ${file.path}`)
      continue
    }
    try {
      if (file.kind === 'marked-block') {
        writeMarkedFile(file.path, file.content)
      } else {
        backupAndWrite(file.path, file.content, 'wrote')
      }
    } catch (err) {
      console.error(`  failed       ${file.path}: ${err.message}`)
      failures++
    }
  }
}

if (!opts.uninstall && !opts.dryRun && failures === 0) {
  if (opts.noAlwaysOn) {
    console.log(`\nDone. Always-on rules were skipped; run /introvert in a session to activate.`)
  } else {
    console.log(`\nDone. introvert is active by default in new sessions.`)
    console.log(`Controls: /introvert (on) | /introvert off.`)
  }
}

process.exit(failures > 0 ? 1 : 0)
