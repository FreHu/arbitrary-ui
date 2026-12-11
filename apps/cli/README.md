# arbitrary-ui

Turns a data file into a page you can read: tables, charts, graphs and formatted values, as [Arbitrary UI](https://ui.arbitrary.one/) shows it. JSON, YAML, TOML, CSV, XML, logs and markdown.

```sh
npx arbitrary-ui export orders.json            # writes orders.html: one file, opens offline
npx arbitrary-ui report orders.json            # the numbers the page shows, as JSON: items, totals, groups
npx arbitrary-ui --help                        # every command
```

Installed globally (`npm install -g arbitrary-ui`), it is `arbitrary-ui`, or `aui` for short. It needs Node 22 or later, has no dependencies and makes no network requests.

**License:** free for everyone, companies included, in scripts and CI too. Building on Arbitrary UI's code at a company needs a license: [ui.arbitrary.one/business](https://ui.arbitrary.one/business). The license text is in `LICENSE.md`.
