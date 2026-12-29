# Testing

How to write, run and measure specs, in every package and app. It is for whoever changes the code. [AGENTS.md](../AGENTS.md#which-check-runs-when) says which checks to run when. A package's own `AGENTS.md` adds what is particular to it.

Run the commands from the repo root.

## Two kinds of spec

Specs sit beside the code they check.

| Spec               | Runs in           | Command                                                                                        |
| ------------------ | ----------------- | ---------------------------------------------------------------------------------------------- |
| `*.spec.ts`        | Node              | `npx vitest run --project <folder>`, for the viewer `--project viewer --project viewer-report` |
| `*.svelte.spec.ts` | headless Chromium | `npx vitest run --project browser <path>`                                                      |

`<folder>` is the package's or app's folder: `core`, `viewer`, `web`. The viewer's specs that only read tables, such as `report.spec.ts`, are in `viewer-report` (`READS_TABLES` in `vitest.config.ts`). `repo` holds the checks on the repo's own files (`scripts/repo/`). Add a path to narrow either run to one spec.

- **Put what a component computes in a module beside it**, with a Node spec: which menu items show, a chart's geometry, what a copy holds. The component keeps the DOM work, and its rendering spec checks the wiring once.
- **Test UI behavior by rendering `Preview` or `TableView`** through `packages/viewer/src/render/table-testing.ts`, not by probing a dev server. Only what a host alone shows gets a test in the real program (`apps/vscode/ui-tests/`).
- **Effects don't run in Node specs.** `$state` and `$derived` work there, but `$effect` is dropped, and `$effect.root(fn)` never calls `fn`. Test effects in a rendering spec.

### One browser run at a time

Rendering specs, `npm test` and the VS Code UI tests share one Chromium and one VS Code. When other agents may run them too, go through the lock:

```sh
node scripts/browser-lock.ts -- npx vitest run --project browser packages/viewer
node scripts/browser-lock.ts --wait 15 -- npm run test:vscode -- editing   # waits up to 15 minutes for its turn
node scripts/browser-lock.ts status                  # who holds it
```

Without `--wait`, a taken lock exits with code 75 and says who holds it. The lock frees itself when the run ends or its process dies. `npm run test:node` needs no lock.

### When the specs fail and the code is right

- **"Vite unexpectedly reloaded a test"**, and whole spec files don't load: Vite found a dependency only mid-run. Find what imports it where the scan can't see, and widen `optimizeDeps.entries` in `vitest.config.ts`. Don't add it to `optimizeDeps.include`, or the next such import slips by. To check, delete `node_modules/.vite/` and run one browser spec that failed to load.
- **"Frame was detached"** on an early click: Vitest's Playwright provider took the previous file's frame. `patches/@vitest+browser-playwright+5.1.2.patch` prevents it. Drop the patch once Vitest ships the fix ([vitest#11876](https://github.com/vitest-dev/vitest/issues/11876), [vitest#11928](https://github.com/vitest-dev/vitest/issues/11928)).
- **An example added, renamed or removed** isn't seen: delete `node_modules/.vitest-cache/`.

### How long each run took

Every run of the tests, the lint and the type check adds a line to `run-log/runs.ndjson`, which git ignores. Open it in Arbitrary UI: `run-log/runs.aui.json` beside it shows the runs as a table. To compare the runs of one command, filter by **Kind** and **Scope**. Watch mode and CI's runs aren't in it.

**One spec file runs on one page or worker**, so the longest file is the least a run can take. A full run ends with a line for each phase that names its longest file. Where that line says to split it, split it by subject, with the shared helpers in a `…-testing.ts` (`page-testing.ts` in the web app is one). `scripts/repo/spec-size.spec.ts` fails on a browser spec that has grown too long.

## Helpers for specs

Code that only specs use goes beside the code it serves, in `*-testing.ts`, `*-testing.svelte.ts` or a component named `…Testing.svelte`. Look for these before you write one:

- `packages/viewer/src/render/table-testing.ts` renders a document.
- `packages/viewer/src/render/clock-testing.ts` stops the clock and moves it, for code that waits: a pause in typing, a slow host. A Playwright click may hang while the clock stands.
- `packages/core/src/infer/binary-testing.ts` builds a binary file part by part.
- `apps/cli/src/files-testing.ts` gives each spec a fresh folder.

- **Find elements by role and name**: `getByRole('button', { name: 'Export', exact: true })`. It also checks that a screen reader can name them. The web app's own controls carry an id too (`#export`), for where a name is ambiguous. The viewer's elements carry none, because a page can show several viewers.
- **A plugin's specs install it themselves**: `install(plugin)`, or `withPlugin(plugin)` in rendering specs. Where it matters, check the app without it too (`uninstall`).
- **A Node spec of colored code** calls `loadSyntax()` in a `beforeAll`. Rendering specs start with it loaded.

## What the browser keeps

Each rendering spec file starts with empty page storage, databases and private files (`browser-setup.ts`). Within a file they carry over from test to test, so clean up after a test that fills them.

## Tests that share one setup

Rendering a large page or starting VS Code is slow, so the tests of one file may share it: `renderOnce` in the viewer's specs, `session()` in the VS Code UI tests. Shared state carries from one test to the next:

- **Put read-only tests first**, and tests that change state last.
- **Say in a comment when a test relies on an earlier one.** It fails when run alone.
- **Give a test that needs a clean start its own setup**: a plain `show` outside the shared `describe`, or `withVSCode`.

## Examples as fixtures

Many specs read the built-in examples by path.

- **Before you rename or remove an example, search for its id** in every package.
- **The 100,000-row example isn't committed.** Run `npm run examples` once on a fresh clone. A spec that needs it checks `hasExample` first.

## Accessibility

`npm run test:a11y` runs every spec whose file name contains `accessib` or `keyboard`. Name a new one that way.

- **Every example, and what a reader opens** (menus, dialogs, the search, the outline), is checked by axe against WCAG 2.2 A and AA, in `packages/shipped/src/accessibility*.svelte.spec.ts`. They show in the color-blind-safe theme, light and dark, and too little contrast fails too. To leave a violation open, add it to `KNOWN` in `accessibility-testing.ts` with the reason.
- **Each theme is held to what it claims** in `themes/index.ts`: AA contrast, and meanings that color-blind readers can tell apart ([css.md](css.md#what-a-theme-meets)). The spec is `packages/viewer/src/themes/accessible.svelte.spec.ts`.
- **Keyboard flows** are in `packages/viewer/src/render/keyboard.svelte.spec.ts`. Each ends with focus back where it was.

When you work on a theme, these report without failing:

```sh
npm run test:a11y:themes   # axe over every example in every theme
VITE_CONTRAST_ALL=1 npx vitest run --project browser packages/viewer/src/themes/accessible
```

The second writes `screenshots/theme-contrast.txt`, and a picture of each failure beside it. With `VITE_CONTRAST_SHOTS=1`, it saves every example in every theme.

## Open a file in the running app

To open a file in the app without the file picker, write it in `.scratch/claude/` and go to `/app?devfile=<path from the repo root>`. Repeat `devfile=` for several files. `&layout=` and `&panes=` pick the panes. It works on the dev server only (`scripts/dev-files.ts`), for files in `.scratch/`, `../.scratch/` or `packages/examples/`.

Take a picture to show someone from the dev app this way, with a throwaway Playwright script in `.scratch/claude/`. Never take it from a spec: specs hold behavior only.

## Performance

State the effect you expect before you measure. A fast development machine is a best case, so measure with the CPU slowed down too, and say which number is which.

- **Specs with a time limit** run with the others. Write the limit with `expectWithin` (`packages/core/src/timing-testing.ts`). It holds everywhere but in CI, whose shared machines stall at random. `npm run release` runs those specs on your machine, so the limits hold there.
- **Benchmarks** (`*.bench.ts`) time core's functions on large data. They print timings and never fail: compare before and after a change. `npx vitest bench --run <path>` runs one file, `npm run bench` all of them, which takes many minutes. One of them runs in Chromium too.
- **Scripts** in `scripts/` measure the running app, through Playwright and the dev server on port 5317. Each says at its top what it takes.

For a million orders, `npm run big-orders` (or `-- 300k`) writes them as JSON and CSV in `.scratch/big-orders/`, and prints the link that opens each.

| Question                                                      | Script                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Opening a large CSV or JSON                                   | `measure.ts open --format csv`, then `--format json` as the control                         |
| A large table in the app: time, freezes and memory per step   | `measure.ts open`, `measure.ts visit` (`--snapshot` adds a heap snapshot and what holds it) |
| Paging a large table, and scrolling it unpaged                | `measure.ts page`, `measure.ts scroll`                                                      |
| A million rows, core alone                                    | `measure-million.ts`                                                                        |
| Where opening a file spends its time, by package and function | `profile-open.ts` (`--paths` adds the calls that lead to a function)                        |
| Where the main thread goes while a large CSV opens            | `profile-csv-load.ts`, beside `measure.ts open --format csv`                                |
| Where a sort of a wide table spends its time                  | `profile-wide-sort.ts`, beside `measure-wide-sort.ts`                                       |
| Which components re-render in a step                          | `svelte-trace.ts` (`.claude/skills/svelte-devtools/SKILL.md`)                               |
| Scrolling and sorting a wide table                            | `measure-wide-scroll.ts`, `measure-wide-sort.ts`                                            |
| A right-click menu                                            | `measure-menu-open.ts`                                                                      |
| Searching without an index                                    | `measure-search.ts`                                                                         |
| Which encoding a file is read in, over chardet's texts        | `measure-encodings.ts`                                                                      |
| Exported pages                                                | `measure-export-size.ts`, `measure-export-open.ts`                                          |
| The Chrome extension's cost to a page                         | `measure-extension-cost.ts`                                                                 |

`measure.ts` writes each run under `.scratch/claude/measure/`. Compare two with `aui diff`.

> [!WARNING]
> The dev server is slower than the product: it runs Svelte in dev mode. Compare before and after on it, but quote a number only from a build (`URL=` points a script to one).

### On an Android phone

`scripts/phone.ts` drives the phone's own Chrome over USB: load times, layout overflow, small tap targets, console errors and screenshots. Start the dev server with `npm run dev:phone`, as the tunnel reaches only 127.0.0.1. Setup and pitfalls are in `.claude/skills/phone-testing/SKILL.md`.

### On an iPhone

Start the **iPhone** workflow by hand on GitHub. It tries exported pages and the web app in Safari on an iPhone simulator, for any pushed commit: `gh workflow run iphone.yml -f ref=<tag or commit>`. The run's page lists what passed, what failed and what it couldn't try, with a picture of the screen for each.

A simulator says nothing about speed or memory. Everything in a run is public, so use made-up data only (`scripts/iphone/data.ts`).

## Evals of the agent skill

The agent skill in `plugins/arbitrary-ui` has evals in `evals/`: realistic requests on small data files. Each runs with the skill and without it.

```sh
cd plugins/arbitrary-ui
claude plugin eval . --scaffold --allow-tools Bash Write --no-publish
```

> [!WARNING]
> Every run is a real model call on your account. Start with `--runs 1 --model haiku`, and set a ceiling with `--max-cost-usd`.

- **Put `arbitrary-ui` on your `PATH`**, released or built.
- **Run them on Linux, macOS or WSL2.** Cases that run commands need a sandbox, which native Windows lacks. Under WSL2, install `bubblewrap` and `socat`.
- **Install `node` and `arbitrary-ui` outside your home folder**, such as in `/usr/local`, and put that first on `PATH`. The sandbox hides your home folder. The agent would fall back to its own scripts, and the comparison would measure nothing.
- **When the sandbox doesn't start under WSL2:**
  - Docker Desktop's link in `~/.docker/contexts` stops it. Set `HOME` to an empty folder that holds only `.claude/.credentials.json`.
  - A `TMPDIR` under `/tmp` can't be written to. Set it to a folder in your home.
- **To try an agent that may run nothing else**, grant the command alone: `--allow-tools "Bash(arbitrary-ui:*)" "Bash(aui:*)" Write`.
- **When you change a file in `evals/fixtures/`**, update each case's `expected_outcome` and its graders. `fixtures/generate.mjs` writes the large files and prints their answers.
- **For each case's score, cost, turns and time**, run `node plugins/arbitrary-ui/evals/arms.mjs <run>/aggregate-result.json` from the repo root.
