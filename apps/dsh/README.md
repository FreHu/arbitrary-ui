# Arbitrary UI for DeepSeek Harness

Open JSON, YAML, TOML, CSV, XML, logs, markdown, images, sounds, Parquet and Excel workbooks as interactive tables and charts inside a DeepSeek Harness document tab—with nothing uploaded. Sort, filter, group, and chart directly on the file without converting formats, writing queries, or mangling leading zeros and long IDs.

Data and sound files open as Arbitrary UI pages by default. Markdown, pictures, video and PDF files keep DeepSeek Harness's own preview as the default, and **Arbitrary UI** is offered in the viewer menu. Aui files, folder `aui.json`, CSS, JSON Schema and sound companions beside the file apply. Markdown pages embed data files and pictures beside them, and path links open other workspace files.

**Edit values** writes a changed cell or markdown block into the file, **Save view** writes the view's options into the aui file they came from, and **Read all** loads the rest of a large Parquet file. The toolbar's display settings are kept for the next file. A file changed on disk since it was read is never overwritten.

With `dsh-better-sidebar` installed, data, sound and picture files open directly as Arbitrary UI pages in its file window, and an **Open in Arbitrary UI** action in the file tree and an **Arbitrary UI** button in the editor header open any previewable file, markdown included.

It needs DeepSeek Harness 0.3.0-rc.4 or later, before 0.4.0.

Nothing you open leaves your machine. The plugin reads and writes files through DeepSeek Harness's file service, under the Session's file policy, and keeps only its toolbar's choices in browser storage.

## Install

Install `dsh-arbitrary-ui` from DeepSeek Harness's Plugins page, or from a terminal:

```sh
dsh plugin --profile <profile> add dsh-arbitrary-ui
```

## More

- What it adds: [the DeepSeek Harness example](https://ui.arbitrary.one/app?example=deepseek-harness).
- What it does and what it can't show: [docs/dsh.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/dsh.md).
- Source, issues and how it's built: [github.com/FreHu/arbitrary-ui](https://github.com/FreHu/arbitrary-ui).
- Free to use for everyone, companies included: [the license](https://github.com/FreHu/arbitrary-ui/blob/main/LICENSE.md). Building on Arbitrary UI's code at a company needs a license: [ui.arbitrary.one/business](https://ui.arbitrary.one/business).
