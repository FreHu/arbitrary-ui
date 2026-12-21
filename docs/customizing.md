# Customizing

You change what the preview shows and how it looks with files beside the data, so they travel with the data. For `orders.json`, these are `orders.aui.json` (its options), `orders.css` (its styles) and `orders.schema.json` (its JSON Schema). In the web app, each has its own tab beside the Data tab, named after the file.

- [The aui file](aui-file.md): every option, such as how a field shows, its label and units, a table's columns, sort and totals, layouts and charts. It also covers saving what you set in a table, currency conversion, options for a whole folder and labels in other languages.
- [Comparison rules](comparison-rules.md): which differences don't count when files are compared, and changes you expect.
- [JSON Schema](json-schema.md): what a schema beside the data sets, and how the data is checked against it.
- [CSS, color scales and themes](css.md): the CSS hooks, color scales on number columns, the built-in themes and writing your own.
- [What a file's own format says](reading-formats.md): comments in YAML, how CSV is read, number formats in a workbook, levels in a JSON log, units a format states, test results, and how XML is read.

## The UI's language

- **Language**, on the web app's Settings page under **Language and formats**, sets the UI's language. VS Code's preview follows VS Code's display language.
- **Number and date format** beside it sets how numbers and dates are written, and the order text sorts in.
  - It follows the language unless you pick one. In VS Code it's in the preview's display settings.
  - Its list includes locales the UI has no words for, such as Chinese (Simplified and Traditional). So English words can sit over `1,234.5万`, `2024年3月5日` and pinyin-sorted names.
- **English, Czech, Slovak and Ukrainian** are built in.
- **Another language** comes from an `xx.ui.yaml` file (`de.ui.yaml`, `pt-BR.ui.yaml`). Put it directly in an opened folder, not in a folder inside it.
  - The file is a copy of [en.yaml](../packages/core/src/i18n/en.yaml), with the messages translated. Its comments say where each message appears.
  - `xx.ui.json` with flat keys works too.
- **A message the file leaves out** shows from the nearest language that has it: `de-AT`, then `de`, then English.
- [The translator's guide](../packages/core/src/i18n/README.md) covers plurals, quoting and wording.
