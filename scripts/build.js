#!/usr/bin/env node
// Regenerates committed skill, reference, command, and plugin artifacts from src/.
// Run with --check to fail when any committed copy has drifted from src/.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { skillFile, commandFile, loadReferences } from '../src/adapters/index.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = join(root, 'src')
const meta = JSON.parse(readFileSync(join(srcDir, 'skill-meta.json'), 'utf8'))
const rules = readFileSync(join(srcDir, 'rules.md'), 'utf8').trim()
const references = loadReferences(srcDir)

const artifacts = [
  { path: join(root, 'skills', 'introvert', 'SKILL.md'), content: skillFile(meta, rules) },
  ...references.map(ref => ({
    path: join(root, 'skills', 'introvert', 'references', ref.name),
    content: ref.content
  })),
  { path: join(root, 'commands', 'introvert.md'), content: commandFile(meta) },
  {
    path: join(root, '.claude-plugin', 'plugin.json'),
    content: JSON.stringify({
      name: meta.name,
      version: meta.version,
      description: meta.summary,
      author: { name: 'Deepak Ganapathi', url: 'https://github.com/DeepakGanapathi97' },
      homepage: meta.homepage,
      license: meta.license,
      skills: ['./skills/'],
      commands: ['./commands/'],
      hooks: ['./hooks/hooks.json'],
      keywords: ['tokens', 'concise', 'efficiency', 'voice', 'writing', 'style']
    }, null, 2) + '\n'
  }
]

const check = process.argv.includes('--check')
let drifted = 0

const targetRefDir = join(root, 'skills', 'introvert', 'references')
const expectedRefs = new Set(references.map(r => r.name))
if (existsSync(targetRefDir)) {
  for (const file of readdirSync(targetRefDir)) {
    if (!expectedRefs.has(file)) {
      if (check) {
        console.error(`stale reference file: ${join(targetRefDir, file)}`)
        drifted++
      } else {
        rmSync(join(targetRefDir, file), { force: true })
        console.log(`removed stale skills/introvert/references/${file}`)
      }
    }
  }
}

for (const artifact of artifacts) {
  if (check) {
    const current = existsSync(artifact.path) ? readFileSync(artifact.path, 'utf8') : null
    if (current !== artifact.content) {
      console.error(`drifted from src/: ${artifact.path}`)
      drifted++
    }
    continue
  }
  mkdirSync(dirname(artifact.path), { recursive: true })
  writeFileSync(artifact.path, artifact.content)
  console.log(`wrote ${artifact.path.replace(root + '/', '')}`)
}

if (check) {
  if (drifted > 0) {
    console.error(`\n${drifted} artifact(s) out of date. Run: npm run build`)
    process.exit(1)
  }
  console.log('artifacts match src/')
}
