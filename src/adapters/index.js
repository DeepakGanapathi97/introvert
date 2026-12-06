import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const START_MARKER = '<!-- introvert:start -->'
export const END_MARKER = '<!-- introvert:end -->'

/** Wrap text into an indented YAML folded block scalar body (`key: >`). */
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

/**
 * YAML frontmatter block. Long values use a folded block scalar (`key: >`)
 * without quote-escaping so skills.sh and cross-agent parsers read them cleanly.
 */
function frontmatter (fields) {
  const lines = Object.entries(fields).map(([k, v]) => {
    if (typeof v === 'string' && v.length > 80) {
      return `${k}: >\n${foldedBlock(v)}`
    }
    if (typeof v === 'boolean' || typeof v === 'number') {
      return `${k}: ${v}`
    }
    return `${k}: ${JSON.stringify(v)}`
  })
  return `---\n${lines.join('\n')}\n---\n`
}

/** Canonical SKILL.md content shared by Claude Code, Cursor, Codex, and Antigravity. */
export function skillFile (meta, rules) {
  return frontmatter({
    name: meta.name,
    description: meta.description,
    license: meta.license
  }) + `\n# introvert\n\n${rules}\n`
}

/** Slash command definition for agents supporting custom slash commands. */
export function commandFile (meta, rules) {
  return frontmatter({
    name: meta.name,
    description: `Control always-on introvert mode. Usage: /introvert [standard|max|off]. ${meta.summary}`
  }) +
    `\n# /introvert\n\n` +
    `Control response compression and voice matching for the rest of this session.\n\n` +
    `- \`/introvert\` or \`/introvert standard\` — active dynamic compression with user voice matching (default)\n` +
    `- \`/introvert max\` — tightest grammatical floor\n` +
    `- \`/introvert off\` — turn off compression for this session\n\n` +
    `Rules:\n\n${rules}\n`
}

/** Cursor always-apply `.mdc` rule wrapper. */
export function cursorRuleFile (alwaysOn) {
  return frontmatter({
    description: 'Always-on dynamic response compression, zero AI tells, and passive user voice matching.',
    alwaysApply: true
  }) + `\n${alwaysOn.trim()}\n`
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
    { path: join(skillDir, 'SKILL.md'), content: skillFile(meta, rules) },
    ...references.map(ref => ({
      path: join(skillDir, 'references', ref.name),
      content: ref.content
    }))
  ]
}

/** Insert or replace the delimited always-on block inside a shared markdown file. */
export function upsertMarkedBlock (existing, alwaysOn) {
  const block = `${START_MARKER}\n${alwaysOn.trim()}\n${END_MARKER}`
  if (!existing || !existing.trim()) return `${block}\n`

  const startIdx = existing.indexOf(START_MARKER)
  const endIdx = existing.indexOf(END_MARKER)
  if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
    const before = existing.slice(0, startIdx).replace(/\s+$/, '')
    const after = existing.slice(endIdx + END_MARKER.length).replace(/^\s+/, '')
    return [before, block, after].filter(Boolean).join('\n\n') + '\n'
  }

  return `${existing.replace(/\s+$/, '')}\n\n${block}\n`
}

/** Remove the delimited always-on block while preserving all user-authored content. */
export function removeMarkedBlock (existing) {
  if (!existing) return ''
  const startIdx = existing.indexOf(START_MARKER)
  const endIdx = existing.indexOf(END_MARKER)
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) return existing

  const before = existing.slice(0, startIdx).replace(/\s+$/, '')
  const after = existing.slice(endIdx + END_MARKER.length).replace(/^\s+/, '')
  const combined = [before, after].filter(Boolean).join('\n\n')
  return combined ? `${combined}\n` : ''
}

