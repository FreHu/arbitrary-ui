# Arbitrary UI for DeepSeek Harness

Open JSON, YAML, TOML, CSV, XML, logs, markdown, Parquet, Excel workbooks, images and sounds as interactive tables and charts inside a DeepSeek Harness document tab. Sort, filter, group and chart the file directly. Leading zeros and long IDs stay as written.

- **Data and sound files** open in Arbitrary UI. For markdown, pictures, videos and PDFs, pick **Arbitrary UI** in the viewer menu.
- **Turn on Edit and click a value** to change it. Each change is written to the file at once.
- **Save view** keeps your sorting, filters and labels in a settings file beside the data.
- **Export** saves the view as one page that opens offline in any browser.
- **With `dsh-better-sidebar` installed**, files open in its file window too.

Nothing you open leaves your machine. The plugin reads and writes through DeepSeek Harness's file service, under the Session's file policy. Your browser keeps only the toolbar's settings.

## Install

Install `dsh-arbitrary-ui` from DeepSeek Harness's Plugins page, or from a terminal:

```sh
dsh plugin --profile <profile> add dsh-arbitrary-ui
```

Or install it from **Discover**, which is experimental in DeepSeek Harness. On the Plugins page, turn on **Custom plugin indexes**, then add `https://ui.arbitrary.one/dsh/index.json` as an index source.

It needs DeepSeek Harness 0.3.0-rc.4 or later, before 0.4.0.

## More

- [The full guide](https://github.com/FreHu/arbitrary-ui/blob/main/docs/dsh.md), and [the DeepSeek Harness example](https://ui.arbitrary.one/app?example=deepseek-harness).
- Source and issues: [github.com/FreHu/arbitrary-ui](https://github.com/FreHu/arbitrary-ui).
- Free to use for everyone, companies included: [the license](https://github.com/FreHu/arbitrary-ui/blob/main/LICENSE.md). Building on Arbitrary UI's code at a company needs a license: [ui.arbitrary.one/business](https://ui.arbitrary.one/business).
