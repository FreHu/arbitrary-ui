# arbitrary-ui

Turns a data file into a page you can read: tables, charts, graphs and formatted values, as [Arbitrary UI](https://ui.arbitrary.one/) shows it. JSON, YAML, TOML, CSV, XML, logs and markdown.

```sh
npx arbitrary-ui export orders.json            # writes orders.html: one file, opens offline
npx arbitrary-ui report orders.json            # the numbers the page shows, as JSON: items, totals, groups
npx arbitrary-ui --help                        # every command
```

Installed globally (`npm install -g arbitrary-ui`), it is `arbitrary-ui`, or `aui` for short. It needs Node 22 or later, has no dependencies and makes no network requests.

**License:** free for personal use and for companies under 100 people and $1M revenue. Using it at a bigger company? It needs a license: [ui.arbitrary.one/business](https://ui.arbitrary.one/business). The license texts are in `LICENSE.md`.
