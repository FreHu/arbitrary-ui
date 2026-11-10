# Command line

`arbitrary-ui export` turns a data file into one `.html` page, the same page the app's **Export** button saves: tables, charts, formatted values, sorting and filtering, everything inside the file, nothing fetched. It is meant for a person at a terminal and for an agent asked to "make a page of this": the agent picks the data, writes hints and CSS for how it should look, exports, and opens the result for the person to see.

```sh
arbitrary-ui export orders.json --open
arbitrary-ui export orders.json --hints view.hints.json --css view.css --theme paper -o q3.html
arbitrary-ui schema > hints.schema.json
```

It prints the path of the page it wrote. Problems it worked around (a hint it ignored, a theme it couldn't find) go to stderr as `warning: …`, and so do values that break the schema, by path (`warning: $[3].amount: The schema expects at most 2,000`, the first 20 and a count of the rest); the page flags them too. Data it can't read, or hints that aren't JSON, stop it with exit code 1.

## Installing

Build the tarball once: `npm run pack:cli` writes `apps/cli/build/arbitrary-ui-cli-<version>.tgz`. It holds one file, `cli.mjs` (Node 20 or later, no dependencies), with its license, notices and SBOM.

```sh
npm install -g path/or/url/to/arbitrary-ui-cli-0.0.1.tgz   # then: arbitrary-ui export …
npx --package path/or/url/to/arbitrary-ui-cli-0.0.1.tgz arbitrary-ui export …   # without installing
node apps/cli/build/cli.mjs export …                        # from this repo, after npm run build:cli
```

With a local tarball, give npx `--package`: given a bare Windows path in its place, npx runs the path as a command and Windows asks which app opens a `.tgz`.

## What goes into the page

1. **The data**, read as the app reads it: JSON, JSONC, YAML, CSV, logs, NDJSON, markdown, and the file types of the built-in plugins.
2. **What lies beside it**, by the same names the app uses: `orders.hints.json`, `orders.css`, `orders.<lang>.labels.json` in the page's language, and the schema (`orders.schema.json`, or where the data's own `"$schema"` points within its folder). A YAML file's comments describe its values. `--no-sidecars` leaves all of these out.
3. **`--schema`**: a JSON Schema of the data, in place of the one beside it, read as the app reads one ([customizing.md](customizing.md#json-schema)): titles, descriptions, formats, enums, the order of columns. A schema the agent already has (generated from a model, or an OpenAPI response schema) says this without writing hints. Its `$ref`s to other files resolve from its folder (from the current folder for `-` or JSON written in place); one it can't find is a warning. Takes a file, `-` or JSON in place.
4. **`--hints`**: laid over the hints beside the data, pattern by pattern and option by option. `{ "amount": { "label": "Total" } }` relabels `amount` and keeps the format the sidecar gave it. Takes a file, `-` for stdin, or JSON written in place (`--hints '{"$":{"heading":"Q3"}}'`).
5. **`--css`**: after the CSS beside the data, so it wins. A file or `-`.
6. **`--theme`**: a built-in theme (`paper`, `nord`, `outline`, `terminal`), a `name.theme.css` beside the data by its name, or a path to a `.theme.css`.

`arbitrary-ui schema` prints the JSON Schema of a hints file, with what the built-in plugins add: read it before writing hints. What each hint does, the CSS hooks and how themes work are in [customizing.md](customizing.md).

## How it reads

| Option                         | Default                                                        |
| ------------------------------ | -------------------------------------------------------------- |
| `-o, --out <file>`             | `<name>.html` in the current folder                            |
| `--lang <tag>`                 | the system's language; `en`, `cs`, `sk`, `uk` are built in     |
| `--locale <tag>`               | `--lang` when given, else the reader's when they open the page |
| `--tz <zone>`                  | the reader's                                                   |
| `--dates <absolute\|relative>` | `absolute`                                                     |
| `--keys <labels\|names>`       | `labels`: headings from the keys' labels                       |
| `--mode <light\|dark>`         | the reader's                                                   |
| `--fonts <app\|system>`        | `app`: Inter and JetBrains Mono; `system` carries no fonts     |
| `--title <text>`               | the `heading` hint on `$`, else the file's name                |
| `--readable-data`              | off: the data is compressed, about 5× smaller                  |
| `--open`                       | off: opens the page in the default browser                     |

## For agents

- Have a JSON Schema of the data (a model's, an API's)? Pass it with `--schema` before writing any hints.
- Export first without hints and look at what the page does on its own; add hints only for what it gets wrong.
- Write hints to a file beside your work rather than inline: shells quote JSON differently.
- Treat every `warning:` as a mistake to fix: an ignored hint does nothing on the page.
- Name the person's file in the title with `--title` or a `heading` hint when the file's name says little.
