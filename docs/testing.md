# Testing

This doc covers how the specs are laid out and run, for every package and app. A package's own `AGENTS.md` adds only what is particular to it, such as a slow spec, a decoder Chromium lacks, or a test that drives a real program.

Run the commands from the repo root. It holds the one `vitest.config.ts` for every package.

## Two kinds of spec

Specs sit beside the code they check.

| Spec               | Runs in           | Command                                   |
| ------------------ | ----------------- | ----------------------------------------- |
| `*.spec.ts`        | Node              | `npx vitest run --project <folder>`       |
| `*.svelte.spec.ts` | headless Chromium | `npx vitest run --project browser <path>` |

- **Node specs** have one project per package or app, named after its folder: `core`, `viewer`, `music`, `web`, `vscode`, and so on. The `repo` project holds the checks on the repo's own files (`scripts/repo/`). A file path after the project narrows the run to that spec.
- **Rendering specs** run in one project, `browser`, for every package. These are specs that render a component or need the page. The path picks the package (`packages/viewer`) or a single spec.
- **What a component computes goes in a module beside it**, with a Node spec.
  - Examples are which menu items show, chart geometry, and what a copy holds.
  - The component keeps the DOM work: measuring, focus, events.
  - A rendering spec then checks the wiring once, not every case of the computation.
  - Fixtures both kinds of spec share go in a plain `*-testing.ts` module, which imports nothing from the browser.
