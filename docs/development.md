# Development

This doc covers running, building, loading and deploying arbitrary-ui. Other things are written down elsewhere:

- what it does for its users: the [README](../README.md)
- how the code is laid out, and the rules it follows: [AGENTS.md](../AGENTS.md), and each package's and app's own `AGENTS.md`
- how the specs work: [testing.md](testing.md)

## Running

```sh
npm install
npm run examples   # once on a fresh clone: writes the gitignored huge example
npm run dev        # http://localhost:5317: the landing page, the app at /app
```

While it runs, Svelte DevTools sit at http://localhost:5317/.svelte-devtools/: the mounted components, their state, renders, routes. The first visit asks for a code the dev server prints. Nothing of it goes into a build.

Pages for developers sit under http://localhost:5317/dev/ on the dev server only. `/dev/formula` tries the formula box against an example: its suggestions, the tree the parser made, and what the formula holds. A build writes no page for `/dev/`.

An agent reads the same data through the `svelte-devtools` MCP server and `scripts/svelte-trace.ts`. How to register the server, and what each is for: `.claude/skills/svelte-devtools/SKILL.md`.

The dev server neither shows the license notice that a self-hosted copy without a key shows ([web-app.md](web-app.md#license)), nor asks for `license-key.txt`. A key pasted into the settings is still checked there. A build served from anywhere but the site does both.

`npm run dev:phone` starts the same server on 127.0.0.1, where a phone plugged in over USB can reach it ([testing.md](testing.md#performance)).

| Command                    | Does                                                                                                                                                       |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm test`                 | Every test project: pure TypeScript in node, rendering specs in headless Chromium                                                                          |
| `npm run test:node`        | The node specs alone. Needs no Chromium, so it can run beside a browser run                                                                                |
| `npm run test:browser`     | The rendering specs alone, in headless Chromium                                                                                                            |
| `npm run test:a11y`        | The accessibility specs: axe over every example, the themes' contrast, the keyboard flows                                                                  |
| `npm run test:a11y:themes` | axe over every example in every theme, their contrast reported. Not part of `npm test`                                                                     |
| `npm run test:vscode`      | The VS Code UI tests, in a real VS Code ([below](#ui-tests))                                                                                               |
| `npm run bench`            | Every benchmark (`*.bench.ts`). Prints timings, never fails                                                                                                |
| `npm run check`            | svelte-check over everything, then the packages again without Node's types, on TypeScript 7 ([below](#two-typescripts)). Runs all at once, times each step |
| `npm run lint`             | prettier, ESLint with type-aware rules, and jscpd, all at once, each timed. Prettier only warns. See below for jscpd                                       |
| `npm run lint:fast`        | The same without the rules that need types (`eslint.fast.config.js`), about 4x faster. For several agents at once                                          |
| `npm run audit`            | npm audit, less the advisories `audit-reviewed.json` lists. See below                                                                                      |
| `npm run format`           | prettier --write over everything                                                                                                                           |
| `npm run examples`         | Rewrites the generated examples                                                                                                                            |
| `npm run big-orders`       | Writes a million orders (or `-- 300k`) as JSON and CSV into `.scratch/big-orders/`, with the link that opens each                                          |
| `npm run i18n`             | Writes the UI catalogs' JSON from their YAML                                                                                                               |
| `npm run build`            | The web app, into `apps/web/build/`                                                                                                                        |

- **jscpd** fails on copied code that `.jscpd-baseline.json` doesn't list.
  - It finds blocks of 6 lines or more copied as they are, and functions with the same syntax tree under other names (`similarity`, specs left out).
  - It lists only the clones the baseline doesn't know. `npx jscpd --update-baseline` accepts the ones left: only for code that means something different and has the same shape.
  - `.jscpd.json` skips each plugin's `i18n/index.ts`. Vite reads `import.meta.glob` only where it is written, so every plugin has to write the same call itself.
- **`npm run audit`** skips the advisories that `audit-reviewed.json` lists, each with the reason it doesn't apply here. It fails on any other advisory. Upgrade past a new one, or review it and add it to that file.

### Accessibility

`packages/shipped/src/accessibility*.svelte.spec.ts` run axe (Deque's checker) against WCAG 2.2 A and AA. They check every example in the color-blind-safe theme, the one that promises AA contrast, in light and dark. They also check what a reader opens: menus, dialogs, the searches and the outline.

- A violation fails the spec unless its `KNOWN` list names it, with the reason it is still open.
- Color contrast is not failed. It is reported in the test's annotations (`--reporter=verbose`).

The keyboard flows are in `packages/viewer/src/render/keyboard.svelte.spec.ts`. Each one closes with focus back where it was. They cover:

- a table's menus and filter
- the document search
- the outline as a tree
- a table's rows as one Tab stop

`npm run test:a11y` runs these specs, together with the themes' contrast spec. To check contrast in the running app, run `node scripts/check-contrast.ts`.

### Benchmarks

`npm run bench` runs every benchmark. The formatting and search benchmark runs on the 100,000-row example:

```sh
npx vitest bench --run packages/core/src/infer/infer.bench.ts
```

This one validates 100,000 rows against a JSON Schema, in node and in Chromium. `--reporter=verbose` prints the table:

```sh
npx vitest bench --run --reporter=verbose packages/core/src/infer/validate.bench.ts
```

## The web app's parts

`apps/web` serves the landing page at `/` and the app at `/app`. [apps/web/AGENTS.md](../apps/web/AGENTS.md) says where each part lives, such as the app page, opened files, the editor and the exported page's renderer.

### Open with, from the system

The installed app is listed in the system's **Open with** menu for the kinds of file that `file_handlers` names in `apps/web/static/manifest.webmanifest`. The page takes each launch's files from `window.launchQueue`.

To try it:

1. Install the app from the dev server, in Chrome or Edge, with the install button in the address bar. `localhost` counts as secure.
2. Right-click a `.csv` in Explorer → Open with → Arbitrary UI.

The system learns the list of file kinds when the app is installed. After changing it, uninstall and install again, rather than wait for the browser to read the manifest anew.

No test drives the system's own menu. `page.svelte.spec.ts` hands the page files as a launch would.

## Examples

The examples in the picker live in category folders of `packages/examples/src/`. Each has its aui file, CSS and schema beside it.

- **A category is what you want to do with a file**: shape a table, set options, read an API response, compare, chart, open another format. Each lesson has one example; a second one that teaches it again goes.
- **`fixtures/` never shows in the picker.** It holds files specs and scripts open by name: stress files, the 100,000-row table, and the halves of examples merged into one.

Most are written by `npm run examples` (`scripts/generate-examples.ts`). Edit the script, not the files, and run it again. [packages/examples/AGENTS.md](../packages/examples/AGENTS.md) says how a file becomes an example, and how to add one.

## Deploying

The site goes live with a release ([Releasing](#releasing)), not with a push to `main`. Cloudflare Pages serves it at https://ui.arbitrary.one/, with the landing page at `/` and the app at `/app`.

- **Pages builds `production`**, its production branch. The release workflow moves that branch to the release's tag once you run it from the tag and the checks pass. Nobody pushes to it by hand.
- **A push to `main` builds a preview**: Pages builds every other branch as a preview deployment, at `main.arbitrary-ui.pages.dev`. It doesn't wait for CI.
- **CI** ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs on every push to `main`.
  - It runs `npm run check`, `npm run lint`, `npm run audit` and what `npm test` runs, as jobs side by side, and reports. The node specs are one job, and the browser specs are split over several (`--shard`), so only those install Chromium.
  - The release workflow runs it again as its gate.
  - A push to `main` whose commit carries a `v*` tag skips the checks, because the tag's own run checks that commit.
- **Pages runs the build command** set in its project settings (`npm run build`). It serves `apps/web/build`, which it reads from `wrangler.jsonc` at the repo's root.
- **Nothing uploads a build from this machine.** A local build would carry whatever sits in the examples folder, gitignored or not.
- **Error-reporting headers:** Pages adds Cloudflare's `NEL` and `Report-To` headers to every response. A Response Header Transform Rule on the `arbitrary.one` zone removes them. `arbitrary-ui.pages.dev`, Cloudflare's own domain, still sends them, so link only the custom domain.
- **The old address** https://arbitrary-ui.idempotent.space/ redirects to the same path on https://ui.arbitrary.one/, by a Redirect Rule on the `idempotent.space` zone. Pages exported before the move link the old address, so the rule stays.
- **To roll back**, promote an earlier deployment in the Pages project's Deployments list. Then fix forward on `main` and release again.

## Releasing

The site, the VS Code extension, the browser extension and the command line ship together, all with one version, from a `v*` tag. The extensions and the command line also go to the stores set up below ([The stores](#the-stores)).

```sh
npm run release -- 0.2.0   # writes 0.2.0 into each manifest and CHANGELOG.md, commits, checks, tags v0.2.0
npm run ship               # pushes main and the tag, waits for the tag's checks, runs the release
```

1. **`npm run release`** does everything on this machine and nothing else.
   - It writes the version into each manifest and turns CHANGELOG.md's Unreleased into it.
   - It builds the Orca plugin into `apps/orca/plugin/`, the folder Orca installs from the tag.
   - It commits those files alone as "Release 0.2.0".
   - It lists that commit's plugin as the newest release in `orca-catalog.json` and commits it as "Orca catalog lists 0.2.0". This step needs the `orca` command on your PATH.
   - It runs what CI runs on the tag: `node scripts/release.ts orca-check` (the committed plugin is exactly what the commit builds, and the catalog lists its version), `npm run audit`, `npm run examples`, `npm run check`, `npm run lint -- --fresh` (without ESLint's cache, as CI lints a tag) `npm test` and `npm run check:export` (both through the browser lock). Then it tags the commit.
   - It refuses when CHANGELOG.md has nothing under Unreleased, or when the tag exists on another commit.
   - Run it again after stopping it halfway: a step already done is skipped, such as a changelog already cut for the version or a commit already made.
   - You can read the commit and the tag before anything is pushed.
   - It doesn't take the site's pictures again. When the viewer's look changed, take them before you run it ([The site's pictures](#the-sites-pictures)).
2. **`npm run ship`** publishes what is tagged.
   - It pushes `main` and the tag. Pushing the tag runs CI's checks on it ([`.github/workflows/release.yml`](../.github/workflows/release.yml)), and nothing else.
   - It waits for those checks, and stops if they fail.
   - It runs the workflow from the tag, which is the decision to release, and follows it.
   - The workflow confirms the checks passed for that commit, without running them again.
   - Then one job releases. It runs in the `release` environment (Settings → Environments), which only `v*` tags may use. It:
     - builds every artifact and attaches them to a GitHub Release of this repository
     - moves `production` to the tag, which puts the site live
     - publishes to the stores, all but Chrome's
   - A second job submits the browser extension to the Chrome Web Store, once the site is live.
   - Options after `--` go to the workflow: `npm run ship -- -f ovsx-registration-code=<code>`.

The steps it takes by hand, for a release that needs one of them alone:

```sh
node scripts/release.ts version 0.2.0
git commit -am "Release 0.2.0"
npm run tag
git push origin main v0.2.0
gh workflow run release.yml --ref v0.2.0
```

### The changelog

[CHANGELOG.md](../CHANGELOG.md) is one file for every part.

- **New lines:** a change you can see adds its line under `## [Unreleased]` at the top.
- **At release:** `npm run release` turns that heading into `## [0.2.0] - <today>`. It refuses when nothing is under it.
- **Before you release:** read the lines. Merge lines about one feature, and drop what a later line undid.

What reads it:

- **The web app's What's new** lists the released versions and marks the ones since your last visit. It never shows Unreleased.
- **The release notes** on GitHub are the version's lines (`node scripts/release.ts notes v0.2.0`).
- **The VS Code Marketplace** shows the whole file on the extension's Changelog tab. `npm run package:vscode` puts it into the VSIX.

Under each version, the lines sit under the part they change.

- **Order:** usually `### Everywhere` for a change to more than one part, then `### Web app`, `### VS Code`, `### Browser extension`, `### Command line`, ``### `<arbitrary-ui>` tag`` and `### Site`. Any other part may come too, such as `### Licensing`, where it reads best.
- **Empty parts:** a part with no changes has no heading.
- **The list:** `CHANGELOG_PARTS` in `packages/core/src/changelog/changelog.ts` holds the usual parts, and `changelog.spec.ts` keeps them in that order.
- **Older versions:** versions before 0.2.0 are one list.

### The version

A version is three numbers. The Chrome Web Store takes no suffix, and the VS Code Marketplace no pre-release.

`version` writes it into:

- the root `package.json`
- the four apps' `package.json`
- `package-lock.json` (through `npm version`)
- `apps/chrome/public/manifest.json` and `apps/orca/plugin-source.json`

The workflow stops when the tag and any of them differ, or when CHANGELOG.md has no lines for the version (`node scripts/release.ts check v0.2.0`).

### What the release attaches

`node scripts/release.ts pack` writes the same files into `release/`.

- `arbitrary-ui-vscode-<version>.vsix`
- `arbitrary-ui-chrome-<version>.zip`: the extension's folder, zipped for upload to the Chrome Web Store
- `arbitrary-ui-chrome-devtools-<version>.zip`: the DevTools tab alone ([Browser extension](#browser-extension))
- `arbitrary-ui-cli-<version>.tgz`
- `SHA256SUMS.txt`, read by `sha256sum -c`

### The stores

The workflow publishes the files attached to the release, so each store gets exactly what `SHA256SUMS.txt` lists. A store that isn't set up yet, with no switch variable, is skipped. No store takes a stored key: each trusts this workflow through a policy on its side.

| Store                                 | What goes there                                                 | Set in the `release` environment                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| VS Code Marketplace                   | the `.vsix`                                                     | no secret: a Trusted Publishing policy on publisher `frehu` (Marketplace publisher page) naming owner `FreHu`, repository `arbitrary-ui`, workflow `release.yml`, environment `release`; then the variable `MARKETPLACE_PUBLISH` set to `true`. For a private repository, release within 48 hours of creating the policy: its first use activates it                       |
| Open VSX (Cursor, Windsurf, VSCodium) | the same `.vsix`                                                | no token: a trusted publisher on the extension at open-vsx.org naming `FreHu/arbitrary-ui`, `release.yml` (not `.yaml`: the name must match exactly), environment `release`, then the variable `OPENVSX_PUBLISH` set to `true`. A private repository gets a one-time registration code: pass it to the first release as `npm run ship -- -f ovsx-registration-code=<code>` |
| Chrome Web Store                      | `arbitrary-ui-chrome-<version>.zip`, submitted for review       | no secret: a Google service account the job signs in as through Workload Identity Federation ([below](#the-chrome-web-store)); variables `CHROME_PUBLISHER_ID`, `CHROME_ITEM_ID`, `CHROME_SERVICE_ACCOUNT`, `CHROME_WORKLOAD_PROVIDER`, then `CHROME_PUBLISH` set to `true`                                                                                                |
| npm                                   | `arbitrary-ui-cli-<version>.tgz`, as the package `arbitrary-ui` | no secret: a trusted publisher on the package's npmjs.com settings naming this repository, `release.yml` and the `release` environment; then the variable `NPM_PUBLISH` set to `true`                                                                                                                                                                                      |

- **The first Open VSX publish is made by hand** (`npx ovsx publish <vsix> -p <token>`, a token from open-vsx.org's settings, once the `frehu` namespace is claimed): its trusted publisher is set on an extension that exists.
- **The first npm publish is made by hand** (`npm publish arbitrary-ui-cli-<version>.tgz --access public`, signed in with 2FA): a trusted publisher can only be set on a package that exists.
- **npm checks where the package was built.** A public repository's publish carries provenance, and npm refuses it unless `repository.url` in `apps/cli/package.json` names this repository (`release.spec.ts` holds it to that).
- **The first Chrome Web Store version is uploaded by hand** in its Developer Dashboard, with its listing and privacy answers. The API only updates an item that exists. `scripts/publish-chrome.ts` uploads the zip and submits it for review.
- **Chrome reviews each version** before it goes live, and takes no new one while an earlier one is in review ([Submitting to Chrome again](#submitting-to-chrome-again)). A re-run of a tag skips a store that already has that version.

#### Submitting to Chrome again

The Chrome Web Store refuses a version while an earlier one is in review. The **Chrome Web Store** job then passes with a warning on the run's page, and the version isn't submitted. Any other refusal fails the job.

Once the review ends, run that job again. It takes the zip from the GitHub Release, and nothing else runs:

- **On GitHub:** open the release's run under Actions, point at **Chrome Web Store** in the list of jobs, and click its re-run button.
- **From a terminal:**

  ```sh
  gh run list --workflow release.yml --event workflow_dispatch --branch v0.2.0   # the run's ID
  gh run view <run-id> --json jobs --jq '.jobs[] | "\(.databaseId) \(.name)"'     # the job's ID
  gh run rerun --job <job-id>
  ```

GitHub lets you run a job again for 30 days. After that, run the whole workflow from the tag: the site and the other stores already have that version and are skipped. If a newer version has been released since, submit that one instead.

#### The Chrome Web Store

The Chrome job signs in to the store's API as a Google service account, with no key stored anywhere. Google's Workload Identity Federation trusts the job's GitHub OIDC token, as npm does, and only from this repository's `release` environment. You set it up once:

1. **A Google Cloud project** with these APIs enabled: Chrome Web Store API, IAM Service Account Credentials API, Security Token Service API.
2. **A service account** in that project, with no roles. Add its email in the Developer Dashboard, Publisher → Settings: a publisher takes one service account.
3. **A Workload Identity pool** (IAM → Workload Identity Federation) with an OIDC provider:
   - issuer `https://token.actions.githubusercontent.com`
   - attribute mapping `google.subject` = `assertion.sub`
   - condition `assertion.repository_id == "1448043098" && assertion.environment == "release"`: the repository by its ID, which survives a rename
4. **Let the pool act as the account**: on the service account's Principals with access, grant **Workload Identity User** to `principal://iam.googleapis.com/projects/<number>/locations/global/workloadIdentityPools/<pool>/subject/repo:FreHu@5097067/arbitrary-ui@1448043098:environment:release`. That is the job's `sub`: this repository's tokens use GitHub's immutable subject, with the owner's and the repository's IDs (`gh api repos/FreHu/arbitrary-ui/actions/oidc/customization/sub` shows its prefix).
5. **The `release` environment's variables**:
   - `CHROME_PUBLISHER_ID`: Publisher → Settings in the Dashboard
   - `CHROME_ITEM_ID`: the extension's ID, on the item's Package tab
   - `CHROME_SERVICE_ACCOUNT`: the account's email
   - `CHROME_WORKLOAD_PROVIDER`: `projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>`
   - `CHROME_PUBLISH`: `true`

The project number is on the project's dashboard, not its ID. A wrong condition or subject fails at the token exchange, with Google's message in the step's log.

### Notes and re-runs

- You can release a tag again, or release while the checks fail for reasons that aren't the release's: run the workflow from the tag again, with **skip-checks** ticked if needed (`gh workflow run release.yml --ref v0.2.0 -f skip-checks=true`). Releases are immutable: an existing release keeps its files, and the stores get those same files.
- `production` only moves forward. Releasing an older tag again fails at the step that moves the site; roll the site back in Pages instead (above).
- As with the site, a release is built in CI only. A local `pack` is for trying the files.

### Installing from a release

Download the files from the [releases page](https://github.com/FreHu/arbitrary-ui/releases), or with `gh`:

```sh
gh release download -R FreHu/arbitrary-ui -p '*.vsix' -p '*.tgz' -p 'arbitrary-ui-chrome-[0-9]*.zip' -D arbitrary-ui-release
code --install-extension arbitrary-ui-release/arbitrary-ui-vscode-<version>.vsix
npm install -g ./arbitrary-ui-release/arbitrary-ui-cli-<version>.tgz
```

Without a tag, `gh release download` takes the latest release.

Chrome installs an extension from outside its store only unpacked. Unzip the `.zip` and **Load unpacked** it as in [Browser extension](#browser-extension).

## Exported pages

`npm run build:export` builds the renderer that an exported page carries, into `apps/web/static/export/` (gitignored). `npm run dev` and `npm run build` run it first. `npm run dev:export` rebuilds it on change.

The renderer leaves out what only a host gives a page a way to, such as the editing field and the outline. `vite.export.config.ts` lists those modules (`scripts/left-out.ts`). The build fails when an entry matches no import any more. A page that reaches one throws an error that names it: take the entry off the list when you give exported pages that feature.

The site's own pages show data through the `<arbitrary-ui>` tag, as a customer's page would. `npm run build:tag -w @arbitrary-ui/web` builds the tag's script into `apps/web/static/embed/` (gitignored), without the demo page (`--mode site`). `npm run dev` and `npm run build` run it first. It builds beside, in `apps/web/.embed-next/`, then moves the files over (`scripts/replace-dir.ts`), so a dev server serving the folder never meets it empty or half-written.

- `npm run check:export` builds the renderer, exports an example and opens the file with the network cut off. It fails unless the page shows the rows the app shows, sorts and prints them, and shows them once after a browser saved it twice over. A copy that is cut off or changed has to say that it is damaged. `npm run release` and CI run it.
- `node scripts/measure-export-size.ts` breaks down what the page adds on top of the data. Given data files, it exports each with the built command line and says how large its page is.

A page holds these elements, in this order:

- **`#au-fonts`**: the fonts, inline. They are packed already. By default that is only the one formulas take script letters from: the text is in the fonts of whoever opens the page.
- **`#app`**: where the document shows. The page is blank until then, in the color scheme it will draw in.
- **`#au-doc`**: the document and its settings as JSON, packed by column and then gzipped. A document that is smaller gzipped alone is stored so. `--readable-data` leaves it as text.
  - `format.ts` in `packages/core/src/infer/json-columns/` describes the packing. It works on the JSON text, so unpacking gives back the same text, character for character.
  - The export unpacks what it packed and compares. A page never goes out with data that reads back differently.
  - A page carries the code that reads it, so the format can change without breaking pages exported before. Nothing else reads a page's data back.
- **`#au-css` and `#au-code`**: the renderer's styles and code, gzipped.
- **The loader**, a short script. It waits up to a second for the fonts, because charts measure their text. Then it puts the styles in and runs the code, both at once.
- **The files the document names**, one script each.
- **`#au-end`**: the last element. A short script at the top looks for it once the page has loaded. Without it, the file was cut off, and the page says that it is damaged. It says so too when something in it can't be unpacked.

A browser that saves the open page stores what was drawn too. `asExported` (`export/page.ts`) clears it when the copy opens.

## Command line

```sh
npm run build:cli   # apps/cli/build/cli.mjs, with the export renderer built in
npm run pack:cli    # the same, and apps/cli/build/arbitrary-ui-cli-<version>.tgz
```

`build:cli` runs `build:export` first, so the command carries the renderer of the commit it was built from. The renderer's own notices and SBOM go into `build/export-renderer/`. [cli.md](cli.md) says how to use it.

## The `<arbitrary-ui>` tag

```sh
npm run build:element   # apps/element/build/arbitrary-ui.js and its chunks/, the demo page
npm run demo:element    # the same, then serves the demo at http://localhost:5331/
```

The build is an ES module, its stylesheet and workers inside it. Its fonts are files in `assets/`, fetched by the alphabets a page uses. Code a plugin loads with `import()` (a file reader, the math renderer) becomes a chunk in `chunks/`, fetched when a document needs it. [embedding.md](embedding.md#the-arbitrary-ui-tag) says how to use it.

## Browser extension

```sh
npm run build:extension
```

1. Open `chrome://extensions` and turn on Developer mode.
2. Click **Load unpacked** and pick `apps/chrome/build/extension`.
3. Click the toolbar button on any site to open the panel.

### What it may read

`apps/chrome/public/manifest.json` gives it no site at install. There are three ways in, and each is your own doing:

- **The toolbar button.** A click lends the extension the tab (`activeTab`) until the tab leaves the site. The panel puts the page scripts in then (`putIn` in `SidePanel.svelte`).
- **Show in Arbitrary UI… in the page's right-click menu.** The click lends the tab the same way. `background.js` opens the panel, puts in the page scripts and then the picker (`pick.js`), which hands the selection or a clicked block to `relay.js`.
- **Reload to capture.** A lent tab's scripts go in after its page has started, so a reload can't be read from its first response. **Reload to capture** on such a tab grants its site first (`captureFromStart`).
- **On for every site.** This grants all sites (`optional_host_permissions`, asked with `chrome.permissions.request`).

`background.js` registers the page scripts for exactly the granted sites, to run from a page's start.

Both prompts are the browser's own. After a change to the manifest, read them by hand, in Chrome and in Edge.

[apps/chrome/AGENTS.md](../apps/chrome/AGENTS.md) says how a capture travels from the page to the panel, and where each part lives.

### The DevTools build

`npm run build:extension:devtools` builds the DevTools tab alone into `apps/chrome/build/extension-devtools`. It has no side panel and no page scripts, and its manifest asks for nothing.

### Working on it

Load the folder once and run `npm run dev:extension`. It rebuilds on every change, and the loaded extension picks up the rebuild by itself.

- A change to the panel reloads the panel.
- A change to `apps/chrome/public/` (page scripts, manifest) reloads the whole extension, which closes the panel. Open tabs need a reload to get the new page scripts.

### Checking it

`npm run try:extension` builds it and checks it end to end in Chromium against fake sites, one granted and one not.

- **Checked by hand:** Playwright can't click the toolbar button, open the page's right-click menu or answer the browser's question. Check those three steps yourself.
- **The granted site** is written into a copy of the build's manifest instead (`scripts/lib/extension.ts`).
- **The picker** runs in a real page in `apps/chrome/src/pick.svelte.spec.ts`.

`node scripts/measure-extension-cost.ts` measures what the extension adds to a page that fetches large JSON. It measures three cases:

- on a site that isn't granted (should match no extension)
- on a granted site without a panel (should match no extension)
- with a panel watching

## VS Code extension

```sh
npm run build:vscode
```

Press F5 in this repo ("VS Code extension"). A VS Code window opens with the extension loaded, on the examples: the app's and each built-in plugin's, as the folders of `.vscode/examples.code-workspace`.

To install it in your own VS Code, build a VSIX and install that:

```sh
npm run package:vscode             # builds, then writes apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix
code --install-extension apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix
```

How the VSIX is packed:

- **What it holds:** `apps/vscode/.vscodeignore` decides. It keeps the build, the manifest, the extension's own README with the images in `media/`, the root's changelog and license, and the icon.
- **Its ID:** `scripts/package-vscode.ts` packs a staged copy whose `name` is `arbitrary-ui`, so the ID is `frehu.arbitrary-ui`. The workspace package is named `arbitrary-ui-vscode`, because the command line's npm package holds `arbitrary-ui`.
- **No `node_modules`:** the workspace packages are bundled into the build, so it packs none (`--no-dependencies`).

### UI tests

```sh
npm run test:vscode                # builds, then runs apps/vscode/ui-tests/*.uitest.ts in a real VS Code
```

They check that the extension works as the web app does, with VS Code in place of the editor and the sidebar:

- A file opened from the Explorer or the editor's title shows beside it.
- The preview follows the active file and its saves.
- Aui files and CSS files apply.
- The cursor and Alt+click point between editor and preview.
- Files picked, or a folder, combine into one comparison.

The viewer's own behavior, such as sorting, filtering and formats, is the component specs' job, not theirs.

The first run downloads a pinned VS Code into `.vscode-test/`. Every session is recorded to `screenshots/vscode-ui-tests/<session>.webm`. A failing test also leaves `<test>.failed.png` there.

[apps/vscode/AGENTS.md](../apps/vscode/AGENTS.md) says how the harness works, how to run one test, and which timings each run keeps.

## Orca plugin

```sh
npm run build:orca                 # apps/orca/build: the plugin folder Orca loads
```

Orca's command line ships with the app, in its `resources/bin` folder (`orca.cmd` on Windows). Load the build as a development plugin and approve the access it prints:

```sh
orca plugin dev load apps/orca/build                      # prints the access and an --approve fingerprint
orca plugin dev load apps/orca/build --approve <fingerprint>
orca plugin open local.arbitrary-ui --editor <file>       # opens a file with it
orca plugin shot local.arbitrary-ui --editor <file> --out shot.png
```

Orca reloads it when the build changes. A new capability or file type asks for a new approval.

How the plugin is laid out:

- **The page:** the VS Code preview's toolbar, stylesheet and reading (`apps/vscode/src/webview/`), on Orca's colors and editor font (`apps/orca/src/orca.css`).
- **The manifest:** `apps/orca/plugin-source.json` lists the file types as pages, each with its suffixes. The build writes one editor a page into the plugin's manifest, with a page that names the type ([`plugin-files.ts`](../apps/orca/src/plugin-files.ts)). Orca never tells an editor the file's name, and the viewer reads markdown, YAML, TOML, CSV and XML by it.
- **Orca's limits:** at most 16 editors a plugin and 32 suffixes an editor. [`plugin-files.spec.ts`](../apps/orca/src/plugin-files.spec.ts) fails past them.

Orca's directory lists a plugin from a version tag of a public repository. Each release commits the built plugin into `apps/orca/plugin/` for it, and the tag's checks rebuild the plugin and fail when the committed one differs. The source manifest is named `plugin-source.json`, so the directory finds only the built `orca-plugin.json`.

The directory looks for `orca-plugin.json` only at the root or one folder down. `orca-catalog.json` at the repository's root points it to `apps/orca/plugin/` through `source.path`. The directory then checks only that folder, so the Parquet and sound files the specs read don't count as binary files the plugin bundles. `node scripts/release.ts orca-catalog` rewrites the catalog from HEAD's plugin; `npm run release` runs it. Only the newest release lists the listing images: Orca checks each release's image hashes against the files in the working tree, so an earlier release listing them would fail once the images change.

## Plugins

[plugins.md](plugins.md) covers why plugins exist, what a plugin may and may not do, the hooks, how to add or leave one out, and the backlog. Music (`packages/music`) is the worked example of each hook.

## Images for the site, the store pages and docs

`npm run screenshots` records the images and GIFs that the Marketplace page, the Web Store listing and the docs show. Each one is a scene in `scripts/screenshots/scenes/`, so you can record it again after the UI changes.

- **VS Code scenes** run in the same pinned VS Code as the UI tests, in its dark theme, on copies of the examples.
- **Chrome scenes** load `build/extension` on a made-up shop: `apps/chrome/test-site/`, served by `scripts/lib/test-site.ts` with no server and no network.
- **Callouts** come from the annotation library in `scripts/screenshots/lib/`, copied from FreHu/annotated-screenshots (MIT).

```sh
npm run build:vscode && npm run build:extension
npm run screenshots                        # every scene, into screenshots/media/ to look at
npm run screenshots -- open-preview        # one scene
npm run screenshots -- --publish           # each where its scene says, in the repository
```

A GIF's frames also land in `screenshots/media-frames/<scene>/`, since image viewers often show only a GIF's first frame.

Where a scene publishes:

- **The extension's images** go to `apps/vscode/media/`, which the VSIX carries.
  - The README links them by relative path, so they show on GitHub and in your editor.
  - The Marketplace shows README images only from an `https` address, not from the VSIX. VS Code shows the Marketplace's copy.
  - So the site serves the same files at `/vscode/media/` (`vscodeMedia` in `apps/web/vite.config.ts`).
  - `npm run package:vscode` rewrites the README links to there (`--baseImagesUrl`, from core's `SITE`). With the rewrite, vsce also refuses SVG images and images over `http`.
  - `readme.spec.ts` checks each image is in `media/`, so the site has it.
- **The Web Store's screenshots** go to `apps/chrome/store/`, for uploading with the listing. The extension doesn't carry them.

### The site's pictures

The home page's first screen shows the product in pictures, not the live viewer, so its first paint waits for nothing. Take them again after the viewer's look changes, before a release. Both scripts need the dev server.

```sh
npm run hero-frames           # apps/web/static/hero/: the hero's frames
node scripts/og-image.ts      # apps/web/static/og.png: the picture a link to the site shows
```

- **The hero's frames** show a price list (`fixtures/price-list-changes/` among the examples) in the `<arbitrary-ui>` tag: as it opens, sorted, grouped with a chart, and compared with last month's. Each is WebP, light and dark, at 1x and 2x, plus one narrower frame for phones. Their words and alt texts are in `hero-frames.ts`, beside the page.
- **The link picture** is the first screen, light, with the hero's still frame. Take it after the frames.
- **The app's service worker doesn't keep the frames**: the landing page isn't kept offline either.

## Checks against the running app

`scripts/` holds Playwright probes against the dev server and the built extension. They expect the dev server on port 5317.

To know a table is up, they wait for its `au:table` performance mark (`tableShown` in `scripts/lib/app.ts`), not for text on the page. The mark carries the row count. The same marks show on DevTools' Performance timeline.

- **`scripts/check-*.ts`** check that something is right. Examples: exports open and still sort, and screenshots match a baseline. The contrast check lists the failing pairs, and the print check writes PDFs to look at.
- **`scripts/measure-*.ts`** only report numbers. They cover loading, scrolling, sorting, searching, menus, a million rows, the exported page's size and opening time, what the extension costs a page, and how well encodings are guessed.
  - Each script says at its top what it takes, such as a row count or a CPU slowdown.
  - Each one answers one question while you investigate it, so no command runs them all.
  - [testing.md](testing.md#performance) says which one to reach for.
- **`node scripts/measure-encodings.ts`** measures the encoding detector on its corpus.
  - Short texts fool it. A Czech two-sentence text is guessed right at low confidence, and German in Mac Roman wrong at high confidence.
  - DOS code pages (CP852, CP850) can't be read at all, because browsers don't decode them.

## Patched dependencies

`patches/` holds changes to installed packages, made with [patch-package](https://github.com/ds300/patch-package). `npm install` and `npm ci` apply them afterwards (`postinstall`). An install fails when a patch no longer applies, which happens when that package is upgraded. One more change, to Svelte's types, is made by a script instead ([Two TypeScripts](#two-typescripts)).

- To change a patch, edit the package's files in `node_modules/`, then run `npx patch-package <package>`. It rewrites the patch file.
- A patch says in the `AGENTS.md` of the package that needs it what it changes and why: `hyparquet` in [packages/parquet/AGENTS.md](../packages/parquet/AGENTS.md), `json-p3` in [packages/core/AGENTS.md](../packages/core/AGENTS.md). The one for Vitest's Playwright provider, which only the specs use, is in [testing.md](testing.md).
- Vite keeps a copy of each dependency for the dev server and the browser specs (`node_modules/.vite/`). Changing a patch's files by hand doesn't refresh that copy: delete `node_modules/.vite/` after it, or the specs run against the old code.
- A patch reaches only the files it changes. A package whose `browser` field names another file, such as a minified copy, needs a resolver pointing at the patched one.
- A patch is a stopgap: each one is also proposed upstream, and dropped once upstream ships it. The exception is a patch for behaviour upstream's spec intends, such as `json-p3`'s doubles: it stays local, and its `AGENTS.md` note says so.

## Two TypeScripts

`npm run check` runs on TypeScript 7, which is about three times as fast. ESLint and `scripts/repo/node-types.spec.ts` run on TypeScript 6, because they use its JavaScript API.

- **7** is installed as `@typescript/native`, an alias of the `typescript` package. svelte-check looks for it under that name with `--tsgo`. It reads components through `@sveltejs/ts-content-mapper`, which `contentMappers` in `tsconfig.base.json` and `apps/web/tsconfig.json` name.
- **6** is `typescript`. It can go once typescript-eslint accepts 7 and the spec reads 7's API. Until then, keep it below 6.1, which is what typescript-eslint takes.

> [!NOTE]
> svelte-check calls its TypeScript 7 support experimental.

**When 7 reports an error you don't believe**, set `TYPESCRIPT` in `scripts/check.ts` to 6 and run the check again. Nothing else changes. Leave it at 6 if 7 is wrong, and report the case to [language-tools](https://github.com/sveltejs/language-tools/issues).

Two things are set up for 7:

- **Svelte's catch-all module is blanked at install.** Svelte's types declare `*.svelte` as a component of any shape. svelte-check on 7 removes that from the installed file, so that a missing component is an error. A lint running at that moment would read the file half-way between two states. So `scripts/blank-svelte-types.ts` removes it after every `npm install`, the same way, and a check finds nothing left to change.
  - The install fails when Svelte no longer declares it where it did. Look at what svelte-check then does to the file, and change the script to match or drop it.
  - In a `.ts` file, ESLint's type-aware rules see a component as `any`. They still catch a promise nobody handles next to one. A promise that a component itself exports goes unseen, as it did before.
- **Route files say the type of what they export.** 6 types `load` or `prerender` in a `+page.ts` by the file's name; 7 doesn't. `scripts/repo/route-types.spec.ts` fails on an export without a type.

## Held-back versions

A dependency held below its latest release names why, and when to lift it, in the `AGENTS.md` of the package that uses it. Upgrade it only then. Each one is pinned exactly and listed in `scripts/repo/held-versions.spec.ts`, which fails when its package, the lockfile or the installed copy names another version.

- `micromark` stays at 4.0.2 until a release fixes 4.0.3's slowdown on block quotes and lists: [packages/core/AGENTS.md](../packages/core/AGENTS.md).

## Vendored code

Code copied from another project into ours lives in a package's `src/vendor/<name>/`, which we change as our own. Today that is PapaParse's string parser, in `packages/core/src/vendor/papaparse/` ([packages/core/AGENTS.md](../packages/core/AGENTS.md) says why and what changed).

- The folder holds the project's `LICENSE` and a `package.json` naming the project, the version it was copied from and its license. `scripts/licenses.ts` reads it as it reads an installed package's, so the notices and the SBOM name it.
- Upstream's fixes don't arrive by themselves. Before a release, check the project's changelog for fixes to the part we copied.
- PapaParse's own test cases for the options we keep run as `vendor/papaparse/papaparse.spec.ts`. `node scripts/papaparse-cases.ts <tag>` fetches them again from a release: run it when upstream fixes the parse path, then port the fix until the new cases pass.
- `vendor/papaparse/papaparse-oracle.spec.ts` parses random CSV-like text with the vendored parser and with `oracle-5.7.2.js`, PapaParse as the product used it before vendoring, and fails where they read differently. A change made on purpose adds an entry to its `intended` list, as narrow as the change: each entry is a place a regression could hide.

## Licenses

Every build runs `scripts/licenses.ts`. It fails on a shipped package whose license isn't on its allowlist. It writes these into the output:

- `THIRD-PARTY-NOTICES.txt`
- `sbom.cdx.json`, a CycloneDX SBOM of what that build ships
- `LICENSE.md`

Who needs a commercial license, and what it covers, is on [the licensing page](https://ui.arbitrary.one/business#licensing).
