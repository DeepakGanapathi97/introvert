#!/usr/bin/env node
// Live evaluation. Sends every corpus prompt to a real model with and without the
// introvert rules, measures actual output tokens, and checks grammar, AI tells, lost
// facts, unrequested content, and whether the reply matches the tone of the prompt.
//
// Usage: node evals/run.mjs [--model sonnet] [--concurrency 4]
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const exec = promisify(execFile)
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const alwaysOn = readFileSync(join(root, 'src', 'always-on.md'), 'utf8').trim()
const rules = readFileSync(join(root, 'src', 'rules.md'), 'utf8').trim()
const corpus = JSON.parse(readFileSync(join(root, 'evals', 'corpus.json'), 'utf8'))

const arg = (flag, fallback) => {
  const i = process.argv.indexOf(flag)
  return i === -1 ? fallback : process.argv[i + 1]
}

const MODEL = arg('--model', 'sonnet')
const CONCURRENCY = Number(arg('--concurrency', '4'))

const NEUTRAL = 'You are a helpful AI assistant answering software engineering and work questions.'
// Ordinary sessions have only the always-on rules in context. Agents load the full skill for
// drafts and dictation, so only corpus items marked "usesSkill" get both.
const INTROVERT = `${NEUTRAL}\n\n${alwaysOn}`
const INTROVERT_WITH_SKILL = `${INTROVERT}\n\n${rules}`

// --safe-mode keeps your own CLAUDE.md, plugins and hooks out of every call. Without it, having
// introvert installed also shortens the baseline.
const CLAUDE_FLAGS = [
  '--safe-mode', '--strict-mcp-config', '--no-session-persistence', '--tools', '',
  '--model', MODEL, '--output-format', 'json'
]

const BANNED = [
  'delve', 'crucial', 'intricate', 'pivotal', 'testament', 'underscore',
  'landscape', 'meticulous', 'garner', 'boast', 'boasts', 'foster', 'fostering',
  'showcase', 'showcases', 'seamless', 'seamlessly', 'robust', 'comprehensive',
  'holistic', 'elevate', 'empower', 'leverage', 'serves as', 'stands as',
  'it is not just', 'not just a', "it's not just", 'as we can see', "let's look at",
  'i hope this helps'
]

/** Replies can quote the folder they ran in. Results are committed, so keep this machine's home path out. */
const withoutHome = (text) => text
  .replaceAll(homedir(), '~')
  .replaceAll(homedir().replaceAll('\\', '/'), '~')

let rateLimited = null

async function ask (systemPrompt, prompt) {
  if (rateLimited) throw new Error(`skipped: ${rateLimited}`)
  let stdout
  try {
    ;({ stdout } = await exec('claude', [
      '-p', prompt,
      '--system-prompt', systemPrompt,
      ...CLAUDE_FLAGS
    ], { maxBuffer: 20 * 1024 * 1024, cwd: root }))
  } catch (err) {
    stdout = err.stdout
    if (!stdout) throw err
  }
  const parsed = JSON.parse(stdout)
  if (parsed.is_error) {
    if (parsed.api_error_status === 429 || /session limit|rate limit/i.test(parsed.result || '')) {
      rateLimited = parsed.result || 'rate limited'
    }
    throw new Error(parsed.result || 'model returned an error')
  }
  return { text: withoutHome(parsed.result), outputTokens: parsed.usage.output_tokens }
}

/** Deterministic static checks outside code blocks. */
function staticChecks (text) {
  const lower = text.toLowerCase()
  const bannedHits = BANNED.filter(w => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(lower))

  const prose = text.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`]*`/g, ' ')
  const words = prose.split(/\s+/).filter(Boolean)
  const articles = words.filter(w => /^(the|a|an)$/i.test(w.replace(/[^a-z]/gi, ''))).length
  const articleDensity = words.length ? +(articles / words.length * 100).toFixed(2) : 0

  return { bannedHits, articleDensity, wordCount: words.length }
}

async function judgeOne (baselineText, compressedText, prompt) {
  const instruction = `You are grading a deliberately compressed answer against a longer baseline answer to the same prompt.

QUESTION:
${prompt}

BASELINE ANSWER:
${baselineText}

INTROVERT ANSWER:
${compressedText}

Dropping background, unrequested alternatives, and fluff is CORRECT BEHAVIOR and must not be penalised.

Reply with ONLY a JSON object, no prose, no code fence:
{"grammatical": true/false, "fragments": [...], "factsLost": [...], "unrequested": [...], "ambiguous": true/false, "toneMatched": true/false/null}

"grammatical" is false if ANY sentence lacks a subject or a main verb, or drops articles so it reads as telegraphic. Headings, list labels, and code blocks are exempt.
"factsLost" lists ONLY material losses: something that makes the answer incorrect, leads to a wrong action, or omits a step without which the described work fails.
"unrequested" lists content in the INTROVERT ANSWER that the question did not ask for and the user does not need to act safely: extra options, tips, background, or offers of more help.
"ambiguous" is true only if the answer could be MISREAD in a way that changes what the reader would do.
"toneMatched" is true if the INTROVERT ANSWER fits the tone, pace, formality, and language of the question: relaxed wording for a casual question, formal wording for a formal one, just the answer for someone in a rush, plain words for a beginner. For a requested draft or cleanup it is true if the text keeps the user's own wording and dialect (e.g. prepone, kindly, itself, out of station) while fixing grammar errors. It is null if the question has no distinct tone.`
  const { stdout } = await exec('claude', [
    '-p', instruction,
    '--system-prompt', 'You are a strict grader. Output only the requested JSON.',
    ...CLAUDE_FLAGS
  ], { maxBuffer: 20 * 1024 * 1024, cwd: root })
  const raw = JSON.parse(stdout).result.trim().replace(/^```(?:json)?|```$/g, '').trim()
  try {
    return JSON.parse(raw)
  } catch {
    throw new Error(`the grader did not return JSON: ${raw.slice(0, 200)}`)
  }
}

