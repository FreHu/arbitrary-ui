# Translating Arbitrary UI

Every word the app shows comes from a catalog: [en.yaml](en.yaml) for English, the source language, and one beside it for each translation: [cs.yaml](cs.yaml) for Czech, [sk.yaml](sk.yaml) for Slovak, [uk.yaml](uk.yaml) for Ukrainian. Each message sits in a section named after the part of the screen it belongs to (`app:`, `table:`, `menu:`). The comment above a message says where it appears and what its placeholders hold. You only ever see the file, never the screen, so read the comments.

## Your own language

1. Copy `en.yaml` and name it after your language: `de.ui.yaml`, `pt-BR.ui.yaml`.
2. Translate the messages. Keep the keys and the comments as they are.
3. Put the file in a folder and open that folder in the app. Your language shows up in the language picker in the header.

You don't need to translate everything at once. A message your file leaves out shows from the nearest language that has it: `de-AT`, then `de`, then English. A message the file gets wrong (see [Quoting](#quoting)), or one with a placeholder the English message doesn't have (`{totl}` for `{total}`), also shows in English, not cut short.

Some words belong to a plugin, in its own catalogs: music's (players, lyrics, piano rolls) are in [packages/music/src/i18n](../../../music/src/i18n/en.yaml), under a `music:` section. Your file can translate them too: copy that section into it.

To ship a language with the app, add it beside `cs.yaml` as `de.yaml`, and beside each plugin's `cs.yaml` too, run `npm run i18n`, and import the `de.json` it writes into `BUNDLED` in [index.ts](index.ts) and into the plugin's `messages` (its `i18n/index.ts`). The VS Code extension words its menus and settings in `apps/vscode/package.nls.de.json` beside `package.nls.cs.json`, and its messages in `apps/vscode/l10n/bundle.l10n.de.json`.

## Placeholders, plurals and choices

Messages are [ICU MessageFormat](https://unicode-org.github.io/icu/userguide/format_parse/messages/).

- **Placeholders** in braces stay exactly as written: `{name}`, `{n}`, `{count}`. Move them wherever your sentence needs them; never translate what is inside.
- **Plurals** pick a form by a count. `{n}` is the count already formatted (`1,200`); `#` is the same number inside a plural. Use your language's own forms from the [CLDR plural rules](https://www.unicode.org/cldr/charts/latest/supplemental/language_plural_rules.html):

  ```yaml
  rows: |-
    {count, plural,
      one {{n} řádek}
      few {{n} řádky}
      other {{n} řádků}}
  ```

  Use only the forms your language has. Chinese, Japanese, Korean and Vietnamese have no `one`: a copied `one` never matches and only `other` ever shows, so delete it. To word a single item differently anyway, use the exact number, `=1 {…}`. Where your language does have `one`, prefer it: in Polish or Russian, `one` also covers 21, 31 and 101, which `=1` would miss.

- **Choices** (`select`) pick a form by a word. Keep the words on the left (`light`, `dark`, `other`) and translate only what is in their braces.

## Quoting

Write every message in quotes, or as a block that starts with `|-` on the line above it. Unquoted, YAML misreads ICU messages: a leading `{` becomes a mapping, and ` #` starts a comment that cuts the rest off. The app refuses an unquoted message and shows English for it; `npm run i18n` names its line.

Pick the quotes that need less escaping: in single quotes an apostrophe is written twice (`'Don''t'`), in double quotes a `"` takes a backslash (`"Say \"hi\""`). Two keys are quoted for a different reason, `'yes'` and `'no'`: some YAML tools read those words as true and false.

## Writing

- **Write it as your language would say it**, not word for word. When a comment says the text is a button, a tooltip or a screen-reader name, write it the way such text reads in your language.
- **Keep names of formats and standards** as they are: JSON, CSV, YAML, JWT, CSS, HTML, URL, UTF-8, ISO 8601.
- **Quotation marks** as your language prints them: “Other” in English, „Ostatní“ in Czech, «Autre» in French.
- **The ellipsis** `…` (one character) at the end of a label means it opens a picker or asks for more: keep it.
- **`·`** separates the parts of a caption ("Piano roll · 12 notes · 0:30"): keep it.
- **Lists, calendar units, relative times and number formats** come from the browser in your language ("Prague or Brno", "quarter", "3 days ago", "1 234,5"). They are not in the catalog, and you don't need to translate them.
