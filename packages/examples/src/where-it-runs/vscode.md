# VS Code

The VS Code extension shows a preview beside the file you edit. It works in Cursor, Windsurf and VSCodium too, from Open VSX.

## What it adds

- **Open Arbitrary UI to the Side**, or Ctrl+K A in a data file's editor, opens a preview that follows the file you edit, saved or not.
- **Alt+click** a value in the preview to find it in the text.
- **Compare versions in Source Control**, several files, or the files of a folder.
- **Edit values in place**: a table's cells change in the file's text, saved with Ctrl+S.
- **Save view** writes the aui file beside the file, and the aui file gets autocompletion from its schema.

## Getting it

Install **Arbitrary UI** from the [Visual Studio Marketplace](https://marketplace.visualstudio.com/items?itemName=frehu.arbitrary-ui), or from [Open VSX](https://open-vsx.org/extension/frehu/arbitrary-ui) for the editors built on VS Code.

## Try it

The settings below are what the preview shows beside a file like it. **Export > Data and settings, zipped** saves this page with its files. Open the folder in VS Code, open a YAML file of yours, and press Ctrl+K A. Change a value in the text, and the preview follows.

```yaml #settings
theme: dark
language: en
notifications:
  email: true
  push: false
quietHours: '22:00-07:00'
plan: team
```

## More

What the extension adds, in full: [its README](https://github.com/FreHu/arbitrary-ui/blob/main/apps/vscode/README.md), which is also its Marketplace page.
