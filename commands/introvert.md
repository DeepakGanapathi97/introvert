---
name: introvert
description: >-
  Turn introvert on or off. Usage: /introvert [off]. Keeps every reply short, precise and human, in
  the tone of the user's own prompts. Always on once installed.
---

# /introvert

Input argument: `$ARGUMENTS`

- If `$ARGUMENTS` is `off`, stop applying introvert for the rest of this session and reply `Introvert mode off.`
- Otherwise, apply the `introvert` skill to every reply for the rest of this session. If no task was provided alongside `/introvert`, reply `Introvert mode on.`
