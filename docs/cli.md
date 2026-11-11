# Command line

`arbitrary-ui export` turns a data file into one `.html` page, the same page the app's **Export** button saves: tables, charts, formatted values, sorting and filtering, everything inside the file, nothing fetched. It is meant for a person at a terminal and for an agent asked to "make a page of this": the agent picks the data, writes hints and CSS for how it should look, exports, and opens the result for the person to see.

```sh
arbitrary-ui export orders.json --open
arbitrary-ui export orders.json --hints view.hints.json --css view.css --theme paper -o q3.html
arbitrary-ui infer-schema orders.json -o orders.schema.json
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

## Inferring a schema from the data

`arbitrary-ui infer-schema <file>` writes a JSON Schema (draft 2020-12) of a data file to stdout, or to the file `-o` names (then it prints that file's path). It reads the file as `export` does, and writes what the viewer detects in it:

- **`type`**, `integer` where every number is whole.
- **`format`**, only the ones JSON Schema defines that the viewer recognises: `date-time`, `date`, `email`, `uri`, `duration`.
- **`enum`** for a field of 2 to 12 short words over at least 50 values. Not for names, titles, user names, codes, ids or dates, which grow with the data however few a file holds.
- **`required`** for a field all but 1 in 1,000 of the objects have, from two objects up: one object can't tell a required field from one it happens to have.
- An object whose keys are names, each holding the same kind of object (`package-lock.json`'s `packages`, a locale bundle), as `additionalProperties`: any key, one schema.

Each rule carries a `$comment` saying what it rests on: `"In all 1,200 rows. 6 values in 1,200 rows, and 1 other (\"shiped\")"`, `"1 of 1,200 rows lacks it"`, `"In 427 of 1,200 rows. All 427 fit date"`. A value that breaks a rule, as long as such values are 1 in 1,000 or fewer, is taken for a mistake in the data: the rule holds, the comment counts the value, and the command names it on stderr as `warning: $[211].status: …`, as the page will flag it. More than that and the rule bends: the field is optional, nullable, of two types, or has no enum.

Put the schema beside the data as `orders.schema.json` and the app and `export` read it: the allowed values show as chips, and the exceptions carry a flag. Edit it before you do: add titles and descriptions, drop an enum that only this file's values make (a list of product names), widen what the next export may hold.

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

- Have a JSON Schema of the data (a model's, an API's)? Pass it with `--schema` before writing any hints. None? `arbitrary-ui infer-schema <file>` writes one to start from, and its warnings are the values that look like mistakes.
- Export first without hints and look at what the page does on its own; add hints only for what it gets wrong.
- Write hints to a file beside your work rather than inline: shells quote JSON differently.
- Treat every `warning:` as a mistake to fix: an ignored hint does nothing on the page.
- Name the person's file in the title with `--title` or a `heading` hint when the file's name says little.