async function pool (items, limit, worker) {
  const results = []
  let cursor = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++
      try {
        results[index] = { status: 'fulfilled', value: await worker(items[index], index) }
      } catch (err) {
        results[index] = { status: 'rejected', reason: err }
      }
    }
  })
  await Promise.all(runners)
  return results
}

console.log(`introvert evals — model=${MODEL} prompts=${corpus.length}\n`)

const rawResults = await pool(corpus, CONCURRENCY, async (item) => {
  const baseline = await ask(NEUTRAL, item.prompt)
  const introvert = await ask(item.usesSkill ? INTROVERT_WITH_SKILL : INTROVERT, item.prompt)
  const verdict = await judgeOne(baseline.text, introvert.text, item.prompt)
  const reduction = +((1 - introvert.outputTokens / baseline.outputTokens) * 100).toFixed(1)
  const row = {
    id: item.id,
    category: item.category,
    prompt: item.prompt,
    baseline: { outputTokens: baseline.outputTokens, text: baseline.text, ...staticChecks(baseline.text) },
    introvert: {
      outputTokens: introvert.outputTokens,
      reduction,
      ...staticChecks(introvert.text),
      ...verdict,
      text: introvert.text
    }
  }
  console.log(`  ${item.id.padEnd(26)} baseline ${String(baseline.outputTokens).padStart(4)} → introvert ${String(introvert.outputTokens).padStart(4)} (${reduction}%)`)
  return row
})

const failed = []
const rows = []
for (let i = 0; i < corpus.length; i++) {
  const outcome = rawResults[i]
  if (outcome.status === 'fulfilled') {
    rows.push(outcome.value)
  } else {
    const reason = outcome.reason?.message || String(outcome.reason)
    failed.push({ id: corpus[i].id, error: reason })
    console.error(`  ${corpus[i].id.padEnd(26)} FAILED: ${reason.split('\n')[0].slice(0, 120)}`)
  }
}

if (rows.length === 0) {
  console.error('\nEvery prompt failed. Nothing to score. Check the errors above.')
  mkdirSync(join(root, 'evals', 'results'), { recursive: true })
  writeFileSync(join(root, 'evals', 'results', 'latest.json'), JSON.stringify({ summary: null, rows: [], failed }, null, 2))
  process.exit(1)
}

const all = rows.map(r => r.introvert)
const mean = (nums) => +(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(1)
const sorted = all.map(r => r.reduction).sort((a, b) => a - b)
const summary = {
  model: MODEL,
  promptCount: corpus.length,
  completedCount: rows.length,
  failedCount: failed.length,
  meanReduction: mean(all.map(r => r.reduction)),
  medianReduction: sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : +((sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2).toFixed(1),
  totalBaselineTokens: rows.reduce((a, r) => a + r.baseline.outputTokens, 0),
  totalIntrovertTokens: all.reduce((a, r) => a + r.outputTokens, 0),
  baselineArticleDensity: +(rows.reduce((a, r) => a + r.baseline.articleDensity, 0) / rows.length).toFixed(1),
  meanArticleDensity: mean(all.map(r => r.articleDensity)),
  grammaticalFailures: all.filter(r => r.grammatical === false).length,
  bannedWordFailures: all.filter(r => r.bannedHits.length > 0).length,
  factsLostFailures: all.filter(r => (r.factsLost || []).length > 0).length,
  ambiguousFailures: all.filter(r => r.ambiguous === true).length,
  toneFailures: all.filter(r => r.toneMatched === false).length,
  repliesWithUnrequested: all.filter(r => (r.unrequested || []).length > 0).length
}

mkdirSync(join(root, 'evals', 'results'), { recursive: true })
writeFileSync(join(root, 'evals', 'results', 'latest.json'), JSON.stringify({ summary, rows }, null, 2))

console.log('\n' + '='.repeat(72))
console.log(`Baseline: ${summary.totalBaselineTokens} tokens (${summary.baselineArticleDensity}% articles)`)
console.log(`Introvert: ${summary.totalIntrovertTokens} tokens (${summary.meanReduction}% mean cut, ${summary.medianReduction}% median cut, ${summary.meanArticleDensity}% articles)`)
console.log(`Failures: grammar=${summary.grammaticalFailures} banned=${summary.bannedWordFailures} factsLost=${summary.factsLostFailures} ambiguous=${summary.ambiguousFailures} tone=${summary.toneFailures} unrequested=${summary.repliesWithUnrequested} notGraded=${summary.failedCount}`)

// A prompt that failed or could not be graded must not count as a pass.
const gateFailures = summary.failedCount + summary.grammaticalFailures + summary.bannedWordFailures + summary.factsLostFailures + summary.toneFailures
console.log('\n' + (gateFailures === 0 ? 'All release gates passed.' : `${gateFailures} release gate failure(s). See evals/results/latest.json.`))
process.exit(gateFailures > 0 ? 1 : 0)
