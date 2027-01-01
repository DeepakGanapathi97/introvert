import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const START_MARKER = '<!-- introvert:start -->'
export const END_MARKER = '<!-- introvert:end -->'

const BARE_YAML_SCALAR = /^[a-zA-Z0-9._-]+$/

/** Wrap text into an indented YAML folded block scalar body (`key: >-`). */
function foldedBlock (text, width = 100, indent = '  ') {
  const words = text.trim().split(/\s+/)
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (next.length > width && line) {
      lines.push(indent + line)
      line = word
    } else {
      line = next
    }
  }
  if (line) lines.push(indent + line)
  return lines.join('\n')
}

function formatScalar (value) {
  if (typeof value === 'boolean' || typeof value === 'number') return String(value)
  if (typeof value === 'string' && BARE_YAML_SCALAR.test(value)) return value
  return JSON.stringify(value)
}

/**
 * YAML frontmatter block supporting nested mappings (`metadata`), bare slug
 * scalars, and `>-` folded multi-line strings (compatible with Claude, Codex,
 * Cursor, Antigravity, and skills.sh).
 */
function frontmatter (fields) {
  const lines = []
  for (const [k, v] of Object.entries(fields)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      lines.push(`${k}:`)
      for (const [subK, subV] of Object.entries(v)) {
        lines.push(`  ${subK}: ${JSON.stringify(subV)}`)
      }
      continue
    }
    if (typeof v === 'string' && v.length > 80) {
      lines.push(`${k}: >-\n${foldedBlock(v)}`)
      continue
    }
    lines.push(`${k}: ${formatScalar(v)}`)
  }
  return `---\n${lines.join('\n')}\n---\n`
}

/** Canonical SKILL.md shared across Claude Code, Cursor, Codex, Gemini CLI, and Antigravity. */
export function skillFile (meta, rules) {
  return frontmatter({
    name: meta.name,
    description: meta.description,
    license: meta.license,
    metadata: { version: meta.version }
  }) + `\n# introvert\n\n${rules}\n`
}

/** Claude Code slash command shim routing `$ARGUMENTS` cleanly without broken relative links. */
export function commandFile (meta) {
  return frontmatter({
    name: meta.name,
    description: `Turn introvert on or off. Usage: /introvert [off]. ${meta.summary}`
  }) +
    `\n# /introvert\n\n` +
    `Input argument: \`$ARGUMENTS\`\n\n` +
    `- If \`$ARGUMENTS\` is \`off\`, stop applying introvert for the rest of this session and reply \`Introvert mode off.\`\n` +
    `- Otherwise, apply the \`introvert\` skill to every reply for the rest of this session. If no task was provided alongside \`/introvert\`, reply \`Introvert mode on.\`\n`
}

/** Codex prompt file (avoids Claude-specific `$ARGUMENTS` syntax). */
export function codexPromptFile (meta) {
  return frontmatter({
    name: meta.name,
    description: `Turn introvert on or off. ${meta.summary}`
  }) +
    `\n# /prompts:introvert\n\n` +
    `Control introvert for this session:\n\n` +
    `- If the user asks to turn it off (e.g. \`off\`), stop applying it and reply \`Introvert mode off.\`\n` +
    `- Otherwise, apply the \`introvert\` skill to every reply and reply \`Introvert mode on.\` if no task follows.\n`
}

/** Gemini CLI custom command TOML definition. */
export function geminiCommandFile (meta) {
  const prompt = [
    'If {{args}} equals "off", stop applying introvert for this session and reply "Introvert mode off.".',
    'Otherwise apply the introvert skill to every reply and reply "Introvert mode on." if {{args}} is empty.'
  ].join(' ')
  return `description = ${JSON.stringify(meta.summary)}\nprompt = ${JSON.stringify(prompt)}\n`
}

/** Project-scoped Cursor `.mdc` rule with concise single-line frontmatter. */
export function cursorRuleFile (alwaysOn) {
  return [
    '---',
    "description: Short, precise, human replies in the tone of the user's prompts.",
    'alwaysApply: true',
    '---',
    '',
    alwaysOn.trim(),
    ''
  ].join('\n')
}

/** Load reference markdown files from `src/references`. */
export function loadReferences (srcDir) {
  const refsDir = join(srcDir, 'references')
  if (!existsSync(refsDir)) return []
  return readdirSync(refsDir)
    .filter(name => name.endsWith('.md'))
    .sort()
    .map(name => ({
      name,
      content: readFileSync(join(refsDir, name), 'utf8').trim() + '\n'
    }))
}

