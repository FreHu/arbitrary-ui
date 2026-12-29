# Command line

`arbitrary-ui` turns a data file into the same page from a terminal, and answers questions about it as JSON. It is for you at a terminal, and for an agent that makes pages or quotes numbers.

## What it adds

- **export**: one `.html` page that opens offline, as the app's **Export** saves it.
- **report**: the page's numbers as JSON: each table's items, totals and groups, counted over every row.
- **select**, **search** and **expr**: a part of the file, every match of a text, what a formula gives.
- **add-fields**: a copy of the data with columns added by formula, or left out.
- **infer-schema**, **diff**, **set** and **page**: a schema from the data, two files' differences, one value changed in place, what a saved web page says about itself.
- **Pipes**: `-` reads the data from stdin, `-o -` prints the result.
- **An agent skill** for Claude Code, which holds the rules for using it.

## Getting it

Run it with `npx arbitrary-ui`, or install it with `npm install -g arbitrary-ui`. It needs Node 24 or later and makes no network requests.

Then run it on a data file of yours, here `orders.csv` with a status, an amount and a count of items:

```sh
npx arbitrary-ui export orders.csv --open
npx arbitrary-ui report orders.csv
npx arbitrary-ui select orders.csv '$[?@.items > 2]'
npx arbitrary-ui expr orders.csv "amount / items"
npx arbitrary-ui infer-schema orders.csv -o orders.schema.json
```

## With any agent

An agent needs only a way to run a shell command: a local model too, where the data can't leave the building. The commands print JSON, and each mistake comes back as a `warning:` that names the fix, such as the closest field to a misspelt one. For an agent with no skills to load, put this in your project's AGENTS.md:

```markdown
## Data files

To show a data file to a person, or to answer a question about its numbers, use the
arbitrary-ui command line (`npx arbitrary-ui --help`):

- `arbitrary-ui export <file>` writes one HTML page that opens offline. Export first
  with no options, look at it, and add options only for what it gets wrong, in an aui
  file beside it: `orders.aui.json` for `orders.csv`.
- `arbitrary-ui report <file>` prints the totals and groups the page shows, as JSON.
  Quote its numbers; never add up rows yourself.
- `arbitrary-ui select <file> '<jsonpath>'` and `search <file> <text>` read a part.
- Read every `warning:` it prints: the file is damaged, or an option does nothing (it names the closest field).
```

A pull request can show the page too: [GitHub pull requests](github-pull-requests.md).

## More

Every command and option: [docs/cli.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/cli.md).
