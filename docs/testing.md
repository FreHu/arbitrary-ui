# Testing

How the specs are laid out and run, for every package and app. A package's own `AGENTS.md` adds only what is particular to it: a slow spec, a decoder Chromium lacks, a test that drives a real program.

Commands run from the repo root, which holds the one `vitest.config.ts` for every package.

## Two kinds of spec

Specs sit beside the code they check.

| Spec               | Runs in           | Command                                   |
| ------------------ | ----------------- | ----------------------------------------- |
| `*.spec.ts`        | Node              | `npx vitest run --project <folder>`       |
| `*.svelte.spec.ts` | headless Chromium | `npx vitest run --project browser <path>` |

- **Node specs** have one project per package or app, named after its folder: `core`, `viewer`, `music`, `web`, `vscode`, and so on. `repo` holds the checks on the repo's own files (`scripts/repo/`). A file path after the project narrows the run to that spec.
- **Rendering specs** (anything that renders a component or needs the page) run in one project, `browser`, for every package. The path picks the package (`packages/viewer`) or a single spec.
- **One browser run at a time.** Every rendering spec, `npm test` and the VS Code UI tests share one Chromium and one VS Code on the machine: don't start a second run beside a running one. `node scripts/browser-lock.ts -- <command>` runs one only while no other does: when another holds the lock, it says who and what they run and exits 75 (`--wait <minutes>` waits instead); it frees itself when the run ends, and a lock whose holder has died is taken over. `node scripts/browser-lock.ts status` says who holds it. The lock lives in the git directory, so the checkout's worktrees wait for each other too. `node scripts/browser-lock.ts -- <command>` runs one only while no other does: taken, it says who holds it and what they run and exits 75 (`--wait <minutes>` waits instead); it frees itself when the run ends, and a lock whose holder has died is taken over. `node scripts/browser-lock.ts status` says who holds it. The lock lives in the git directory, so worktrees of the checkout wait for each other too.
- UI behaviour is tested by rendering `Preview` or `TableView` through `packages/viewer/src/render/table-testing.ts`, not by probing a running dev server. Only what a host alone shows gets a test against the real program (the VS Code UI tests in `apps/vscode/ui-tests/`).

## Running one kind of test

| Command                | Runs                                                                                                                 | Needs                             |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `npm test`             | every node and rendering spec                                                                                        | the browser to itself             |
| `npm run test:node`    | the node specs: the fast route (about a sixth of the rendering specs' time), safe beside another agent's browser run | nothing                           |
| `npm run test:browser` | the rendering specs                                                                                                  | the browser to itself             |
| `npm run test:a11y`    | the [accessibility specs](#accessibility)                                                                            | the browser to itself             |
| `npm run test:perf`    | the checks that fail when the app gets slow ([performance](#performance))                                            | the dev server on :5317           |
| `npm run test:vscode`  | the VS Code UI tests (builds first)                                                                                  | the browser and VS Code to itself |
| `npm run bench`        | every benchmark; prints timings, never fails                                                                         | nothing                           |

## Accessibility

`npm run test:a11y` runs every spec whose file name has `accessib` or `keyboard` in it: name a new accessibility spec that way and the command finds it.

- `packages/shipped/src/accessibility.svelte.spec.ts`: axe over every example, light and dark, and over what a reader opens. Violations left open on purpose are in its `KNOWN` list.
- `packages/viewer/src/themes/accessible.svelte.spec.ts`: the colour-blind-safe theme keeps its promise (WCAG 2.2 AA contrast, meanings apart for each common colour-vision deficiency), light and dark. `VITE_CONTRAST_ALL=1` also measures every other theme.
- `packages/viewer/src/render/keyboard.svelte.spec.ts`: the keyboard flows, each ending with focus back where it was.
- Contrast as the running app shows it, with screenshots of what fails: `node scripts/check-contrast.ts`, against the dev server.

## Performance

Speed is checked in three ways, from cheapest to most realistic:

- **Specs with a time limit** run in `npm test` and fail when too slow: hostile inputs (`packages/core/src/infer/hostile.spec.ts`), searching the huge example, deeply nested tables.
- **Benchmarks** (`*.bench.ts`, `npm run bench`, or one file with `npx vitest bench --run <path>`) time core's functions on large data. They never fail: compare their numbers before and after a change.
- **Scripts against the running app** (`scripts/`, Playwright, dev server on :5317):
  - `check-deep-switch.ts` and `check-nested-rerender.ts` fail when a known slow path comes back. `npm run test:perf` runs both.
  - `measure-*.ts` report numbers for one question each, and take arguments (a row count, a CPU slowdown) listed at their top. Opening a large CSV or JSON: `measure-csv-load.ts`. A million rows: `measure-million.ts` (core alone), `measure-million-app.ts` (the app), and where the app's memory goes with them: `measure-memory.ts` (`--snapshot` adds a heap snapshot and what holds it). Scrolling and sorting a wide table: `measure-wide-scroll.ts`, `measure-wide-sort.ts`. A right-click menu: `measure-menu-open.ts`. Searching without an index: `measure-search.ts`. Exported pages: `measure-export-size.ts`, `measure-export-open.ts`. The Chrome extension's cost to a page: `measure-extension-cost.ts`.

State the expected effect before measuring. Timings on a fast development machine are a best case: run the measurement with the CPU slowed down too (the `measure-*` scripts for menus, sorting, searching, exported pages and the extension slow it themselves) and say which number is which.

## Helpers for specs

Code that only specs use goes in a file named for it: `*-testing.ts`, `*-testing.svelte.ts`, or a component named `…Testing.svelte` (`FenceTesting.svelte`), beside the code it serves. Examples: `packages/viewer/src/render/table-testing.ts` (render a document), `packages/core/src/infer/binary-testing.ts` (build a binary file part by part), `apps/cli/src/files-testing.ts` (a fresh folder per spec). The package's `AGENTS.md` lists its own.

A plugin's specs install the plugin themselves (`install(plugin)`, or `withPlugin(plugin)` in rendering specs), and check the app without it where that matters (`uninstall`).

Find elements by role and name (`getByRole('button', { name: 'Export', exact: true })`): it checks a screen reader can name them too. The web app's controls that are once on its page carry an id as well (`#home`, `#export`, `#pane-1`, `#folder-new-file`…: search the app's components for `id=`), for a spec or a script driving the app where a name is ambiguous or changes with the language. The viewer's elements carry none: a page can show several viewers, each maybe in a shadow root.

## Tests that share one setup

Rendering a large page or starting VS Code is slow, so the tests of one file may share it: `renderOnce` in the viewer's specs, `session()` in the VS Code UI tests. Shared state carries from one test to the next, so:

- **Read-only tests first, tests that change state last.**
- **A test that relies on an earlier test's state says so in a comment.** It fails when run alone, and the comment tells the reader why.
- A test that needs a clean start or other settings gets its own setup instead (a plain `show` outside the shared `describe`, `withVSCode` in the UI tests).

## Examples as fixtures

Many specs read the built-in examples (`packages/examples`). The 100,000-row example is not committed: on a fresh clone run `npm run examples` once, and a spec that needs it checks `hasExample` first. After an example is added, renamed or removed, Vitest's cache still lists the old set: delete `node_modules/.vitest-cache/`. Before renaming or removing an example, search for its id: specs in other packages name examples by path.