/** Create adapter specs anchored to `home` (defaults to `os.homedir()`). */
export function createAdapters (home = homedir()) {
  return [
    {
      id: 'claude-code',
      label: 'Claude Code',
      detect: [join(home, '.claude')],
      legacyPaths: [join(home, '.claude', 'skills', 'write-like-me')],
      files: ({ meta, rules, alwaysOn, references, includeAlwaysOn = true }) => [
        ...(includeAlwaysOn
          ? [{ path: join(home, '.claude', 'CLAUDE.md'), kind: 'marked-block', content: alwaysOn }]
          : []),
        ...skillBundle(join(home, '.claude', 'skills', 'introvert'), meta, rules, references),
        { path: join(home, '.claude', 'commands', 'introvert.md'), content: commandFile(meta, rules) }
      ]
    },
    {
      id: 'cursor',
      label: 'Cursor',
      detect: [join(home, '.cursor')],
      legacyPaths: [join(home, '.cursor', 'skills', 'write-like-me')],
      files: ({ meta, rules, alwaysOn, references, includeAlwaysOn = true }) => [
        ...(includeAlwaysOn
          ? [{ path: join(home, '.cursor', 'rules', 'introvert.mdc'), content: cursorRuleFile(alwaysOn) }]
          : []),
        ...skillBundle(join(home, '.cursor', 'skills', 'introvert'), meta, rules, references)
      ]
    },
    {
      id: 'codex',
      label: 'Codex CLI',
      detect: [join(home, '.codex')],
      legacyPaths: [
        join(home, '.agents', 'skills', 'write-like-me'),
        // Pre-v2 introvert installed to ~/.codex/skills/introvert; Codex scans ~/.agents/skills.
        join(home, '.codex', 'skills', 'introvert')
      ],
      files: ({ meta, rules, alwaysOn, references, includeAlwaysOn = true }) => [
        ...(includeAlwaysOn
          ? [{ path: join(home, '.codex', 'AGENTS.md'), kind: 'marked-block', content: alwaysOn }]
          : []),
        ...skillBundle(join(home, '.agents', 'skills', 'introvert'), meta, rules, references),
        { path: join(home, '.codex', 'prompts', 'introvert.md'), content: commandFile(meta, rules) }
      ]
    },
    {
      id: 'gemini',
      label: 'Gemini CLI & Antigravity',
      detect: [join(home, '.gemini')],
      legacyPaths: [
        join(home, '.gemini', 'extensions', 'write-like-me'),
        join(home, '.gemini', 'config', 'skills', 'write-like-me'),
        // Superseded by ~/.gemini/config/plugins/introvert so skills are not duplicated.
        join(home, '.gemini', 'config', 'skills', 'introvert')
      ],
      files: ({ meta, rules, alwaysOn, references, includeAlwaysOn = true }) => {
        const extDir = join(home, '.gemini', 'extensions', 'introvert')
        const agyPluginDir = join(home, '.gemini', 'config', 'plugins', 'introvert')
        const files = [
          ...(includeAlwaysOn
            ? [{ path: join(home, '.gemini', 'GEMINI.md'), kind: 'marked-block', content: alwaysOn }]
            : []),
          {
            path: join(extDir, 'gemini-extension.json'),
            content: JSON.stringify({
              name: meta.name,
              version: meta.version,
              description: meta.summary,
              contextFileName: 'INTROVERT.md'
            }, null, 2) + '\n'
          },
          {
            path: join(extDir, 'INTROVERT.md'),
            content: `${alwaysOn.trim()}\n\nFor prose drafts, voice-profile updates, and dialect guides, read \`references/\`.\n`
          },
          ...references.map(ref => ({
            path: join(extDir, 'references', ref.name),
            content: ref.content
          })),
          {
            path: join(agyPluginDir, 'plugin.json'),
            content: JSON.stringify({
              name: meta.name,
              version: meta.version,
              description: meta.summary,
              author: { name: 'Deepak Ganapathi', url: 'https://github.com/DeepakGanapathi97' },
              homepage: meta.homepage,
              license: meta.license
            }, null, 2) + '\n'
          },
          ...(includeAlwaysOn
            ? [{ path: join(agyPluginDir, 'rules', 'AGENTS.md'), content: `${alwaysOn.trim()}\n` }]
            : []),
          ...skillBundle(join(agyPluginDir, 'skills', 'introvert'), meta, rules, references)
        ]
        return files
      }
    }
  ]
}

export const adapters = createAdapters()
