# Translating Arbitrary UI

Every word the app shows comes from a catalog. [en.yaml](en.yaml) holds English, the source language. Each translation has its own catalog beside it:

- [cs.yaml](cs.yaml) for Czech
- [sk.yaml](sk.yaml) for Slovak
- [uk.yaml](uk.yaml) for Ukrainian

Each message sits in a section named after the part of the screen it belongs to (`app:`, `table:`, `menu:`). The comment above a message says where it appears and what its placeholders hold. You only ever see the file, never the screen, so read the comments.

## Your own language

1. Copy `en.yaml` and name it after your language, for example `de.ui.yaml` or `pt-BR.ui.yaml`.
2. Translate the messages. Keep the keys and the comments as they are.
3. Put the file in a folder and open that folder in the app. Your language shows up under **Language** on the Settings page.

You don't need to translate everything at once. A message your file leaves out shows from the nearest language that has it: `de-AT`, then `de`, then English.

Some messages also show in English instead of being cut short:

- a message the file gets wrong (see [Quoting](#quoting))
- a message with a placeholder the English message doesn't have, such as `{totl}` for `{total}`

Some words belong to a plugin and sit in its own catalogs. For example, the Music plugin's words (players, lyrics, piano rolls) are in [packages/music/src/i18n](../../../music/src/i18n/en.yaml), under a `music:` section. Your file can translate them too: copy that section into it.

### Shipping a language with the app

To ship German with the app, for example:

1. Add `de.yaml` beside `cs.yaml`, here and beside each plugin's `cs.yaml`.
2. Run `npm run i18n`. It writes a `de.json` beside each `de.yaml`.
3. Nothing to import: [index.ts](index.ts) and each plugin's `i18n/index.ts` find every JSON catalog beside them. A language other than English loads when a reader first picks it, so a reader downloads only theirs.
4. For the VS Code extension, word its menus and settings in `apps/vscode/package.nls.de.json`, beside `package.nls.cs.json`.
5. Word the extension's messages in `apps/vscode/l10n/bundle.l10n.de.json`.

## Placeholders, plurals and choices

Messages are [ICU MessageFormat](https://unicode-org.github.io/icu/userguide/format_parse/messages/).

- **Placeholders** in braces stay exactly as written: `{name}`, `{n}`, `{count}`. Move them wherever your sentence needs them. Never translate what is inside.
- **Plurals** pick a form by a count. `{n}` is the count, already formatted (`1,200`). `#` is the same number inside a plural. Use your language's own forms from the [CLDR plural rules](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html):

  ```yaml
  rows: |-
    {count, plural,
      one {{n} řádek}
      few {{n} řádky}
      other {{n} řádků}}
  ```

  Use only the forms your language has:
  - Chinese, Japanese, Korean and Vietnamese have no `one`. A copied `one` never matches and only `other` ever shows, so delete it.
  - To word a single item differently anyway, use the exact number, `=1 {…}`.
  - Where your language does have `one`, prefer it. In Polish or Russian, `one` also covers 21, 31 and 101, which `=1` would miss.

- **Choices** (`select`) pick a form by a word. Keep the words on the left (`light`, `dark`, `other`) and translate only what is in their braces.

## Quoting

Write every message in quotes, or as a block that starts with `|-` on the line above it.

Unquoted, YAML misreads ICU messages:

- A leading `{` becomes a mapping.
- ` #` starts a comment that cuts off the rest.

The app refuses an unquoted message and shows English for it. `npm run i18n` names its line.

Pick the quotes that need less escaping:

- In single quotes, an apostrophe is written twice: `'Don''t'`.
- In double quotes, a `"` takes a backslash: `"Say \"hi\""`.

Two keys are quoted for a different reason, `'yes'` and `'no'`. Some YAML tools read those words as true and false.

## Writing

- **Write it as your language would say it**, not word for word. When a comment says the text is a button, a tooltip or a screen-reader name, write it the way such text reads in your language.
- **Keep names of formats and standards** as they are: JSON, CSV, YAML, JWT, CSS, HTML, URL, UTF-8, ISO 8601.
- **Quotation marks** as your language prints them: “Other” in English, „Ostatní“ in Czech, «Autre» in French.
- **The ellipsis** `…` (one character) at the end of a label means it opens a picker or asks for more. Keep it.
- **`·`** separates the parts of a caption ("Piano roll · 12 notes · 0:30"). Keep it.
- **Lists, calendar units, relative times and number formats** come from the browser in your language ("Prague or Brno", "quarter", "3 days ago", "1 234,5"). They are not in the catalog, and you don't need to translate them.