- **Runes in Node specs:** Node compiles `*.svelte.ts` modules for the server. `$state` and `$derived` work, and `$derived` recomputes on every read. `$effect` is dropped, and `$effect.root(fn)` never calls `fn`. Keep effects in the component, or test what they do in a rendering spec.
- **A click early in a spec file** could fail with "Frame was detached" in a full run, and pass alone.
  - Vitest's Playwright provider finds the test's frame by its name, which the previous file's frame may still have.
  - `patches/@vitest+browser-playwright+5.1.2.patch` finds it by the test file its address names instead ([vitest#11876](https://github.com/vitest-dev/vitest/issues/11876), [vitest#11928](https://github.com/vitest-dev/vitest/issues/11928)).
  - Drop the patch once Vitest ships the fix.
- **Vite bundles the rendering specs' dependencies before the first spec runs.** It finds them by scanning the spec files, every component and every worker (`optimizeDeps.entries` in `vitest.config.ts`).
  - A dependency it finds only mid-run makes it reload every spec's page. On a cold cache (CI, a changed lockfile, `node_modules/.vite/` deleted) whole spec files then fail to load.
  - The run then prints "Vite unexpectedly reloaded a test" after "new dependencies found: …". Find what imports that dependency where the scan can't see it, and widen the entries to reach it. Don't list the dependency in `optimizeDeps.include`: the next such import would slip by the same way.
  - To check, delete `node_modules/.vite/`, then run `npm test`.
- **`page.viewport` waits for the frame's resize event** (`browser-setup.ts`). The event lands a frame or two after the call returns, and closes any menu opened in between. Without the wait, a spec failed only when it was the first in its file to change the size.
- **UI behavior** is tested by rendering `Preview` or `TableView` through `packages/viewer/src/render/table-testing.ts`, not by probing a running dev server. Only what a host alone shows gets a test against the real program: the VS Code UI tests in `apps/vscode/ui-tests/`.

### One browser run at a time

Every rendering spec, `npm test` and the VS Code UI tests share one Chromium and one VS Code on the machine. Don't start a second run beside a running one.

`npm test` runs the rendering specs after the node specs, not beside them (`sequence.groupOrder` in `vitest.config.ts`). With both at once, the CPU ran short and a different wait ran past its limit on each run. CI gives each a machine of its own.

`node scripts/browser-lock.ts -- <command>` runs a command only while no other run holds the lock:

- When another run holds the lock, it says who holds it and what they run, and exits 75.
- `--wait <minutes>` waits instead of exiting.
- The lock frees itself when the run ends.
- A lock whose holder has died is taken over.
- `node scripts/browser-lock.ts status` says who holds it.

The lock lives in the git directory, so the checkout's worktrees wait for each other too.

## Running one kind of test

| Command                | Runs                                                                                                                 | Needs                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `npm test`             | every node and rendering spec                                                                                        | the browser to itself             |
| `npm run test:node`    | the node specs: the fast route (about a sixth of the rendering specs' time), safe beside another agent's browser run | nothing                           |
| `npm run test:browser` | the rendering specs                                                                                                  | the browser to itself             |
| `npm run test:a11y`    | the [accessibility specs](#accessibility)                                                                            | the browser to itself             |
| `npm run test:vscode`  | the VS Code UI tests (builds first)                                                                                  | the browser and VS Code to itself |
| `npm run bench`        | every benchmark; prints timings, never fails                                                                         | nothing                           |

### How long each run took

Every run of the tests, the lint and the type check adds a line to `run-log/runs.ndjson`. Git ignores the file, so it holds this checkout's runs alone. Open it in Arbitrary UI: `run-log/runs.aui.json` beside it shows the runs as a table, newest first: when, what ran, how long it took and whether it passed. To compare the runs of one command, filter by **Kind** and **Scope**.

A line holds:

- **When and on what:** the time, the commit, whether the tree had changes, and the machine: `pc`, or `ci` on GitHub.
- **What ran:** `kind` (`test`, `lint`, `lint:fast`, `check`) and `scope`, `full` or the projects, files and filters given.
- **How long:** `wallMs`, and `parts`: a test run's node and browser phases, or each step of a lint or check (prettier, ESLint, each svelte-check program).
- **For tests:** each project's files' time added up, Vitest's split of it (environment, setup, import, tests), the passed, failed and skipped counts, and the ten slowest files.

The reporter is `scripts/lib/run-log-reporter.ts`, wired into `vitest.config.ts`; `scripts/check.ts` writes the lint's and the check's lines. Watch mode logs nothing, and neither does a run the machine slept through: its times say nothing. CI writes the line too, but keeps no file between runs: GitHub's run history has those times.

## Accessibility

`npm run test:a11y` runs every spec whose file name contains `accessib` or `keyboard`. Name a new accessibility spec that way and the command finds it.

- `packages/shipped/src/accessibility-examples-*.svelte.spec.ts` run axe over every example in the color-blind-safe theme, a share of them in each file so they run side by side. `accessibility.svelte.spec.ts` runs it over what a reader opens. Both build on `accessibility-testing.ts`.
  - It runs in light and dark, and holds the theme to color contrast too. The dark pass checks contrast alone, because only colors change.
  - Violations left open on purpose are in its `KNOWN` list.
  - `npm run test:a11y:themes` runs every theme. It reports their contrast without failing on it, and takes about four minutes.
- `packages/viewer/src/themes/accessible.svelte.spec.ts` holds each built-in theme to the badges it claims in `themes/index.ts`, light and dark: AA contrast, and meanings kept apart for each common color-vision deficiency ([css.md](css.md#what-a-theme-meets)).
  - It renders the examples in light and dark, and measures every text against what is behind it. SVG text counts too: its `fill` against the shape drawn under it.
  - It checks every text role on every background at 4.5:1, and every mark at 3:1 (`themes/contrast-grid.ts`). A background is a plain role, or a translucent layer composited over what it lies on: a row's wash, the hovered cell, a color scale's strongest shade. A pair that never meets is listed there with why.
  - It simulates the three color-vision deficiencies (Machado et al., 2009). It keeps each pair of meanings at least 0.1 apart in OKLab, five times a just-noticeable difference.
  - `VITE_CONTRAST_ALL=1 npx vitest run --project browser packages/viewer/src/themes/accessible` runs the same over every built-in theme, those that claim no badge too, without failing on them. It writes what fails to `screenshots/theme-contrast.txt`. Each failure names a screenshot in `screenshots/theme-contrast/`: the example with every failing text boxed and its ratio on it, or a sheet of failing grid pairs, or of meanings as each color-vision deficiency sees them. Each run first removes the last run's report and screenshots. `VITE_CONTRAST_SHOTS=1` saves every example in every theme and mode, failing or not, to review how a theme looks.
- `packages/viewer/src/render/keyboard.svelte.spec.ts` checks the keyboard flows. Each one ends with focus back where it was.
- `node scripts/check-contrast.ts` checks contrast in the running app, against the dev server. It takes screenshots of what fails.

## Performance

Speed is checked in three ways, from cheapest to most realistic.

**Specs with a time limit** run in `npm test` and fail when too slow. They cover:

- hostile inputs (`packages/core/src/infer/hostile.spec.ts`)
- searching the huge example
- deeply nested tables
- laying out a big diagram

A time limit goes through `expectWithin` (`packages/core/src/timing-testing.ts`), which checks it everywhere but CI. A test that checks nothing but time runs its input there once, unmeasured, so a crash still fails. A shared runner stalls at random, so a limit there fails on the runner, not on the code. That holds for a ratio of two runs too (four times the input, at most eight times as long): the runner slows one run more than the other. `npm run tag` runs the suite on your machine before every release, and that is where the limits hold.

**Benchmarks** time core's functions on large data. They are the `*.bench.ts` files. Run them all with `npm run bench`, or one file with `npx vitest bench --run <path>`. They never fail: compare their numbers before and after a change.

**Scripts against the running app** live in `scripts/`. They use Playwright and the dev server on :5317.

- **Opening a file:** write it in `.scratch/claude/` and go to `/app?devfile=<path from the repo root>`.
  - Repeat `devfile=` for several files.
  - The dev server serves it (`scripts/dev-files.ts`), so no file picker is needed.
  - It opens in the document's own panes. `&layout=` and `&panes=` pick others.
- **`measure.ts`** runs a reader's visit to a large table in the web app, as steps (`open`, `visit`, `page`, `scroll`). For each step it reports the time, the longest freeze and the heap. It repeats the visit and prints `median (min–max)`. Every run is written as NDJSON under `.scratch/claude/measure/`; compare two runs with `aui diff`.
  - **The table names what it measured:** the dev server, or the build `URL=` points to. The dev server runs dev-mode Svelte and the DevTools plugin, which slow drawing. A before and after compare fairly on either; a number meant to stand alone needs a build.
- **`measure-*.ts`:** each script reports numbers for one question. Its arguments, such as a row count or a CPU slowdown, are listed at its top.
- **Crashes:** if the page crashes, for example out of memory, the script ends at once and says so.

| Question                                                      | Script                                                                                      |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Opening a large CSV or JSON                                   | `measure.ts open --format csv`, then `--format json` as the control                         |
| A million rows, core alone                                    | `measure-million.ts`                                                                        |
| A large table in the app: time, freezes and memory per step   | `measure.ts open`, `measure.ts visit` (`--snapshot` adds a heap snapshot and what holds it) |
| Busy time paging a large table, and scrolling it unpaged      | `measure.ts page`, `measure.ts scroll`                                                      |
| Where opening a file spends its time, by package and function | `profile-open.ts` (`--paths` adds the calls that lead to a function)                        |
| Scrolling and sorting a wide table                            | `measure-wide-scroll.ts`, `measure-wide-sort.ts`                                            |
| A right-click menu                                            | `measure-menu-open.ts`                                                                      |
| Searching without an index                                    | `measure-search.ts`                                                                         |
| Exported pages                                                | `measure-export-size.ts`, `measure-export-open.ts`                                          |
| The Chrome extension's cost to a page                         | `measure-extension-cost.ts`                                                                 |

State the expected effect before measuring.

**Which components do the work** in a step is what `svelte-trace.ts` answers. It reads Svelte DevTools on the dev server.

- **It reports** which components re-rendered and how often, which mounted, and how many `$state`, `$derived` and `$effect` the busiest ones hold.
- **It repeats** each scenario a few times in its own Chromium, and marks counts that differ between runs.
- **More:** when to use it and the DevTools MCP tools, and their pitfalls, are in `.claude/skills/svelte-devtools/SKILL.md`.

**On an Android phone over USB**, `scripts/phone.ts` drives the phone's own Chrome.

- **It reports** load timings on the phone's CPU, layout overflow, small tap targets and console errors. It takes screenshots of the real screen.
- **Start the dev server** with `npm run dev:phone`. The USB tunnel reaches only 127.0.0.1.
- **Time loads against a production build.** The dev server serves every module as its own file.
- **Setup and pitfalls** are in `.claude/skills/phone-testing/SKILL.md`.

Timings on a fast development machine are a best case. Run the measurement with the CPU slowed down too, and say which number is which. The `measure-*` scripts for menus, sorting, searching, exported pages and the extension slow the CPU themselves.

## Helpers for specs

Browser specs start with twinkleplop's grammars loaded (`browser-setup.ts`), so code renders colored once, as it does for a reader once the first code on a page has loaded them. A node spec that checks how code is colored calls `loadSyntax()` first, in a `beforeAll`.

Code that only specs use goes in a file named for it, beside the code it serves:

- `*-testing.ts`
- `*-testing.svelte.ts`
- a component named `…Testing.svelte` (`FenceTesting.svelte`)

Examples:

- `packages/viewer/src/render/table-testing.ts` renders a document.
- `packages/core/src/infer/binary-testing.ts` builds a binary file part by part.
- `apps/cli/src/files-testing.ts` gives each spec a fresh folder.

The package's `AGENTS.md` lists its own.

A plugin's specs install the plugin themselves: `install(plugin)`, or `withPlugin(plugin)` in rendering specs. Where it matters, they also check the app without it (`uninstall`). The diagrams' specs do it through `showMermaid` in `diagram-page-testing.ts`, which also renders their blocks once.

Find elements by role and name, for example `getByRole('button', { name: 'Export', exact: true })`. This also checks that a screen reader can name them.

The web app's controls that appear once on its page also carry an id, such as `#home`, `#export`, `#pane-1` or `#folder-new-file`. Search the app's components for `id=` to find them. Use them in a spec or a script driving the app, where a name is ambiguous or changes with the language.

The viewer's elements carry no id, because a page can show several viewers, each maybe in a shadow root.

## Tests that share one setup

Rendering a large page or starting VS Code is slow, so the tests of one file may share the setup. The viewer's specs use `renderOnce`, and the VS Code UI tests use `session()`. Shared state carries from one test to the next, so:

- **Put read-only tests first and tests that change state last.**
- **A test that relies on an earlier test's state says so in a comment.** It fails when run alone, and the comment tells you why.
- **A test that needs a clean start or other settings gets its own setup instead.** That is a plain `show` outside the shared `describe`, or `withVSCode` in the UI tests.

## Examples as fixtures

Many specs read the built-in examples (`packages/examples`).

- The 100,000-row example is not committed. On a fresh clone, run `npm run examples` once. A spec that needs it checks `hasExample` first.
- After an example is added, renamed or removed, Vitest's cache still lists the old set. Delete `node_modules/.vitest-cache/`.
- Before renaming or removing an example, search for its id. Specs in other packages name examples by path.

## Evals of the agent skill

The agent skill in `plugins/arbitrary-ui` has evals in its `evals/` folder: realistic requests on small data files, graded on the answer and on whether the agent used the CLI. Each case runs with the skill and without it, and the report shows the difference.

```sh
cd plugins/arbitrary-ui
claude plugin eval . --scaffold --allow-tools Bash Write --no-publish
```

- The `arbitrary-ui` command must be on `PATH`: the released one (`npm install -g arbitrary-ui`) or the build from `npm run build:cli`.
- Cases that run commands need a sandbox for the shell, which native Windows lacks. Run them on Linux or macOS, or under WSL2 with `bubblewrap` and `socat` installed.
- Under WSL2, two things stop the sandbox:
  - Docker Desktop links `~/.docker/contexts` to the Windows side, and the runner refuses a Docker config holding a link. Run with `HOME` set to an empty folder that holds only `.claude/.credentials.json`.
  - With `TMPDIR` under `/tmp`, shell commands can't write to the run's folder. Set `TMPDIR` to a folder in your home.
- The sandbox hides your home folder from the agent's commands. A `node` and an `arbitrary-ui` installed under it can't run there: install both outside it, for example in `/usr/local`, and put that first on `PATH`. Otherwise the agent with the skill falls back to its own scripts, and the comparison measures nothing.
- Every run is a real model call on your account. `--runs 1 --model haiku` makes a cheap first pass; `--max-cost-usd` sets a ceiling.
- To see what an agent does where it may run no code of its own, as in a locked-down company setup, grant the shell for the CLI alone: `--allow-tools "Bash(arbitrary-ui:*)" "Bash(aui:*)" Write`. Without the skill, the agent then has to read the data itself.
- Changing a file in `evals/fixtures/` changes the answers the cases expect. Each case states its answer in `expected_outcome` and checks it in its graders: update both. The large CSV files come from `fixtures/generate.mjs`, which prints their answers, worked out without the CLI.
- The summary table shows each case's total cost only. `node plugins/arbitrary-ui/evals/arms.mjs <run>/aggregate-result.json` prints each case's score, cost, turns and seconds per run, with the skill and without it.
