# Customizing

You change how a data file shows with files beside it, so the view travels with the data. For `orders.json`:

| File                 | What it sets                                                         | More                                                                 |
| -------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------- |
| `orders.aui.json`    | Labels, formats, columns, totals, charts. Start here.                | [The aui file](aui-file.md)                                          |
| `orders.css`         | Colors, fonts and spacing                                            | [CSS, color scales and themes](css.md)                               |
| `orders.schema.json` | Titles and descriptions you already have, and which values are wrong | [JSON Schema](json-schema.md)                                        |
| `aui.json`           | Options for every data file in the folder, and a schema for them     | [Options for a whole folder](aui-file.md#options-for-a-whole-folder) |

- **Comparing files?** [Comparison rules](comparison-rules.md) say which differences don't count.
- **A CSV, XML or log read in an unexpected way?** See [reading-formats.md](reading-formats.md).

## The UI's language

**Language**, on the web app's Settings page, sets it. VS Code's preview follows VS Code. English, Czech, Slovak and Ukrainian are built in.

**Number and date format** beside it sets how numbers and dates are written, and the order text sorts in. Search its list by language, country, or a number such as `1.234,5`. In VS Code it is in the preview's display settings.

To add a language:

1. Copy [en.yaml](../packages/core/src/i18n/en.yaml) and name it after the language, such as `de.ui.yaml`.
2. Translate the messages. What you leave out shows in English. [The translator's guide](../packages/core/src/i18n/README.md) covers plurals and quoting.
3. Put the file in a folder you open, not in a folder inside it.
