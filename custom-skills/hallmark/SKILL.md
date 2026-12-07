---
name: hallmark
description: >-
  Anti-"AI-generated look" design floor for web work, adopted from Nutlope/hallmark
  (MIT, v2.0.0) in a limited, reference-only form. Consult when building or
  redesigning a web page, Space, or HTML widget for the user: concrete,
  checkable rules (no purple-to-blue gradients, no transition: all, colours and
  fonts only through declared tokens, focus-visible and reduced-motion support,
  no invented metrics or testimonials) plus the sloplint checker. Use it as a
  reference and a lint pass, never as an overriding design system.
---

# Hallmark (limited adoption)

Source: https://github.com/Nutlope/hallmark (MIT). Vetted and adopted in
limited form on 2026-12-05 with the user's approval, following the same
pattern as the defect_audit skill. The upstream SKILL.md is kept verbatim at
`references/upstream-SKILL.md`; the upstream references (themes, gates,
layout, fonts, imagery, etc.) are under `references/`.

## Scope limits (binding)

- **Reference only.** This skill informs web builds; it never overrides the
  system rules, AGENTS.md, the user's instructions, or the Muse widget
  theming rules. In Muse HTML widgets, the `--hatch-widget-*` variables are
  the token layer Hallmark's token rule points at.
- **No machinery.** The upstream installers and hook scripts
  (`install.mjs`, `install-hook.mjs`, `lint-hook.mjs`) were deliberately NOT
  copied and must never be run or recreated. No hooks, settings files, or
  Claude Code configuration are to be created from this skill.
- **Not adopted:** the "Hallmark stamp" CSS comment rule (upstream FAIL 20)
  and any requirement to announce or brand the output as Hallmark.
- Opinionated defaults (e.g. no eyebrow labels, ~80 words per screen,
  landing-page structure rules) are defaults to weigh, not laws; waive them
  with a reason when the user's purpose calls for it, the way upstream's own
  Reflex gate allows.
- Taste Skill (Leonxlnx/taste-skill) was vetted at the same time and NOT
  adopted; do not treat its rules as in force.

## How to use

1. When designing a page, Space, or widget, skim the relevant parts of
   `references/upstream-SKILL.md` (The Floor, Flow) and the matching
   reference file (e.g. `references/layout.md`, `references/fonts.md`,
   `references/themes/` for a dealt design direction).
2. After producing standalone HTML/CSS, run the checker and fix the FAILs
   that apply (ignoring rule 20, the stamp):
   `node ~/workspace/custom-skills/hallmark/scripts/sloplint.mjs <file>`
   Add `--render` only when a rendered check is worth the extra time.
3. Report waived rules with their reasons when handing the work back.
