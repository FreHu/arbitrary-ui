---
name: translate
description: Translate new or changed English UI strings into Czech (cs), Slovak (sk), and Ukrainian (uk) across catalogs, VS Code extension files, and example aui files before release. Use when preparing a release or when the user asks to translate or check translations.
---

# Translating before release

During normal development, new messages are written in English only (`en.yaml`, `apps/vscode/package.nls.json`, `apps/vscode/l10n/bundle.l10n.json`). A change to a message that is already translated updates its translations in the same change, so this pass fills in only what was never translated. Cross-language parity is gated behind `VITE_CHECK_TRANSLATIONS=1` (run by `npm run tag` / `npm run release` and tag CI).

## Names that stay as written

- **aui**, as in "aui file", stays in lowercase Latin letters in every language: it is the file's extension (`orders.aui.json`), which the reader finds on disk. Never translate it, transliterate it, or capitalize it (not "AUI", not "Aui" at a sentence's start: rephrase instead). Put the language's word for "file" before or after it, as the language does with "JSON". That word changes its form as the sentence needs; "aui" never does: "le fichier aui", "aui-Datei", "у файлі aui", "aui 文件".
- **Format names** (JSON, CSV, YAML, Markdown) keep their spelling and capitals. Where the language adds endings to names, they take them (Markdownu).
- **Theme names** (Slate, Paper, Nord, Terminal, Raw, Color-blind safe) are names: keep them in English.

## Workflow

1. **Find what changed in English** since the last release tag (or run the parity check to list every gap):
   ```sh
   git describe --tags --abbrev=0
   git diff <last-tag>..HEAD -- 'packages/*/src/i18n/en.yaml' 'apps/vscode/package.nls.json' 'apps/vscode/l10n/bundle.l10n.json' 'packages/examples/**/aui.json'
   ```
   Or run the specs that compare the languages, to see every missing or mismatched key:
   ```sh
   VITE_CHECK_TRANSLATIONS=1 npx vitest run --project '!browser' i18n.spec labels.spec manifest.spec
   ```
2. **Translate catalogs (`cs.yaml`, `sk.yaml`, `uk.yaml`)** in `packages/core/src/i18n/` and each plugin's `src/i18n/`:
   - Follow [packages/core/src/i18n/README.md](../../../packages/core/src/i18n/README.md) for ICU MessageFormat, quoting, and CLDR plural rules.
   - Keep keys, comments, and placeholder names (`{name}`, `{n}`, `{count}`) intact; match final punctuation and typography (`„Ostatní“`, etc.) to the English source.
   - Each language must read naturally in that language, not word-for-word. The rules for the words are in [docs/wording.md](../../../docs/wording.md).
   - Run `npm run i18n` to regenerate `*.json` and `message-args.ts`.
3. **Translate VS Code extension strings**:
   - `apps/vscode/package.nls.{cs,sk,uk}.json`.
   - `apps/vscode/l10n/bundle.l10n.{cs,sk,uk}.json` (preserve `{placeholder}` names).
4. **Translate example labels** (if `scripts/examples/shared-labels.json` or an example's own words in `scripts/examples/` changed):
   - Add `cs`, `sk`, and `uk` entries for every field label and `values` entry.
   - Run `npm run examples`: it writes each category's `aui.json` from `shared-labels.json`.
5. **Verify**:
   ```sh
   VITE_CHECK_TRANSLATIONS=1 npx vitest run --project '!browser' i18n.spec labels.spec manifest.spec
   ```
   (On Windows PowerShell: `$env:VITE_CHECK_TRANSLATIONS='1'; npx vitest run --project '!browser' i18n.spec labels.spec manifest.spec; Remove-Item Env:VITE_CHECK_TRANSLATIONS`.)
