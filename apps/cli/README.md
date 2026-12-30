# arbitrary-ui

Turn a data file into one offline page you can send to anyone, or get its numbers as JSON for a script or an agent.

```sh
npx arbitrary-ui export orders.json            # writes orders.html: one file, opens offline
npx arbitrary-ui report orders.json            # the numbers the page shows, as JSON: items, totals, groups
npx arbitrary-ui --help                        # every command
```

- **The page** lets its reader sort, filter, group and chart the data, with no account and no server.
- **The numbers** are counted over every row, so an agent can quote them instead of adding up what it read.
- **It reads** JSON, YAML, TOML, XML, CSV, Parquet, Excel workbooks, logs and markdown.

Installed with `npm install -g arbitrary-ui`, it is `arbitrary-ui`, or `aui` for short. It needs Node 24 or later, has no dependencies and makes no network requests.

**With an agent:** `claude plugin install arbitrary-ui --marketplace FreHu/arbitrary-ui` lets Claude Code make pages, compare files, and show you a file in the conversation, where you can change it. Which chat apps show files, and [how to set each one up](https://github.com/FreHu/arbitrary-ui/blob/main/docs/chat.md).

Every command and option is in [the command line's doc](https://github.com/FreHu/arbitrary-ui/blob/main/docs/cli.md). What you can set in a page is in [the aui file's doc](https://github.com/FreHu/arbitrary-ui/blob/main/docs/aui-file.md). [The Command line example](https://ui.arbitrary.one/app?example=command-line) shows the commands to start with.

**License:** free for everyone, companies included, in scripts and CI too. Building on Arbitrary UI's code at a company needs a license: [ui.arbitrary.one/business](https://ui.arbitrary.one/business). The license text is in `LICENSE.md`.
