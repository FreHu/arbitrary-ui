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

- **Data and audio files** open in Arbitrary UI.
- **Markdown, pictures, videos and PDFs** open in DeepSeek Harness's own preview. Pick **Arbitrary UI** in the viewer menu.
- **With Better Sidebar installed**, data, audio and picture files open in its file window too. For any other file, use **Open in Arbitrary UI** in the file tree.

A file larger than 32 MiB, or a text file that isn't UTF-8, doesn't open.

## Changing values

Turn on **Edit** on the toolbar and click a value ([viewer.md](viewer.md#changing-values)). **Save view** keeps your sorting, filters and other changes to the view in the aui file.

> [!WARNING]
> Each change is written to the file at once.

- **DeepSeek Harness's file permission** for the Session applies. Where the Session may not write a file, neither can you.
- **A conversation that isn't running** can't save. Resume it first.

## Exporting

**Export** on the toolbar saves what you see as one HTML page. It opens offline in any browser, and still sorts, filters and charts. The arrow beside it has two more: **The data with the added columns**, and **Data and settings, zipped**. In a browser the file goes to your downloads.

> [!WARNING]
> A page or a zip also carries the files your document shows or links to, and what the linked ones show, such as their pictures. What a linked file links to stays behind. So does a file you only mention in a sentence, or a path in data that shows as text, not as a link or a picture. Masked values stay out of them, but hidden fields don't. Check those files before you send it ([what a page holds](security.md#exported-pages)).

## Files beside the data

The aui file, the folder's `aui.json`, CSS, the JSON Schema and a song's lyrics apply, as in the app ([customizing.md](customizing.md)). The page follows each of them as it is saved.

Links and embeds reach files in the Session's workspace. For a file from outside it, or one opened through a linked folder that leads outside, they reach only that file's own folder. A link opens a file the viewer shows, in a tab of its own, and a folder in the list of files. Any other file, such as an archive, stays shut, and the page says why. A link to a file that isn't there doesn't offer to make it. What the plugin may read and write is in [security.md](security.md#the-deepseek-harness-plugin).
