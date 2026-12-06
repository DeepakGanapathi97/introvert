#!/usr/bin/env node
// Emits the compact always-on introvert directive on SessionStart for
// Claude Code plugins and Cursor global hooks without duplicating active rule files.
import { existsSync, readFileSync, writeSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const isCursor = process.argv.includes('--cursor')
const here = dirname(fileURLToPath(import.meta.url))
const candidates = [
  join(here, 'always-on.md'),
  join(here, '..', 'src', 'always-on.md')
]
const alwaysOnPath = candidates.find(existsSync)
if (!alwaysOnPath) process.exit(0)

const alwaysOn = readFileSync(alwaysOnPath, 'utf8').trim()
if (!alwaysOn) process.exit(0)

if (isCursor) {
  const projectDir = process.env.CURSOR_PROJECT_DIR || process.cwd()
  if (existsSync(join(projectDir, '.cursor', 'rules', 'introvert.mdc'))) {
    process.exit(0)
  }
  try {
    writeSync(1, JSON.stringify({ additional_context: alwaysOn }))
  } catch {
    // Ignore closed stdout pipes at hook shutdown.
  }
  process.exit(0)
}

const claudeDir = process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude')
const claudeMd = join(claudeDir, 'CLAUDE.md')
if (existsSync(claudeMd)) {
  try {
    if (readFileSync(claudeMd, 'utf8').includes('<!-- introvert:start -->')) {
      process.exit(0)
    }
  } catch {
    // Proceed with fallback injection if CLAUDE.md cannot be read.
  }
}

try {
  writeSync(1, `${alwaysOn}\n`)
} catch {
  // Ignore closed stdout pipes at hook shutdown.
}
