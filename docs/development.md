# Development

How to run, build, release and maintain Arbitrary UI. It is for whoever changes the code, person or agent.

- **The everyday commands, and which checks to run when:** [AGENTS.md](../AGENTS.md#commands)
- **Where the code is, and its rules:** the `AGENTS.md` of each package and app
- **Specs, accessibility checks and measuring speed:** [testing.md](testing.md)

## Running

You need Node 24 or later.

```sh
npm install
npm run examples   # once on a fresh clone: writes the gitignored huge example
npm run dev        # http://localhost:5317: the landing page, the app at /app
```

- **Svelte DevTools** are at http://localhost:5317/.svelte-devtools/. The first visit asks for a code that the dev server prints. An agent reads the same data as `.claude/skills/svelte-devtools/SKILL.md` says.
- **`/dev/formula`** tries the formula box against an example. Pages under `/dev/` exist on the dev server only.
- **The license notice doesn't show** on the dev server. To see it, serve a build.
- **On a phone over USB**, run `npm run dev:phone` ([testing.md](testing.md#on-an-android-phone)).

### Two checks that fail on more than your change

- **jscpd** (in `npm run lint`) fails on copied code: 6 lines or more, or a function with the same shape under other names. Move the copy into one shared function. `npx jscpd --update-baseline` accepts what is left, for code that has the same shape and means something else.
- **`npm run audit`** fails on any advisory that `audit-reviewed.json` doesn't list, in the repository's lockfile or `.github/ovsx`'s. Upgrade past it, or add it to that file with the reason it doesn't apply here.

### Code nothing uses

`npm run unused` lists files, exports and dependencies that nothing uses, with [knip](https://knip.dev). `npm run release` runs it before it tags, and stops on a finding. No commit waits for it, so an export may land before its first use.

- **Delete what it lists**, with the specs that only test it. When it is used where knip can't see, add it to `knip.config.ts` with a comment that says what uses it.
- **It doesn't see** a component's prop that no caller passes, a class's unused method, or a branch no host can reach.

### When lint passes here and fails in CI

ESLint's cache keeps old verdicts on files a changed type affects, until they change too. `npm run check` has no cache. CI keeps the cache between pushes, but a tag push lints from scratch, and so does `npm run lint -- --fresh`.

### Open with, from the system

To try the system's **Open with** menu:

1. Install the app from the dev server, in Chrome or Edge, with the button in the address bar.
2. Right-click a `.csv` in Explorer and pick **Open with**, then Arbitrary UI.

After you change `file_handlers` in `apps/web/static/manifest.webmanifest`, uninstall the app and install it again. The system learns the list only at install.

## Examples

`npm run examples` writes most of the examples in `packages/examples/src/`. Edit the generator (`scripts/generate-examples.ts`), not the files. [packages/examples/AGENTS.md](../packages/examples/AGENTS.md) says how to add one.

## Deploying

Cloudflare Pages serves the site at https://ui.arbitrary.one/. It goes live with a release.

- **`next`** is where work is committed. It is pushed to `origin` once per batch of work, as a backup. Nothing runs on it there.
- **`main`** on `origin` holds the last release. It moves only when `npm run ship` pushes it, which also builds a preview at `main.arbitrary-ui.pages.dev`. The preview doesn't wait for CI.
- **[CI](../.github/workflows/ci.yml)** runs on a push to `main` and on a release's tag. Between releases, the suite runs on your machine (see [the tests](testing.md)).
- **`production`** is the branch Pages serves. The release workflow moves it to the release's tag. Don't push to it by hand.
- **Don't upload a build from your machine.** It would carry whatever sits in the examples folder, gitignored or not.
- **To roll back**, promote an earlier deployment in the Pages project's Deployments list. Then fix on `next` and release again.

Two rules are set in Cloudflare, not in this repository:

- **A Response Header Transform Rule** on the `arbitrary.one` zone removes the error-reporting headers that Pages adds (`NEL`, `Report-To`). `arbitrary-ui.pages.dev` still sends them, so link only the custom domain.
- **A Redirect Rule** on the `idempotent.space` zone sends the old address, https://arbitrary-ui.idempotent.space/, to the new one. Keep it: pages exported before the move link there.

## Releasing

Every part ships together, with one version, from a `v*` tag.

```sh
npm run release -- 0.2.0   # version, commits, checks, tag. Nothing leaves the machine
npm run ship               # moves main to the tag, pushes both, waits for the checks, publishes
```

Before you start:

1. Have the tests pass on the commit you release from, on your machine or in CI. Nothing checks that you did: `npm run ship` publishes only once the tag's checks pass, but the code and the tag are public by then.
2. Draft the changelog ([below](#the-changelog)). The release refuses when nothing is under `## [Unreleased]`.
3. Add the missing translations with the `translate` skill. The checks fail without them.
4. If the viewer's look changed, take [the site's pictures](#the-sites-pictures) again.
5. Have the `orca` command on your PATH.

**`npm run release`** writes the examples again and makes two commits, "Release 0.2.0", with any example that came out different, and "Orca catalog lists 0.2.0". Then it looks for [code nothing uses](#code-nothing-uses), runs what CI leaves out, the time limits and the translations, and tags. If it stops halfway, fix the cause and run it again: it skips what is done. Look at the commits and the tag before you ship.

**`npm run ship`** pushes, waits for the tag's checks, and runs [the release workflow](../.github/workflows/release.yml) from the tag. Each step is a job in the run's graph:

1. **Build** confirms that the tag's checks passed, and builds every artifact.
2. **GitHub Release** attaches them.
3. **Site** moves `production` to the tag, which puts the site live.
4. **[The stores](#the-stores)** each have a job. One that fails doesn't stop the others.

After a release, [our page in Orca's directory](https://orca.dev/plugins/frehu/arbitrary-ui) says whether the version is listed, and why not.

**It ships only from the tagged commit.** With commits on top of the tag, it stops before it pushes: release the next version. After a failed or cancelled release, run it again on the tagged commit.

> [!WARNING]
> `npm run ship` can't be taken back. A GitHub Release never changes once published, and npm never takes a version twice.

To run the steps one by one:

```sh
node scripts/release.ts version 0.2.0
npm run examples                        # commit what it changes too
git add CHANGELOG.md package.json package-lock.json apps/{vscode,chrome,cli,orca,dsh}/package.json apps/chrome/public/manifest.json apps/orca/plugin-source.json apps/orca/plugin apps/web/static/dsh/index.json
git commit -m "Release 0.2.0"
node scripts/release.ts orca-catalog    # after the commit: the catalog names it
git commit -m "Orca catalog lists 0.2.0" -- orca-catalog.json
npm run tag                             # what CI leaves out, then the tag
git push origin HEAD:refs/heads/main v0.2.0
gh workflow run release.yml --ref v0.2.0    # once the tag's checks have passed
```

### The changelog

[CHANGELOG.md](../CHANGELOG.md) is one file for every part. The web app's **What's new**, the GitHub Release and the Marketplace's Changelog tab all show it.

Draft it before a release with the `changelog` skill (`.claude/skills/changelog/SKILL.md`), not with each commit. `npm run release` turns `## [Unreleased]` into the version's heading, so don't write that heading yourself.

### The version

A version is three numbers, with no suffix: the stores take no other form. `node scripts/release.ts check v0.2.0` says which manifest or changelog heading doesn't match a tag.

### What the release attaches

`node scripts/release.ts pack` builds the same files into `release/`, to try them. The ones people get are always built in CI.

- `arbitrary-ui-vscode-<version>.vsix`
- `arbitrary-ui-chrome-<version>.zip`
- `arbitrary-ui-chrome-devtools-<version>.zip`: the DevTools tab alone
- `arbitrary-ui-cli-<version>.tgz`
- `dsh-arbitrary-ui-<version>.tgz`
- `SHA256SUMS.txt`, for `sha256sum -c`

### The stores

No store needs a stored key. Each one trusts this workflow, through a policy you set up on its side. A variable in the `release` environment then turns the store on. Until it is `true`, the store's job shows as skipped.

| Store                                 | Set up on its side                                        | Turned on by          |
| ------------------------------------- | --------------------------------------------------------- | --------------------- |
| VS Code Marketplace                   | a Trusted Publishing policy on the publisher `frehu`      | `MARKETPLACE_PUBLISH` |
| Open VSX (Cursor, Windsurf, VSCodium) | a trusted publisher on the extension                      | `OPENVSX_PUBLISH`     |
| Chrome Web Store                      | a Google service account ([below](#the-chrome-web-store)) | `CHROME_PUBLISH`      |
| npm, `arbitrary-ui`                   | a trusted publisher on the package                        | `NPM_PUBLISH`         |
| npm, `dsh-arbitrary-ui`               | a trusted publisher on the package                        | `DSH_PUBLISH`         |

Every policy names the owner `FreHu`, the repository `arbitrary-ui`, the workflow `release.yml` and the environment `release`. Write `release.yml` exactly: `release.yaml` never matches.

**Publish the first version by hand.** All but the Marketplace take a policy, or an update, only for an item that exists:

- **Open VSX:** claim the `frehu` namespace. Then run `npm ci --ignore-scripts --prefix .github/ovsx` and `.github/ovsx/node_modules/.bin/ovsx publish <vsix> -p <token>`.
- **npm:** `npm publish ./arbitrary-ui-cli-<version>.tgz --access public`, signed in with 2FA. The same for `dsh-arbitrary-ui-<version>.tgz`. The `./` matters: without it, npm can read a path as a GitHub repository.
- **Chrome:** upload the zip in the Developer Dashboard, with the listing and the privacy answers.

**For a private repository:**

- Release within 48 hours of creating the Marketplace policy. Its first use activates it.
- Open VSX gives a one-time code. Pass it to the first release: `npm run ship -- -f ovsx-registration-code=<code>`.

**npm refuses a package** whose `repository.url` doesn't name this repository. `release.spec.ts` checks it.

#### The Open VSX publisher

The **Open VSX** job installs `ovsx` from [`.github/ovsx`](../.github/ovsx/package.json), a folder with its own lockfile, so the job installs nothing else of the repository's. To move to another version of `ovsx` or of what it brings:

1. Set `ovsx`'s version in that `package.json`.
2. In that folder, delete `package-lock.json` and run `npm install --package-lock-only --before=<date>`. Take a date a couple of weeks back, so that no release from the last days comes in.
3. Try a publish: only a release reaches Open VSX itself.

#### Submitting to Chrome again

Chrome takes no new version while an earlier one is in review. The **Chrome Web Store** job then passes with a warning, and the version isn't submitted. Once the review ends, run that job again. On GitHub, open the release's run under Actions and click the job's re-run button. From a terminal:

```sh
gh run list --workflow release.yml --event workflow_dispatch --branch v0.2.0   # the run's ID
gh run view <run-id> --json jobs --jq '.jobs[] | "\(.databaseId) \(.name)"'     # the job's ID
gh run rerun --job <job-id>
```

GitHub allows this for 30 days. After that, run the whole workflow from the tag: it skips the stores that have the version. If a newer version is out, submit that one instead.

#### The Chrome Web Store

The job signs in as a Google service account through Workload Identity Federation. Set it up once:

1. **A Google Cloud project** with these APIs enabled: Chrome Web Store API, IAM Service Account Credentials API, Security Token Service API.
2. **A service account** in it, with no roles. Add its email in the Developer Dashboard, under Publisher → Settings.
3. **A Workload Identity pool** with an OIDC provider:
   - issuer `https://token.actions.githubusercontent.com`
   - attribute mapping `google.subject` = `assertion.sub`
   - condition `assertion.repository_id == "1448043098" && assertion.environment == "release"`
4. **Let the pool act as the account.** On the service account, grant **Workload Identity User** to `principal://iam.googleapis.com/projects/<number>/locations/global/workloadIdentityPools/<pool>/subject/repo:FreHu@5097067/arbitrary-ui@1448043098:environment:release`. `gh api repos/FreHu/arbitrary-ui/actions/oidc/customization/sub` shows the subject's prefix.
5. **The `release` environment's variables:**
   - `CHROME_PUBLISHER_ID`: under Publisher → Settings in the Dashboard
   - `CHROME_ITEM_ID`: on the item's Package tab
   - `CHROME_SERVICE_ACCOUNT`: the account's email
   - `CHROME_WORKLOAD_PROVIDER`: `projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>`
   - `CHROME_PUBLISH`: `true`

`<number>` is the project's number, not its ID. A wrong condition or subject fails at the token exchange, with Google's message in the step's log.

### Notes and re-runs

- **A job that failed:** open the release's run under Actions and click **Re-run failed jobs**. The jobs that waited for it run too. A store takes its file from the GitHub Release each time.
- **A store you have just turned on:** run the whole workflow from the tag again. Its job alone would be skipped again, as the run keeps the switches it read. The release keeps its files, and the stores that have the version pass.
- **Checks that fail for reasons that aren't the release's:** `gh workflow run release.yml --ref v0.2.0 -f skip-checks=true`.
- **An older tag can't be released again.** `production` only moves forward. Roll the site back in Pages instead.

### Installing from a release

Download the files from the [releases page](https://github.com/FreHu/arbitrary-ui/releases), or the latest with `gh`:

```sh
gh release download -R FreHu/arbitrary-ui -p '*.vsix' -p '*.tgz' -p 'arbitrary-ui-chrome-[0-9]*.zip' -D arbitrary-ui-release
code --install-extension arbitrary-ui-release/arbitrary-ui-vscode-<version>.vsix
npm install -g ./arbitrary-ui-release/arbitrary-ui-cli-<version>.tgz
dsh plugin --profile <profile> add ./arbitrary-ui-release/dsh-arbitrary-ui-<version>.tgz
```

- **Chrome:** unzip the file, then load the folder as in [Browser extension](#browser-extension).
- **The command line without installing it:** `npx --package <path to the .tgz> arbitrary-ui export …`. Without `--package`, npx runs a Windows path as a command, and Windows asks which app opens a `.tgz`.

## Exported pages

`npm run build:export` builds the renderer that an exported page carries, into `apps/web/static/export/`. `npm run dev` and `npm run build` run it first. `npm run dev:export` rebuilds it on change. The VS Code extension and the DeepSeek Harness plugin each carry a copy without the text fonts, which their builds write (`scripts/copy-renderer.ts`).

- **A page that throws an error naming a left-out module** reached something the renderer leaves out, such as the editing field. Take the module off the list in `vite.export.config.ts`.
- **`npm run check:export`** opens an exported page with the network off, and fails unless it shows and sorts what the app does.
- **`node scripts/measure-export-size.ts`** says what takes the space in a page.

A page holds, in this order: the fonts (`#au-fonts`), the place it draws in (`#app`), the data (`#au-doc`), the styles and code (`#au-css`, `#au-code`), a loader, the files the document names, and `#au-end`. Keep `#au-end` last: a page without it says that it was cut off.

The data's format may change freely. Each page carries the code that reads it, and nothing else does.

## Command line

```sh
npm run build:cli   # apps/cli/build/cli.mjs, with the export renderer built in
npm run pack:cli    # the same, and apps/cli/build/arbitrary-ui-<version>.tgz
```

The command carries the page that `arbitrary-ui mcp` shows in a chat ([apps/chat](../apps/chat/AGENTS.md)). `npm run build:chat` builds that page alone.

[cli.md](cli.md) says how to use it.

## The `<arbitrary-ui>` tag

```sh
npm run build:element   # apps/element/build/: arbitrary-ui.js, chunks/, assets/ and the demo page
npm run demo:element    # the same, then serves the demo at http://localhost:5331/
```

[embedding.md](embedding.md#the-arbitrary-ui-tag) says how to use it.

The site's own pages use the tag too. After you change it, run `npm run build:tag -w @arbitrary-ui/web`, or start `npm run dev` again, to see it there.

## Browser extension

```sh
npm run build:extension            # apps/chrome/build/extension
npm run dev:extension              # the same, rebuilt on every change
npm run build:extension:devtools   # the DevTools tab alone: apps/chrome/build/extension-devtools
```

1. Open `chrome://extensions` and turn on Developer mode.
2. Click **Load unpacked** and pick `apps/chrome/build/extension`.
3. Click the toolbar button on any site to open the panel.

With `dev:extension` running, the loaded extension picks up each rebuild. After a change in `apps/chrome/public/`, reload the open tabs too.

### What it may read

The manifest gives it no site at install, and `capture.spec.ts` holds it to that. [security.md](security.md#the-browser-extension) says how a person grants sites. After a change to the manifest, read the browser's prompts yourself, in Chrome and in Edge.

### Checking it

`npm run try:extension` builds it and checks it end to end in Chromium. Playwright can't do three things, so check them by hand:

- click the toolbar button
- open the page's right-click menu
- answer the browser's permission question

`node scripts/measure-extension-cost.ts` measures what the extension costs a page. On a site without a panel, it should cost nothing.

## VS Code extension

Press F5 in this repository ("VS Code extension"). A window opens with the extension loaded, on the examples.

```sh
npm run build:vscode     # apps/vscode/build
npm run install:vscode   # packs it and installs it into your own VS Code. Reload its windows after
npm run package:vscode   # apps/vscode/vsix/arbitrary-ui-vscode-<version>.vsix
```

`apps/vscode/.vscodeignore` decides what the VSIX holds. The extension's ID is `frehu.arbitrary-ui`, though its workspace package is named `arbitrary-ui-vscode`: the command line's npm package has the other name.

### UI tests

```sh
npm run test:vscode                      # says what each file of tests covers
npm run test:vscode -- editing typing    # builds, then runs those files in a real VS Code
npm run test:vscode -- --docker compare  # the same on Linux in a container, with no window on your screen
```

`--docker` needs Docker running. The first run downloads VS Code for Linux (360 MB) and Chromium into a volume. Pictures of failed tests go to `screenshots/vscode-ui-tests-docker/`. Without `--docker`, the window sits beyond the screen's edge, as a minimized one drops keys and hangs the tests.

On GitHub, start the **VS Code UI tests** workflow by hand: `gh workflow run vscode.yml --ref next -f files="editing typing"`, or without `-f` for all of them. A failed run offers the pictures and the log to download. No push starts it, and a release doesn't wait for it.

They cover only what VS Code itself does: opening beside a file, following it, and pointing between editor and preview. The viewer's behavior belongs in component specs.

A failing test leaves a picture in `screenshots/vscode-ui-tests/`. With `UI_VIDEO=1`, each session is recorded there too, with a pause at each step to read what it does. [apps/vscode/AGENTS.md](../apps/vscode/AGENTS.md) says how to run one test.

## Orca plugin

```sh
npm run build:orca     # apps/orca/build: the plugin folder
npm run install:orca   # builds it, loads it into your Orca and approves its access
orca plugin open local.arbitrary-ui --editor <file>
orca plugin shot local.arbitrary-ui --editor <file> --out shot.png
```

Orca's command line ships with the app, in `resources/bin` (`orca.cmd` on Windows). Orca reloads the plugin when the build changes. A new capability or file type asks for a new approval: run `install:orca` again.

- **To add a file type**, edit `apps/orca/plugin-source.json`. Orca takes at most 16 editors a plugin and 32 suffixes an editor, and `plugin-files.spec.ts` fails past that.
- **Don't edit `apps/orca/plugin/` or `orca-catalog.json`.** `npm run release` writes both, and the tag's checks fail when the plugin differs from what the commit builds.

## DeepSeek Harness plugin

```sh
npm run pack:dsh   # apps/dsh/build/dsh-arbitrary-ui-<version>.tgz
dsh plugin --profile <profile> add apps/dsh/build/dsh-arbitrary-ui-<version>.tgz
dsh web --no-open
```

DeepSeek Harness copies the package into the profile. After each change, pack and add it again. After a change to the Host half (`apps/dsh/src/host.ts` and what it imports), restart the server too.

**Don't edit `apps/web/static/dsh/index.json`.** It is the plugin index the site serves for DeepSeek Harness's **Discover**, and `npm run release` adds each version to it. `dsh-index.spec.ts` checks it against the format, as one broken rule makes Harness reject the whole file. After you change the plugin's description or icon, run `node scripts/release.ts dsh-index`.

[apps/dsh/AGENTS.md](../apps/dsh/AGENTS.md) says how the plugin is laid out. [dsh.md](dsh.md) says what it does for the reader.

## Plugins

[plugins.md](plugins.md) says what a plugin may do, and how to add one or leave one out.

## Images for the site, the store pages and docs

`npm run screenshots` records the images and GIFs of the Marketplace page and the Web Store listing. Each is a scene in `scripts/screenshots/scenes/`.

```sh
npm run build:vscode && npm run build:extension
npm run screenshots                        # every scene, into screenshots/media/ to look at
npm run screenshots -- open-preview        # one scene
npm run screenshots -- --publish           # each into the repository, where its scene says
```

- **The extension's images** go to `apps/vscode/media/`. Link them in its README by relative path. Use no SVG: the packaging refuses it.
- **The Web Store's screenshots** go to `apps/chrome/store/`. Upload them by hand with the listing.

### The site's pictures

The home page shows pictures, not the live viewer, so that it paints at once. Take them again before a release when the viewer's look changed: the first screen's, [the phone's](#the-phone-pictures) and [the chat's](#the-chat-picture).

The first screen's come from two scripts, which need the dev server. Run them in this order, as the second shows the first's picture:

```sh
npm run hero-frames           # apps/web/static/hero/
node scripts/og-image.ts      # apps/web/static/og.png: the picture a link to the site shows
```

The frames' words and alt texts are in `apps/web/src/routes/hero-frames.ts`.

#### The phone pictures

The pictures under **Wherever you need it**, the ones the browser's install dialog shows, and the phone picture in the README are taken on a phone, by hand: no script takes them.

1. Open the app in Chrome on the phone, with made-up data.
2. Take each picture upright, in light. Take `table` and `compare` in dark too. Crop off the phone's and the browser's bars.

   | Name      | What it shows                                                                        |
   | --------- | ------------------------------------------------------------------------------------ |
   | `table`   | orders as a table, with statuses, amounts and their total                            |
   | `compare` | two access tokens, one that works and one that doesn't: paste both, then **Compare** |
   | `report`  | a markdown report with a chart drawn from its own data                               |
   | `home`    | the home page                                                                        |

3. Save them in one folder as `table-light.png`, `table-dark.png` and so on.
4. Run `npm run phone-pictures -- <folder>`. It writes `apps/web/static/phone/` and `docs/media/phone-compare.webp`.
5. Check that the alt texts in `apps/web/src/routes/phone-pictures.ts` and the README, and the labels in `apps/web/static/manifest.webmanifest`, still describe them.

#### The chat picture

The picture of a file open in an agent's chat is taken by hand too. It is on the home page, in the README and in [chat.md](chat.md).

1. In a Claude chat in Orca, ask for the orders example. Take the window once in light and once in dark.
2. Crop both to the question, the answer and the whole file, to the same size.
3. Save them in one folder as `orders-light.png` and `orders-dark.png`.
4. Run `npm run chat-picture -- <folder>`. It writes `apps/web/static/chat/` and `docs/media/agent-chat.webp`.
5. Check that the alt texts in `apps/web/src/routes/chat-picture.ts`, the README and chat.md still describe it.

## Checks against the running app

These scripts drive the dev server on port 5317:

- **`node scripts/check-visual.ts`** compares screenshots of every example with a baseline ([styling.md](styling.md#checking-a-change-by-eye)).
- **`node scripts/check-contrast.ts`** lists text with too little contrast.
- **`node scripts/check-print.ts`** writes PDFs of printed examples to look at.
- **`node scripts/check-export-files.ts`** checks the zip that **Data and settings, zipped** saves.
- **`scripts/measure-*.ts`** report numbers ([testing.md](testing.md#performance)).

Each script says at its top what it takes. In a script of your own, wait for a table with `tableShown` (`scripts/lib/app.ts`), not for text on the page.

## Patched dependencies

`patches/` holds changes to installed packages, made with [patch-package](https://github.com/ds300/patch-package). `npm install` applies them, and fails when one no longer fits after an upgrade.

- **To change a patch**, edit the package's files in `node_modules/`, then run `npx patch-package <package>`.
- **Then delete `node_modules/.vite/`.** Vite keeps a copy of each dependency, and the specs would run against the old code.
- **A patch reaches only the files it changes.** A package whose `browser` field names another file, such as a minified copy, needs a resolver that points at the patched one.
- **Propose each patch upstream**, and drop it once upstream ships it. `json-p3`'s stays: upstream's behavior is intended.

What each patch does, and why: `hyparquet` in [packages/parquet/AGENTS.md](../packages/parquet/AGENTS.md), `json-p3` and `@cfworker/json-schema` in [packages/core/AGENTS.md](../packages/core/AGENTS.md), Vitest's Playwright provider in [testing.md](testing.md#when-the-specs-fail-and-the-code-is-right).

## Two TypeScripts

`npm run check` runs on TypeScript 7, which is about three times as fast (`@typescript/native`). ESLint and `node-types.spec.ts` run on TypeScript 6 (`typescript`), because they need its JavaScript API. Keep 6 below 6.1 until typescript-eslint takes a later one.

- **When 7 reports an error you don't believe**, set `TYPESCRIPT` in `scripts/check.ts` to 6 and run the check again. If 7 is wrong, leave it at 6 and report the case to [language-tools](https://github.com/sveltejs/language-tools/issues).
- **When an install fails in `scripts/blank-svelte-types.ts`**, Svelte has moved the catch-all type for `*.svelte`. The script removes it so that a missing component is an error. Look at what svelte-check now does to that file, and change the script to match or drop it.
- **Give `load`, `prerender` and the like a type in route files.** 7 doesn't work it out from the file's name. `route-types.spec.ts` fails without one.

## Held-back versions

Some dependencies are held below their latest release. The `AGENTS.md` of the package that uses one says why, and when to lift it. Don't upgrade it before then: `held-versions.spec.ts` lists them and fails.

## Vendored code

Code copied from another project lives in a package's `src/vendor/<name>/`, and we change it as our own. Keep its `LICENSE` and its `package.json` with the name, version and license: the notices and the SBOM are made from them.

Today that is PapaParse's string parser, in `packages/core/src/vendor/papaparse/`:

- **Before a release**, check PapaParse's changelog for fixes to the parser. They don't arrive by themselves.
- **To take a fix**, run `node scripts/papaparse-cases.ts <tag>` for upstream's test cases, then port the fix until they pass.
- **When you change how it reads on purpose**, `papaparse-oracle.spec.ts` fails, as it compares with the original. Add an entry to its `intended` list, as narrow as the change: a wide one can hide a regression.

## Licenses

Every build runs `scripts/licenses.ts`. It fails on a shipped package whose license isn't on its allowlist, and writes `THIRD-PARTY-NOTICES.txt`, `sbom.cdx.json` and `LICENSE.md` into the output. Widening the list is the maintainer's decision.

A build config takes its plugins from `appPlugins` in `scripts/vite-common.ts`, which puts the license check first, so a new one gets it by using it.

## The agent skill

`plugins/arbitrary-ui/` is the Claude Code plugin: the agent skill for the command line, and the server that shows files in a chat ([chat.md](chat.md)). The server's command has to stay the one the docs give (`chat-setup.spec.ts`): Claude Code drops a double by its command. `.claude-plugin/marketplace.json` lists it. [testing.md](testing.md#evals-of-the-agent-skill) says how to run its evals.
