---
name: translate
description: Translate new or changed English UI strings into Czech (cs), Slovak (sk), and Ukrainian (uk) across catalogs, VS Code extension files, and example aui files before release. Use when preparing a release or when the user asks to translate or check translations.
---

# Translating before release

During normal development, only English (`en.yaml`, `apps/vscode/package.nls.json`, `apps/vscode/l10n/bundle.l10n.json`) is updated. Cross-language parity is gated behind `VITE_CHECK_TRANSLATIONS=1` (run by `npm run tag` / `npm run release` and tag CI).

## Workflow

1. **Find what changed in English** since the last release tag (or run the parity check to list every gap):
   ```sh
   git describe --tags --abbrev=0
   git diff <last-tag>..HEAD -- 'packages/*/src/i18n/en.yaml' 'apps/vscode/package.nls.json' 'apps/vscode/l10n/bundle.l10n.json' 'packages/examples/**/aui.json'
   ```
   Or run the gated test suite directly to see every missing/mismatched key:
   ```sh
   VITE_CHECK_TRANSLATIONS=1 npm run test:node
   ```
2. **Translate catalogs (`cs.yaml`, `sk.yaml`, `uk.yaml`)** in `packages/core/src/i18n/` and each plugin's `src/i18n/`:
   - Follow [packages/core/src/i18n/README.md](../../../packages/core/src/i18n/README.md) for ICU MessageFormat, quoting, and CLDR plural rules.
   - Keep keys, comments, and placeholder names (`{name}`, `{n}`, `{count}`) intact; match final punctuation and typography (`„Ostatní“`, etc.) to the English source.
   - Each language must read naturally in that language, not word-for-word.
   - Run `npm run i18n` to regenerate `*.json` and `message-args.ts`.
3. **Translate VS Code extension strings**:
   - `apps/vscode/package.nls.{cs,sk,uk}.json` (keep `config.theme.plain` identical to `app.defaultLook` in each language's catalog).
   - `apps/vscode/l10n/bundle.l10n.{cs,sk,uk}.json` (preserve `{placeholder}` names).
4. **Translate example `aui.json` labels** (if any shared `packages/examples/src/aui.json` or `*/aui.json` changed):
   - Add `cs`, `sk`, and `uk` entries for every field label and `values` entry.
5. **Verify**:
   ```sh
   VITE_CHECK_TRANSLATIONS=1 npm run test:node
   ```
   (On Windows PowerShell: `$env:VITE_CHECK_TRANSLATIONS='1'; npm run test:node; Remove-Item Env:VITE_CHECK_TRANSLATIONS`.)
