# Development

Running, building, loading and deploying arbitrary-ui. What it does for its users is in the [README](../README.md); how the code is laid out, and the rules it follows, is in [AGENTS.md](../AGENTS.md) and each package's and app's own `AGENTS.md`; how the specs work is in [testing.md](testing.md).

## Running

```sh
npm install
npm run examples   # once on a fresh clone: writes the gitignored huge example
npm run dev        # http://localhost:5317: the landing page, the app at /app
```

| Command                | Does                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`             | Every test project: pure TypeScript in node, rendering specs in headless Chromium                                                                                      |
| `npm run test:node`    | The node specs alone: no Chromium, so it can run beside a browser run                                                                                                  |
| `npm run test:browser` | The rendering specs alone, in headless Chromium                                                                                                                        |
| `npm run test:a11y`    | The accessibility specs: axe over every example, the themes' contrast, the keyboard flows                                                                              |
| `npm run test:vscode`  | The VS Code UI tests, in a real VS Code ([below](#ui-tests))                                                                                                           |
| `npm run bench`        | Every benchmark (`*.bench.ts`): prints timings, never fails                                                                                                            |
| `npm run check`        | svelte-check over everything, the packages again without Node's types, all at once, each step timed                                                                    |
| `npm run lint`         | prettier, ESLint with type-aware rules and jscpd, at once, each timed: jscpd fails on copied code `.jscpd-baseline.json` doesn't list                                  |
| `npm run audit`        | npm audit, less the advisories `audit-reviewed.json` lists with why each doesn't apply here; fails on any other. Upgrade past a new one, or review it and add it there |
| `npm run format`       | prettier --write over everything                                                                                                                                       |
| `npm run examples`     | Rewrites the generated examples                                                                                                                                        |
| `npm run i18n`         | Writes the UI catalogs' JSON from their YAML                                                                                                                           |
| `npm run build`        | The web app, into `apps/web/build/`                                                                                                                                    |

Accessibility: `packages/shipped/src/accessibility.svelte.spec.ts` runs axe (Deque's checker) over every example, in light and dark, and over what a reader opens (menus, dialogs, the searches, the outline), against WCAG 2.2 A and AA. A violation fails it unless its `KNOWN` list names it with why it is still open; colour contrast is reported in the test's annotations (`--reporter=verbose`), not failed. The keyboard flows (a table's menus and filter, the document search, the outline as a tree), each closing with focus back where it was, are in `packages/viewer/src/render/keyboard.svelte.spec.ts`.

`npm run test:a11y` runs them, with the themes' contrast spec. Contrast as the running app shows it: `node scripts/check-contrast.ts`.

`npm run bench` runs every benchmark. The formatting and search benchmark runs on the 100,000-row example:

```sh
npx vitest bench --run packages/core/src/infer/infer.bench.ts
```

Validating 100,000 rows against a JSON Schema, in node and in Chromium (`--reporter=verbose` prints the table):

```sh
npx vitest bench --run --reporter=verbose packages/core/src/infer/validate.bench.ts
```

## The web app's parts

The landing page is at `/`, the app at `/app`, both from `apps/web`. Where each part of it lives (the app page, opened files, the editor, the exported page's renderer): [apps/web/AGENTS.md](../apps/web/AGENTS.md).

**Open with, from the system.** The installed app is listed in the system's Open with for the kinds of file `file_handlers` in `apps/web/static/manifest.webmanifest` names; the page takes each launch's files from `window.launchQueue`. To try it, install the app from the dev server (Chrome or Edge, `localhost` counts as secure: the install button in the address bar), then right-click a `.csv` in Explorer → Open with → Arbitrary UI. The system learns the list when the app is installed: after changing it, uninstall and install again rather than wait for the browser to read the manifest anew. No test drives the system's own menu; `page.svelte.spec.ts` hands the page files as a launch would.

## Examples

The examples in the picker live in category folders of `packages/examples/src/`, each with its hints, CSS and labels beside it. Most are written by `npm run examples` (`scripts/generate-examples.ts`): edit the script, not the files, and run it again. How a file becomes an example, and how to add one: [packages/examples/AGENTS.md](../packages/examples/AGENTS.md).

## Deploying

A push to `main` that passes CI is a release: Cloudflare Pages builds the site from that commit and serves it at https://arbitrary-ui.idempotent.space/: the landing page at `/`, the app at `/app`.

- CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs on every push to `main`: `npm run check`, `npm run lint`, `npm test` (the browser specs in Chromium) and `npm run audit`. When all pass, its deploy job moves the `deploy` branch to that commit. A commit that fails never reaches the site; the next one that passes carries it along.
- Pages builds `deploy`, its production branch, never `main`. In the Pages project's settings: production branch `deploy`, and no preview deployments of `main`.
- Pages runs the build command set in its project settings (`npm run build`) and serves `apps/web/build`, which it reads from `wrangler.jsonc` at the repo's root.
- Nothing uploads a build from this machine. A local build would carry whatever sits in the examples folder, gitignored or not.
- Pages adds Cloudflare's error-reporting headers (`NEL`, `Report-To`) to every response. A Response Header Transform Rule on the `idempotent.space` zone removes them; `arbitrary-ui.pages.dev`, Cloudflare's own domain, still sends them, so link only the custom domain.
- To roll back, promote an earlier deployment in the Pages project's Deployments list, then fix forward on `main`.

## Releasing

The VS Code extension, the browser extension and the command line ship together, all with one version, from a pushed `v*` tag. The release workflow ([`.github/workflows/release.yml`](../.github/workflows/release.yml)) builds them while CI's checks run, and once both pass it attaches them to a GitHub Release of this repository. Nothing goes to a store.

```sh
node scripts/release.ts version 0.2.0   # writes 0.2.0 into each artifact's manifest
git commit -am "Release 0.2.0" && git tag v0.2.0 && git push origin main v0.2.0
```

- A version is three numbers: the Chrome Web Store takes no suffix and the VS Code Marketplace no pre-release. `version` writes it into the root `package.json`, the three apps' `package.json` and `package-lock.json` (through `npm version`), and `apps/chrome/public/manifest.json`. The workflow stops when the tag and any of them differ (`node scripts/release.ts check v0.2.0`).
- What the release attaches (`node scripts/release.ts pack` writes the same into `release/`):
  - `arbitrary-ui-vscode-<version>.vsix`
  - `arbitrary-ui-chrome-<version>.zip`: the extension's folder, zipped as the Chrome Web Store takes it
  - `arbitrary-ui-chrome-devtools-<version>.zip`: the DevTools tab alone ([Browser extension](#browser-extension))
  - `arbitrary-ui-cli-<version>.tgz`
  - `SHA256SUMS.txt`, read by `sha256sum -c`
- The notes are the commit subjects since the previous tag (`node scripts/release.ts notes v0.2.0`); the first release says only that it is the first.
- To release a tag again, or while `main`'s checks fail for reasons that aren't the release's: Actions → Release → Run workflow, the tag as the ref, **skip-checks** ticked if needed. An existing release gets its files replaced.
- As with the site, a release is built in CI only; a local `pack` is for trying the files.

Installing from a release (the repository is private, so through `gh`, signed in):

```sh
gh release download -R FreHu/arbitrary-ui -p '*.vsix' -p '*.tgz' -p 'arbitrary-ui-chrome-[0-9]*.zip' -D arbitrary-ui-release
code --install-extension arbitrary-ui-release/arbitrary-ui-vscode-<version>.vsix
npm install -g ./arbitrary-ui-release/arbitrary-ui-cli-<version>.tgz
```

Without a tag, `gh release download` takes the latest release. Chrome installs an extension from outside its store only unpacked: unzip the `.zip` and **Load unpacked** it as in [Browser extension](#browser-extension).

## Exported pages

The renderer an exported page carries is built by `npm run build:export` into `apps/web/static/export/` (gitignored). `npm run dev` and `npm run build` run it first; `npm run dev:export` rebuilds it on change.

- `node scripts/check-export.ts` exports an example and opens the file with the network cut off.
- `node scripts/measure-export-size.ts` breaks down what the page adds on top of the data.

## Command line

```sh
npm run build:cli   # apps/cli/build/cli.mjs, with the export renderer built in
npm run pack:cli    # the same, and apps/cli/build/arbitrary-ui-cli-<version>.tgz
```

`build:cli` runs `build:export` first, so the command carries the renderer of the commit it was built from. The renderer's own notices and SBOM go into `build/export-renderer/`. Using it: [cli.md](cli.md).

## The `<arbitrary-ui>` tag

```sh
npm run build:element   # apps/element/build/arbitrary-ui.js, with the demo page beside it
npm run demo:element    # the same, then serves the demo at http://localhost:5331/
```

One classic script (it runs from a page opened as a file too), its stylesheet, fonts and workers inside it. Using it: [embedding.md](embedding.md#the-arbitrary-ui-tag).

## Browser extension

```sh
npm run build:extension
```

Open `chrome://extensions`, turn on Developer mode, **Load unpacked** and pick `apps/chrome/build/extension`. Click the toolbar button on any site to open the panel.

