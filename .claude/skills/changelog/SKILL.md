---
name: changelog
description: >-
  Draft or rewrite CHANGELOG.md's ## [Unreleased] section from commit history before publishing a new version. Use when preparing a release or when the user asks to draft, update, or rewrite the changelog.
---

# Drafting the changelog from commit history

`CHANGELOG.md` is drafted before a release from `git log` rather than per commit. The web app's **What's new**, GitHub Release notes, and VS Code Marketplace changelog all read from it. Both Claude and non-Claude agents follow this guide.

## Workflow

1. **Find the range and read the full commit messages** (subject and body) since the last release tag (matching `package.json`'s `version`):
   ```sh
   git describe --tags --abbrev=0
   git log <last-tag>..HEAD
   ```
   The full commit messages since the last tag are the source for the draft.
2. **Read existing `## [Unreleased]`** in `CHANGELOG.md` (if any) so manual notes aren't lost unless superseded. Treat past releases as context only — do not imitate older `"It used to..."` tails or heavy bolding.
3. **Filter aggressively — cut what does not matter to a reader**:
   - Skip refactors, specs, scripts, docs, and lint/formatting changes.
   - Skip small wording/copy edits, punctuation fixes, or renamed internal identifiers unless a reader would notice (such as a renamed or removed option, setting, command, or theme id).
   - **Cut list — drop these even when user-visible:**
     - Trivial polish (minor spacing adjustments, subtle color nudges, hairline alignment tweaks).
     - Self-evident details already clear from the screen or standard behavior.
     - Internal consistency tweaks that do not change what a user can rely on or do.
     - Baseline expectations (for example, never overwriting externally modified files), unless fixing an actual data-loss bug.
4. **Group cleanly**:
   - Combine multiple commits or small fixes to the same feature into one bullet; never write one line per commit or repeat the same change under multiple hosts.
   - If a change spans more than one host (the viewer, the aui file, comparisons), put it once under `### Everywhere`.
   - Put `**Fixed:**` bullets last inside each section.
   - Cluster large sections (more than ~8–10 bullets) into nested sub-bullets or `####` subheadings so the section scans easily.
5. **Write under `## [Unreleased]`** at the top of `CHANGELOG.md` (add `## [Unreleased]` if missing):
   - Add an optional short intro or highlights paragraph before the first `### ` heading when the release benefits from one.
   - The usual part headings (`CHANGELOG_PARTS` in `packages/core/src/changelog/changelog.ts`) are a loose default, not a strict order — reorder them or add custom headings (for example, `### Licensing`) wherever the release reads best:
     - `### Everywhere`
     - `### Web app`
     - `### VS Code`
     - `### Browser extension`
     - `### Orca`
     - `### DeepSeek Harness`
     - `### Command line`
     - ``### `<arbitrary-ui>` tag``
     - `### Site`
   - Keep the maintainer's own headings in a draft.
   - Omit empty headings. Never repeat the part name inside its own bullet (`"In VS Code, …"`).
   - **Never write a version heading** — `npm run release -- <1.2.3>` turns `## [Unreleased]` into `## [1.2.3] - <date>`.
6. **Verify**:
   ```sh
   npx vitest run --project core packages/core/src/changelog/changelog.spec.ts
   ```
   (`changelog.spec.ts` checks newest-first order, newest release = `package.json` version, real dates, non-empty sections, no unclosed fences, and valid heading levels — part order is flexible, and intro paragraphs, `####` subheadings, prose, and fenced code blocks are allowed.)

## Writing style

Follow the copy rules in `AGENTS.md` ("Copy, the words themselves"): American spelling (`color`, `center`, `analyze`), exact UI labels from `en.yaml`, active voice, and no personification.

- **Write natural, flowing prose**: use one clear sentence (with a brief rationale when behavior would otherwise seem arbitrary, such as why a rule applies on read-only views or how an edge case is decided). Avoid tacked-on clipped `"It used to ..."` tails and avoid mechanically repeating `"instead of"` across bullets; weave the contrast in naturally only when it genuinely clarifies the change.
- **Never personify files, text, or controls**: "A file or a text never acts." Do not make a note, file, mask, click, or option the grammatical subject that asks, says, explains, or decides. Write _"you are asked which version to keep"_ or _"a key written twice in the file"_, not _"a file asks"_ or _"a key the file writes twice"_.
- **Do not copy `git log` phrasing**: commit subjects follow terse, noun-first rules for developers. Rewrite every entry in full, plain, reader-facing sentences rather than paraphrasing commit subjects or copying older `CHANGELOG.md` boilerplate.
- **Use structural and format terms, not guessed domains or visual cues**: do not invent domains (_"bank statement"_, _"lab export"_, _"config file"_) and do not substitute visual cues for actual traits (_"is expandable"_, not _"has an arrow"_). Keep accurate standard terms such as `boolean`, `Android string resource XML`, JSON, and CSV.
- **Restrain bolding**: bold only exact UI labels, short group titles, and `**Fixed:**` — not full clauses or emphasis.
- **Include short fenced code examples when helpful**: a short column-0 fenced snippet (such as an option, command, or input/output pair) is fine when it explains a change faster than prose.
- **Renamed or removed options**: say what to use now (detailed migration notes belong in the aui file's error message, not the changelog).
- **Bundle related polish**: _"Selection checkboxes and headers align in tables"_, not separate bullets for each pixel tweak.
