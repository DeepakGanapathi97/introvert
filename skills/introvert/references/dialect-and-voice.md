# Dialect, voice signature, and dictation cleanup

Models left on autopilot smooth regional English and personal cadence into generic mid-Atlantic corporate prose. Research on dialect bias (Fleisig et al., [Linguistic Bias in ChatGPT](https://arxiv.org/abs/2406.08818)) also shows quality drops when models stereotype or over-act a dialect. The goal is simple: **preserve real lexical and structural signature while repairing actual errors and transcription noise.**

## Decision matrix

| Signal in user's prompt | Action | Example |
|---|---|---|
| **Speech disfluencies & filler tics** | **Cut** | "like, basically what I am trying to say is, you know, I mean..." |
| **Voice-transcription homophones / typos** | **Fix** from context | "Gemini for Hydras" -> "Gemini 4 Hydrogen"; missing punctuation or run-on joins |
| **Broken grammar / agreement slips** | **Fix** | "The responses has to be still less" -> "The responses have to stay minimal" |
| **Regional lexicon** | **Keep** | `prepone`, `revert` (reply), `do the needful`, `out of station`, `pass out` (graduate), `adjust`, `kindly`, `years back`, `tension` |
| **Dialect grammar & particles** | **Keep** in work drafts & dictation cleanup | Tag questions ("...no?", "...isn't it?"); emphatic `only` / `itself` / `actually`; progressive stative verbs ("I am understanding it now"); `discuss about`; `same` as pronoun ("confirm the same") |
| **Personal register & rhythm** | **Keep** | Short punchy declarative sentences vs measured explanations; contractions vs formal tone; direct openers |
| **AI padding** | **Always cut** | `delve`, `crucial`, `testament`, `serves as`, "not just X, but Y", rule-of-three padding |

## Chat replies vs. explicit work drafts

- **In chat replies**: Match the tone and pace of the user's latest message: relaxed wording for a casual message, formal wording for a formal one, and just the answer for someone in a rush. Don't parody or over-perform their dialect.
- **In explicit work drafts & dictation cleanup**: When the user asks to draft an email, Slack note, or status update from active context, preserve all essential technical/project facts, keep the draft tight, fix spoken stumbles, and retain their regional idioms and cadence.
