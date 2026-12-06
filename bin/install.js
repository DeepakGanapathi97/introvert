#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync, readdirSync, rmdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join, sep } from 'node:path'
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
const references = loadReferences(srcDir)

const home = homedir()
const adapters = createAdapters(home)

const argv = process.argv.slice(2)
const has = (flag) => argv.includes(flag)
const valueOf = (flag) => {
  const i = argv.indexOf(flag)
  return i === -1 ? null : argv[i + 1]
}

const opts = {
  dryRun: has('--dry-run'),
  uninstall: has('--uninstall'),
  noAlwaysOn: has('--no-always-on'),
  keepLegacy: has('--keep-legacy'),
  help: has('--help') || has('-h'),
  only: valueOf('--agent')
}

const HELP = `
introvert — always-on token compression + passive human voice matching

Usage:
  npx introvert-skill [options]

Options:
  --agent <id>     Install for one agent only (${adapters.map(a => a.id).join(', ')})
  --no-always-on   Install skill/commands only without wiring global always-on rules
  --keep-legacy    Leave legacy write-like-me directories untouched
  --dry-run        Show what would change without modifying files
  --uninstall      Remove introvert rules, skills, and commands from detected agents
  --help           Show this message
`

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
    opts.only
      ? `Agent "${opts.only}" selected but its config directory does not exist.`
      : `No supported agents detected.\nSupported: ${adapters.map(a => a.id).join(', ')}\nForce one with --agent <id>.`
  )
  process.exit(1)
}

function migrateLegacyProfile () {
  const legacySamples = join(home, '.write-like-me', 'voice-samples.md')
  const profilePath = join(home, '.introvert', 'voice-profile.md')
  if (!existsSync(legacySamples) || existsSync(profilePath)) return

  const samples = readFileSync(legacySamples, 'utf8')
    .split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#'))
    .slice(0, 3)

  if (samples.length === 0) return

  const content = [
    '# Voice Profile',
    '',
    '- **Register**: migrated from `~/.write-like-me/voice-samples.md` (distill on next prose/voice update)',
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
}

function writeOwnedFile (filePath, content) {
  const existing = existsSync(filePath) ? readFileSync(filePath, 'utf8') : null
  if (existing === content) {
    console.log(`  unchanged    ${filePath}`)
    return
  }
  mkdirSync(dirname(filePath), { recursive: true })
  if (existing !== null) {
    const backup = `${filePath}.bak`
    copyFileSync(filePath, backup)
    console.log(`  backed up    ${backup}`)
  }
  writeFileSync(filePath, content)
  console.log(`  wrote        ${filePath}`)
}

function writeMarkedFile (filePath, alwaysOnContent) {
  const existing = existsSync(filePath) ? readFileSync(filePath, 'utf8') : ''
  const next = upsertMarkedBlock(existing, alwaysOnContent)
  if (existing === next) {
    console.log(`  unchanged    ${filePath}`)
    return
  }
  mkdirSync(dirname(filePath), { recursive: true })
  if (existsSync(filePath)) {
    const backup = `${filePath}.bak`
    copyFileSync(filePath, backup)
    console.log(`  backed up    ${backup}`)
  }
  writeFileSync(filePath, next)
  console.log(`  updated      ${filePath} (always-on rule)`)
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
    console.log(`removed  ${filePath}`)
  } else {
    writeFileSync(filePath, next)
    console.log(`updated  ${filePath} (removed always-on rule)`)
  }
}

/** Remove empty directories scoped strictly to an `introvert` directory subtree. */
function pruneEmptyIntrovertDirs (dirPath) {
  let cur = dirPath
  while (cur) {
    const base = basename(cur)
    const segments = cur.split(sep)
    if (!segments.includes('introvert')) break
    try {
      if (readdirSync(cur).length > 0) break
      rmdirSync(cur)
      const parent = dirname(cur)
      if (base === 'introvert' && !parent.split(sep).includes('introvert')) break
      cur = parent
    } catch {
      break
    }
  }
}

let failures = 0

if (!opts.uninstall) {
  migrateLegacyProfile()
}

for (const agent of targets) {
  // On uninstall, include marked always-on files even if --no-always-on was not specified.
  const files = agent.files({
    meta,
    rules,
    alwaysOn,
    references,
    includeAlwaysOn: opts.uninstall ? true : !opts.noAlwaysOn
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
      if (!existsSync(file.path)) continue
      if (opts.dryRun) {
        console.log(`would remove  ${file.path}`)
        continue
      }
      try {
        rmSync(file.path)
        console.log(`removed  ${file.path}`)
        pruneEmptyIntrovertDirs(dirname(file.path))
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

  for (const file of files) {
    if (opts.dryRun) {
      console.log(`  ${file.kind === 'marked-block' ? 'would update' : 'would write '}  ${file.path}`)
      continue
    }
    try {
      if (file.kind === 'marked-block') {
        writeMarkedFile(file.path, file.content)
      } else {
        writeOwnedFile(file.path, file.content)
      }
    } catch (err) {
      console.error(`  failed       ${file.path}: ${err.message}`)
      failures++
    }
  }
}

if (!opts.uninstall && !opts.dryRun && failures === 0) {
  if (opts.noAlwaysOn) {
    console.log(`\nDone. Start a new session and type /introvert to turn it on.`)
  } else {
    console.log(`\nDone. introvert is active by default in new sessions.`)
  }
  console.log(`Controls: /introvert standard (default) | /introvert max | /introvert off.`)
}

process.exit(failures > 0 ? 1 : 0)
