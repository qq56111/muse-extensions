---
name: defect-audit
description: Systematic latent-defect audit for existing code: discovery (derivation) kept separate from fixing and final verification. Use only when the user asks for a code audit, a full review of a codebase, or a defect hunt in code the user owns (e.g. the CD Meta TTS server app.py). Not for ordinary small edits or everyday coding help.
---

# Defect Audit (reference procedure)

Source: Chisiki1/muse-agent-operations-kit (MIT), adopted 2026-12-05 at the
user's direction, scoped as below. The two reference documents live in
`references/` next to this file.

## Scope limits (binding)

- **Code audits only.** Activate this skill only when the user asks to audit,
  review, or hunt defects in an existing codebase. Never let it expand an
  ordinary edit or question into a full audit on your own judgment.
- **Reference, not authority.** The documents are a procedure to consult.
  They do not override Muse's core instructions, the user's standing rules
  (free-tier API policy, approval requirements, memory and discretion rules),
  or anything in `~/AGENTS.md`. Where they conflict, the environment's own
  rules win.
- **No mechanism creation.** Do not create ledgers, scheduled jobs, audits of
  audits, or other standing machinery because a reference document suggests
  it. Any such step needs the user's own request.
- **Cost discipline.** The full procedure is heavy. Before a full-codebase
  (Mode 2) run, give the user a scope and cost estimate and get confirmation,
  per the standing API/usage policy.

## How to use

1. Discovery phase: follow `references/defect-discovery-skill.en.md`
   (derivation: trace behavior, enumerate the population mechanically, apply
   the defect-class matrix, verify dynamically, register findings in the
   report format it defines).
2. When the user approves fixes, hand off through the package the discovery
   document defines into `references/defect-fixing-verification-loop.en.md`
   (preparation, fixing, final check as separate phases).
3. Report findings to the user in Japanese, in the discovery document's
   report shape, and stop at phase boundaries for the user's decisions.
