# DeepSeek Harness plugin

The plugin shows a data file in a DeepSeek Harness document tab, as the app shows it ([viewer.md](viewer.md)).

## Installing it

Install `dsh-arbitrary-ui` from DeepSeek Harness's Plugins page, or from a terminal:

```sh
dsh plugin --profile <profile> add dsh-arbitrary-ui
```

Or install it from **Discover**, which is experimental in DeepSeek Harness. On the Plugins page, turn on **Custom plugin indexes**, then add `https://ui.arbitrary.one/dsh/index.json` as an index source.

It needs DeepSeek Harness 0.3.0-rc.4 or later, before 0.4.0. To build it yourself, see [development.md](development.md#deepseek-harness-plugin).

## Opening a file with it

- **Data and sound files** open in Arbitrary UI.
- **Markdown, pictures, videos and PDFs** open in DeepSeek Harness's own preview. Pick **Arbitrary UI** in the viewer menu.
- **With Better Sidebar installed**, data, sound and picture files open in its file window too. For any other file, use **Open in Arbitrary UI** in the file tree.

A file larger than 32 MiB, or a text file that isn't UTF-8, doesn't open.

## Changing values

Double-click a value, or turn on **Edit values** on the toolbar ([viewer.md](viewer.md#changing-values)). **Save view** keeps your sorting, filters and other changes to the view in the aui file.

> [!WARNING]
> Each change is written to the file at once.

- **DeepSeek Harness's file permission** for the Session applies. Where the Session may not write a file, neither can you.
- **A conversation that isn't running** can't save. Resume it first.

## Files beside the data

The aui file, the folder's `aui.json`, CSS, the JSON Schema that `$schema` names and a song's lyrics apply, as in the app ([customizing.md](customizing.md)). After you change one elsewhere, reopen the data file.

Links and embeds reach files in the Session's workspace. For a file from outside it, or one opened through a linked folder that leads outside, they reach only that file's own folder. What the plugin may read and write is in [security.md](security.md#the-deepseek-harness-plugin).