- What it may read (`apps/chrome/public/manifest.json`): no site at install. Three ways in, each the person's own doing:
  - The click on the toolbar button lends the tab (`activeTab`) until it leaves the site: the panel puts the page scripts in then (`putIn` in `SidePanel.svelte`).
  - A lent tab's scripts go in after its page has started, so a reload can't be read from its first response. **Reload to capture** on such a tab grants its site first (`captureFromStart`), **On for every site** all of them (`optional_host_permissions`, asked with `chrome.permissions.request`). `background.js` registers the page scripts for exactly the granted sites, to run from a page's start.
  - Both prompts are the browser's own: read them by hand after a change to the manifest, in Chrome and in Edge.
- How a capture travels from the page to the panel, and where each part lives: [apps/chrome/AGENTS.md](../apps/chrome/AGENTS.md).
- `npm run build:extension:devtools` builds the DevTools tab alone into `apps/chrome/build/extension-devtools`: no side panel, no page scripts, a manifest that asks for nothing.
- While working on it, load the folder once and run `npm run dev:extension`: it rebuilds on every change, and the loaded extension picks the rebuild up by itself.
  - A change to the panel reloads the panel.
  - A change to `apps/chrome/public/` (page scripts, manifest) reloads the whole extension, which closes the panel; open tabs need a reload to get the new page scripts.
