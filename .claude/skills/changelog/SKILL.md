---
name: changelog
description: >-
  Draft or rewrite CHANGELOG.md's ## [Unreleased] section from commit history before publishing a new version. Use when preparing a release or when the user asks to draft, update, or rewrite the changelog.
---

# Drafting the changelog from commit history

`CHANGELOG.md` is drafted before a release from `git log` rather than per commit. The web app's **What's new**, GitHub Release notes, and VS Code Marketplace changelog all read from it.

## Workflow

1. **Find the range** since the last release tag (matching `package.json`'s `version`):
   ```sh
   git describe --tags --abbrev=0
   git log <last-tag>..HEAD
   ```
2. **Read existing `## [Unreleased]`** in `CHANGELOG.md` (if any) so manual notes aren't lost unless superseded.
3. **Filter out non-user-facing commits**:
   - Skip refactors, specs, scripts, docs, and lint/formatting changes.
   - Skip small wording/copy edits, punctuation fixes, or consistency tweaks—_unless_ a reader would notice (e.g., `"The aui file schema was reworded to something more readable"`, or a renamed/removed option, setting, command, or theme id).
4. **Group into one line per feature or fix**:
   - Combine multiple commits or small fixes to one thing into a single line; never write one line per commit or repeat the same change under multiple hosts.
   - If a change spans more than one host (the viewer, the aui file, comparisons), put one line under `### Everywhere`.
5. **Write under `## [Unreleased]`** at the top of `CHANGELOG.md` (add `## [Unreleased]` if missing):
   - Use the usual part headings, in the `CHANGELOG_PARTS` order (`packages/core/src/changelog/changelog.ts`):
     1. `### Everywhere`
     2. `### Web app`
     3. `### VS Code`
     4. `### Browser extension`
     5. `### Command line`
     6. ``### `<arbitrary-ui>` tag``
     7. `### Site`
   - Any other part may come too, where it reads best (`### Licensing` at the top, say). Keep the maintainer's own parts in a draft.
   - Omit headings with no lines. Never name the part again inside its own bullet (`"In VS Code, …"`).
   - **Never write a version heading** — `npm run release -- <1.2.3>` turns `## [Unreleased]` into `## [1.2.3] - <date>`.
6. **Verify**:
   ```sh
   npx vitest run --project core packages/core/src/changelog/changelog.spec.ts
   ```
   (`changelog.spec.ts` checks newest-first order, newest release = `package.json` version, and valid part headings.)

## Writing style

- **One short sentence in the user's words**: describe what the user notices, not the internal mechanism or every edge case (commit bodies hold those).
  - _"Scrollbars now show thin and faint"_, not where and when each box shows its bar.
  - _"On a narrow page, a markdown file's Contents is now sticky"_, not how picking a heading folds it.
  - _"Fixed broken images in marketplace page"_, not which views show the pictures.
- **Bundle related polish**: _"Tables in selection mode now have things properly aligned (checkbox, header)"_, not separate bullets per checkbox, row, and heading.
- **Include the old state when it clarifies**: _"Simplified column configuration in the aui file"_, _"(used to show the alphabetically first value)"_.
- **Plain words and everyday examples**: _"a file too complex to read (eg yaml bomb)"_, _"split second"_, _"sticky"_, _"duplicate key"_, _"clears the view"_.
- **Renamed or removed options**: say what to use now (migration details belong in the aui file's error, not the changelog).