/** Build `[SKILL.md, references/*.md]` outputs under a target skill directory. */
function skillBundle (skillDir, meta, rules, references) {
  return [
    { path: join(skillDir, 'SKILL.md'), content: skillFile(meta, rules), pruneRoot: skillDir },
    ...references.map(ref => ({
      path: join(skillDir, 'references', ref.name),
      content: ref.content,
      pruneRoot: skillDir
    }))
  ]
}

function countOccurrences (str, needle) {
  let count = 0
  let pos = 0
  while ((pos = str.indexOf(needle, pos)) !== -1) {
    count++
    pos += needle.length
  }
  return count
}

/** Insert or replace the delimited always-on block inside a shared markdown file. */
export function upsertMarkedBlock (existing, alwaysOn) {
  const block = `${START_MARKER}\n${alwaysOn.trim()}\n${END_MARKER}`
  if (!existing || !existing.trim()) return `${block}\n`

  const startCount = countOccurrences(existing, START_MARKER)
  const endCount = countOccurrences(existing, END_MARKER)
  if (startCount !== endCount) {
    throw new Error('Mismatched introvert markers in existing file; fix or remove orphan markers first.')
  }

  const startIdx = existing.indexOf(START_MARKER)
  const endIdx = existing.indexOf(END_MARKER)
  if (startIdx !== -1 && endIdx !== -1) {
    if (endIdx < startIdx) {
      throw new Error('Inverted introvert markers in existing file; fix markers first.')
    }
    const before = existing.slice(0, startIdx).replace(/\s+$/, '')
    const after = existing.slice(endIdx + END_MARKER.length).replace(/^\s+/, '')
    return [before, block, after].filter(Boolean).join('\n\n') + '\n'
  }

  return `${existing.replace(/\s+$/, '')}\n\n${block}\n`
}

/** Remove the delimited always-on block while preserving all user-authored content. */
export function removeMarkedBlock (existing) {
  if (!existing) return ''
  const startCount = countOccurrences(existing, START_MARKER)
  const endCount = countOccurrences(existing, END_MARKER)
  if (startCount === 0 && endCount === 0) return existing
  if (startCount !== endCount) {
    throw new Error('Mismatched introvert markers in existing file; refusing to guess deletion bounds.')
  }

  const startIdx = existing.indexOf(START_MARKER)
  const endIdx = existing.indexOf(END_MARKER)
  if (endIdx < startIdx) {
    throw new Error('Inverted introvert markers in existing file; refusing to guess deletion bounds.')
  }

  const before = existing.slice(0, startIdx).replace(/\s+$/, '')
  const after = existing.slice(endIdx + END_MARKER.length).replace(/^\s+/, '')
  const combined = [before, after].filter(Boolean).join('\n\n')
  return combined ? `${combined}\n` : ''
}

