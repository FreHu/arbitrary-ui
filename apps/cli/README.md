# arbitrary-ui

Turn any data file into an offline interactive report—or deterministic numbers for your scripts and agents.

One command exports a single HTML file (`orders.html`) where anyone can sort, filter, group, and chart JSON, YAML, TOML, XML, CSV, Parquet, logs, markdown, or an Excel workbook without an account, a server, or going back to you. Or run `report` to get the exact totals and groups as JSON without an LLM sampling or guessing.

```sh
npx arbitrary-ui export orders.json            # writes orders.html: one file, opens offline
npx arbitrary-ui report orders.json            # the numbers the page shows, as JSON: items, totals, groups
npx arbitrary-ui --help                        # every command
```

[What it adds](https://ui.arbitrary.one/app?example=command-line), with the commands to start with. Installed globally (`npm install -g arbitrary-ui`), it is `arbitrary-ui`, or `aui` for short. It needs Node 24 or later, has no dependencies and makes no network requests.

**License:** free for everyone, companies included, in scripts and CI too. Building on Arbitrary UI's code at a company needs a license: [ui.arbitrary.one/business](https://ui.arbitrary.one/business). The license text is in `LICENSE.md`.