- `npm run try:extension` builds it and checks it end to end in Chromium against fake sites: one granted, one not. Playwright can't click the toolbar button or answer the browser's question, so the granted site is written into a copy of the build's manifest (`scripts/lib/extension.ts`), and those two steps are checked by hand.
- `node scripts/measure-extension-cost.ts` measures what the extension adds to a page fetching large JSON: on a site that isn't granted and on a granted one without a panel (both should match no extension), and with a panel watching.

## VS Code extension

```sh
npm run build:vscode
```

Press F5 in this repo ("VS Code extension"): a VS Code window opens with it loaded, on the examples: the app's and each built-in plugin's, as the folders of `.vscode/examples.code-workspace`.

To install it in your own VS Code, build a VSIX and install that:

```sh
npm run package:vscode             # builds, then writes apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix
code --install-extension apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix
```

`apps/vscode/.vscodeignore` decides what the VSIX holds: the build, the manifest, the extension's own README and changelog, and its icon. The workspace packages are bundled into the build, so it packs no `node_modules` (`--no-dependencies`).

### UI tests

```sh
npm run test:vscode                # builds, then runs apps/vscode/ui-tests/*.uitest.ts in a real VS Code
```

They check that the extension works as the web app does, with VS Code in the editor's and the sidebar's place: a file opened from the Explorer or the editor's title shows beside it, the preview follows the active file and its saves, hints and CSS files apply, the cursor and Alt+click point between editor and preview, and files picked or a folder combine into one comparison. The viewer's own behaviour (sorting, filtering, formats) is the component specs' job, not theirs.

The first run downloads a pinned VS Code into `.vscode-test/`. Every session is recorded to `screenshots/vscode-ui-tests/<session>.webm`, and a failing test also leaves `<test>.failed.png` there. How the harness works, running one test, and the timings each run keeps: [apps/vscode/AGENTS.md](../apps/vscode/AGENTS.md).

## Plugins

Why they exist, what a plugin may and may not do, the hooks, how to add or leave one out, and the backlog: [plugins.md](plugins.md). Music (`packages/music`) is the worked example of each hook.

## Checks against the running app

`scripts/` holds Playwright probes against the dev server and the built extension. They expect the dev server on port 5317. To know a table is up, they wait for its `au:table` performance mark (`tableShown` in `scripts/lib/app.ts`), which carries the row count, not for text on the page; the same marks show on DevTools' Performance timeline.

- `scripts/check-*.ts` check that something is right: exports open and still sort, screenshots against a baseline; contrast lists the failing pairs, and printing writes PDFs to look at.
- `scripts/measure-*.ts` only report numbers: loading, scrolling, sorting, searching, menus, a million rows, the exported page's size and opening time, what the extension costs a page, how well encodings are guessed. Each says at its top what it takes (a row count, a CPU slowdown) and runs while you investigate one question, so no command runs them all. [testing.md](testing.md#performance) says which to reach for.
- `node scripts/measure-encodings.ts` measures the encoding detector on its corpus. Short texts fool it: a Czech two-sentence text is guessed right at low confidence, German in Mac Roman wrong at high confidence. DOS code pages (CP852, CP850) can't be read at all: browsers don't decode them.

## Licenses

Every build runs `scripts/licenses.ts`: it fails on a shipped package whose license isn't on its allowlist, and writes `THIRD-PARTY-NOTICES.txt`, `sbom.cdx.json` (a CycloneDX SBOM of what that build ships) and `LICENSE.md` into the output. See [LICENSING.md](../LICENSING.md).