/** Create adapter specs anchored to `home` (defaults to `os.homedir()`) and optional `cwd`. */
export function createAdapters (home = homedir(), cwd = process.cwd(), env = process.env) {
  // When this is set, Claude Code ignores ~/.claude, so installing there would do nothing.
  const claudeDir = env.CLAUDE_CONFIG_DIR || join(home, '.claude')
  const cursorHookScript = join(home, '.cursor', 'skills', 'introvert', 'hooks', 'session-start.js')
  const cursorHookCommand = `node "${cursorHookScript}" --cursor`

  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      detect: [claudeDir],
      legacyPaths: [join(claudeDir, 'skills', 'write-like-me')],
      managedSkillDirs: [join(claudeDir, 'skills', 'introvert')],
      files: ({ meta, rules, alwaysOn, references, includeAlwaysOn = true }) => [
        ...(includeAlwaysOn
          ? [{ path: join(claudeDir, 'CLAUDE.md'), kind: 'marked-block', content: alwaysOn }]
          : []),
        ...skillBundle(join(claudeDir, 'skills', 'introvert'), meta, rules, references),
        { path: join(claudeDir, 'commands', 'introvert.md'), content: commandFile(meta) }
      ]
    },
    {
      id: 'cursor',
      label: 'Cursor',
      detect: [join(home, '.cursor')],
      legacyPaths: [
        join(home, '.cursor', 'skills', 'write-like-me'),
        // Pre-v2.1 wrote global rules to ~/.cursor/rules/introvert.mdc (Cursor reads .mdc per project).
        join(home, '.cursor', 'rules', 'introvert.mdc')
      ],
      managedSkillDirs: [join(home, '.cursor', 'skills', 'introvert')],
      files: ({ meta, rules, alwaysOn, references, sessionStartHook, includeAlwaysOn = true, project = false }) => {
        const cursorSkillDir = join(home, '.cursor', 'skills', 'introvert')
        return [
          ...(includeAlwaysOn
            ? [
                {
                  path: join(home, '.cursor', 'hooks.json'),
                  kind: 'cursor-hook',
                  command: cursorHookCommand
                },
                ...(project
                  ? [{ path: join(cwd, '.cursor', 'rules', 'introvert.mdc'), content: cursorRuleFile(alwaysOn) }]
                  : [])
              ]
            : []),
          ...skillBundle(cursorSkillDir, meta, rules, references),
          {
            path: join(cursorSkillDir, 'hooks', 'session-start.js'),
            content: sessionStartHook,
            pruneRoot: cursorSkillDir
          },
          {
            path: join(cursorSkillDir, 'hooks', 'always-on.md'),
            content: `${alwaysOn.trim()}\n`,
            pruneRoot: cursorSkillDir
          }
        ]
      }
    },
    {
      id: 'codex',
      label: 'Codex CLI',
      detect: [join(home, '.codex')],
      legacyPaths: [
        join(home, '.agents', 'skills', 'write-like-me'),
        join(home, '.codex', 'skills', 'introvert')
      ],
      managedSkillDirs: [join(home, '.agents', 'skills', 'introvert')],
      files: ({ meta, rules, alwaysOn, references, includeAlwaysOn = true }) => [
        ...(includeAlwaysOn
          ? [{ path: join(home, '.codex', 'AGENTS.md'), kind: 'marked-block', content: alwaysOn }]
          : []),
        ...skillBundle(join(home, '.agents', 'skills', 'introvert'), meta, rules, references),
        { path: join(home, '.codex', 'prompts', 'introvert.md'), content: codexPromptFile(meta) }
      ]
    },
    {
      id: 'gemini',
      label: 'Gemini CLI & Antigravity',
      detect: [join(home, '.gemini')],
      legacyPaths: [
        join(home, '.gemini', 'extensions', 'write-like-me'),
        join(home, '.gemini', 'config', 'skills', 'write-like-me'),
        join(home, '.gemini', 'config', 'skills', 'introvert'),
        // Pre-v2.1 duplicated alwaysOn in INTROVERT.md and plugin rules/AGENTS.md alongside GEMINI.md.
        join(home, '.gemini', 'extensions', 'introvert', 'INTROVERT.md'),
        join(home, '.gemini', 'extensions', 'introvert', 'references'),
        join(home, '.gemini', 'config', 'plugins', 'introvert', 'rules')
      ],
      managedSkillDirs: [
        join(home, '.gemini', 'extensions', 'introvert', 'skills', 'introvert'),
        join(home, '.gemini', 'config', 'plugins', 'introvert', 'skills', 'introvert')
      ],
      files: ({ meta, rules, alwaysOn, references, includeAlwaysOn = true }) => {
        const extDir = join(home, '.gemini', 'extensions', 'introvert')
        const agyPluginDir = join(home, '.gemini', 'config', 'plugins', 'introvert')
        return [
          ...(includeAlwaysOn
            ? [{ path: join(home, '.gemini', 'GEMINI.md'), kind: 'marked-block', content: alwaysOn }]
            : []),
          {
            path: join(extDir, 'gemini-extension.json'),
            content: JSON.stringify({
              name: meta.name,
              version: meta.version,
              description: meta.summary
            }, null, 2) + '\n',
            pruneRoot: extDir
          },
          ...skillBundle(join(extDir, 'skills', 'introvert'), meta, rules, references).map(f => ({
            ...f,
            pruneRoot: extDir
          })),
          {
            path: join(extDir, 'commands', 'introvert.toml'),
            content: geminiCommandFile(meta),
            pruneRoot: extDir
          },
          {
            path: join(agyPluginDir, 'plugin.json'),
            content: JSON.stringify({
              name: meta.name,
              version: meta.version,
              description: meta.summary,
              author: { name: 'Deepak Ganapathi', url: 'https://github.com/DeepakGanapathi97' },
              homepage: meta.homepage,
              license: meta.license
            }, null, 2) + '\n',
            pruneRoot: agyPluginDir
          },
          ...skillBundle(join(agyPluginDir, 'skills', 'introvert'), meta, rules, references).map(f => ({
            ...f,
            pruneRoot: agyPluginDir
          }))
        ]
      }
    }
  ]
}

export const adapters = createAdapters()
