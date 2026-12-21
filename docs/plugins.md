# Plugins

## What they are for

Say a team building on Arbitrary UI wants something it doesn't do, such as music:

- a song file that opens as a player
- lyrics that scroll in time with it
- a folder of songs that plays as a playlist

They add it as a plugin: a package of their own, listed in their build. They edit none of our files, so every update from us applies cleanly.

Music is built exactly that way. It is a package (`packages/music`) that the app's core and viewer don't mention anywhere. A build without it works, and lint fails if core or the viewer imports a plugin.

**Our own build always ships every plugin we make.** A plugin is how a feature is built, not a paid extra. The product you get from us is the whole thing. The plugin boundary exists so others can extend it.

### Why not just edit the code

A feature like music touches many places:

- the function that decides what a value is
- the component that shows values
- the component that lays out objects
- the code that reads files
- the web app's file picker and folder listing
- the VS Code extension
- the translation files

If a team wrote its feature straight into those, it would sit in the same lines as our next release's changes. Every update would conflict there. When two teams change the same lines, each correctly, the combination can still break. Plugins keep their lines and ours apart.

## What a plugin can add

- **Kinds of value.** A plugin recognizes a value and shows it with a component of its own. For example, a link to an MP3 becomes a player, a MIDI note number a note name, and lyrics with timestamps scroll. A `format` option can ask for the kind by name.
- **Ways to draw a structure.** A list of notes can show as a piano roll above the data, or a list of songs as a playlist when a `view` option asks for one. The aui file's editor offers the plugin's view names.
- **Layout of an object's fields.** A field can take its row whole, such as a page-wide player. Or it can move into a column beside the others, such as the lyrics next to the song.
- **Kinds of file.** See [below](#kinds-of-file).
- **Something in the status bar.** The web app shows it under every document for as long as the page is open.
  - Music's player uses it to keep playing a playlist while you open other files.
  - Other hosts have no status bar, so a plugin must work without it. There, the songs stop with their page.
- **Words.** A plugin's own translations, in each language it has, joined to the app's.
- **Styles.** A stylesheet for its global rules. Its components' own rules are in their `<style>`.
- **Examples.** Its own, listed in the example library with the app's while it is installed.
- **Its README.** It says what the plugin adds for a reader, its options and its CSS hooks. The app's README lists the built-in plugins and links to theirs.

### Kinds of file

- A plugin adds extensions that the file picker offers.
- A text file can open as its own text, such as lyrics.
- A binary file can open as a short summary read from its bytes, such as a song with its tags. It is never saved back.
- What it reads can come with options of its own, such as a workbook's number formats. Your aui file and a schema win over them.
- A file of the same name can join it, such as `song.lrc` beside `song.mp3`.
- A folder holding several such files can offer to open them as one, such as playing the folder as a playlist.
- A kind of file can add columns to a folder's table, such as an image's dimensions or a song's length. They are hidden until you show one. Only then does the plugin read the files on show, from as few of their bytes as it needs.

## What a plugin can't do

- **Reach the network, or widen what the page may load.** The page's security policy stays ours. The app's promise is that your data never leaves your machine, and no plugin can lift it.
- **Be loaded at run time.** A plugin is source code, built into the app. Nobody installs a plugin into a running copy, and the page never runs code it didn't ship with.
- **Change built-in detection.** Plugins are asked at fixed points, so a plugin can't put itself ahead of money:
  - for text: after markdown and images, before dates and links
  - for numbers: after money, units and percentages

## Adding one

1. **Make a package** beside `packages/music` with its own `package.json`. It depends on `@arbitrary-ui/core` and `@arbitrary-ui/viewer`, and nothing above them. Lint enforces this.
2. **Export the plugin twice.** Music's are `packages/music/src/core.ts` and `viewer.ts`.
   - its core half (`Plugin`): kinds of value, views, file types, messages
   - the whole of it (`ViewerPlugin`): the same, plus components, icons and object layout
   - what only some documents need goes behind `import()` where it is used. The registration itself stays small, because every page loads it.
     - **Libraries:** such as images' EXIF reader (`exifr`), math's renderer (`temml`) or a workbook reader.
     - **Components:** through the viewer's `lazy` (`lazy(() => import('./Player.svelte'))`), as music's players do.
     - **Effect:** the web app and the `<arbitrary-ui>` tag load it only when a document needs it.
3. **Give it a README** for readers, and its examples in `src/examples/category/`. For the examples:
   - Core's `examplesFrom` lists them, in the order its `order` gives: each category's examples, and the app's category a new one of its own follows (`after`).
   - An example's name is its id and its link, so it can't be one the app or another plugin uses.
   - Export them from their own module, not from the plugin. Otherwise a single-file build, such as the exported page, would carry them all inlined.
   - A generator in `scripts/generate-examples.ts` runs with `npm run examples`.
   - Add the folder to `.vscode/examples.code-workspace`, for the VS Code extension's F5 window.
   - A binary file that opens through the plugin's own kind of file, such as a workbook, goes to `examplesFrom` as `opened` (`?url`). It is read as an opened file is, and its document shows as JSON.
   - A folder of such files, opened together as one example (two images compared), goes to `examplesFrom` as `openedFolders` (`?url`).
   - Files an example names by path go in a folder of its category, such as music's `audio/claude-md/`. Give that folder to `examplesFrom` as `beside` (`?url`). The web app reads them as an opened folder's files.
4. **List it in `packages/shipped`:**
   - the whole plugin in `plugins.ts`, through `text-plugins.ts` when it has anything to show in text (a value, a view, a fenced block). A plugin that only opens binary files goes in `plugins.ts` alone.
   - its core half in `core.ts`
   - its stylesheet in `layout.css`
   - its examples in `examples.ts`

   Every host installs the plugin list: the web page, the exported page, the Chrome extension and the VS Code extension. The Orca editor is only ever given text, so it installs `text-plugins.ts` alone. Only the web app imports the examples, because it has the example library. Lint holds the single-file builds to that. The README's **Built-in plugins** gets a line linking the plugin's README. Nothing else changes.

5. **Its specs install it themselves** (`install(plugin)`). Where it matters, they also check the app without it (`uninstall`).

[How it fits together](#how-it-fits-together) has the hooks, and music is the worked example of each.

### Inside a plugin's package

Every plugin we ship is laid out the same way, so its own `AGENTS.md` lists only the files particular to it.

- `README.md` says what it does for a reader. `AGENTS.md` says where its code is, for whoever changes it.
- `src/core.ts` is its core half: all a host without the viewer needs, such as the command line or the VS Code extension's Node side.
- `src/viewer.ts` is the whole plugin, with its components and icons.
- `src/i18n/` holds its words, every key under its name.
- `src/styles.css` holds its global rules, when it has any.
- `src/examples/` and `scripts/generate-examples.ts` hold its examples, when it has any.
- Larger plugins split their code into `src/infer/` (reading, no components) and `src/render/` (components), as core and the viewer do.
- Its specs follow [testing.md](testing.md). Node specs run in a project named after its folder (`npx vitest run --project music`), and rendering specs under `--project browser packages/music`.

## Leaving one out

To build without a plugin, take it out of:

- the same four places in `packages/shipped`
- the `package.json` of `packages/shipped`
- the README's list of built-in plugins

Its examples and its docs go with it.

The app's specs pass either way. Specs of a plugin's behavior live in its package. The app's own specs of plugin plumbing use a made-up plugin (`apps/web/src/web/workspace/test-plugin.ts`).

What the plugin recognized then shows as plain data. A sound link shows as a link, and lyrics as text.

## How it fits together

```
core  ←  viewer  ←  plugins (music, anyone's)  ←  shipped  ←  apps (web, Chrome, VS Code)
```

### core

`packages/core/src/plugins.ts` holds the registry and the hooks that need no components, on `Plugin`. `install()` turns plugins on for the whole page, in order. The first plugin to claim a value gets it.

- **`ValueKind`**: detectors for strings and numbers, a `fromOptions` formatter, and `opensBelow`. A detector returns a `Formatted` whose `kind` is the plugin's own, with its payload in `data`.
- **`PluginView`**: `detect` for data whose options ask for no view, and `fromOptions` for `"view": name`. Its `description` goes into the aui file's JSON Schema. The view is drawn `above` the data or `instead` of it. Both return the view's model.
- **`FileType`**: extensions, and the MIME type the open dialog offers them under.
  - A text type opens as its text, for the plugin's value kinds to recognize (lyrics).
  - A type with `document` opens as what its bytes say (a sound file), and is never saved back. It also gets when the file last changed, where the host knows (`FileFacts`). Browsers don't tell when a file was made.
  - `document` may return `withOptions(document, auiOptions)`: options its file states (a workbook's number formats). They reach `ReadFile.auiOptions`, and every host and the CLI lay them under the rest (`documentOptions` in `packages/core/src/input/sidecar-options.ts`).
  - `document` may return `inPart(document, { shown, total })` for a big file read only in part (a Parquet file's first rows).
    - It reaches `ReadFile.part`, and the page says how many of how many it holds.
    - A host that can read the file again offers Read all, which calls `document` with `FileFacts.whole`.
    - Hosts with no page to say it on always ask for `whole`: the command line, exports, comparisons and the schema command.
  - `document` may throw `UnreadableFile(why, detail)` (`packages/core/src/input/unreadable.ts`) for a file it can't read.
    - A file its `document` throws on still opens, as its name, size and format and the error. `ReadFile.error` holds it, and the command line and the schema command stop on it.
    - `why`, in the reader's words, is that error. `detail` keeps the library's own message, as a field of the same document.
    - Any other error shows its message as it is.
  - `companion` joins a same-named file's text to it (`song.lrc` by `song.mp3`).
  - `embeds` shows a file of this kind in place where markdown embeds it (`[Trips](trips.parquet "embed")`), read as opening it reads it. Parquet and workbooks set it; media don't, as markdown shows them its own way. `embedMaxBytes` lowers the 10 MB an embed may be, for a kind whose reader costs more per byte than text (a workbook: 3 MB).
  - `together` gives the options (`rootOptions`) for several files opened at once (a playlist).
- **`messages`**: its words.

### viewer

`packages/viewer/src/plugins.ts` defines `ViewerPlugin`, which adds:

- **`components`**, by kind or view name. They get `ValueProps`, or `ViewProps` with the model.
- **`fences`**: a component for each language a markdown fenced block names, such as `mermaid`.
  - It gets `FenceProps`, and is mounted in place of the code, in the block's figure, with the page's context.
  - A `FenceDrawing` with `draws` takes only the blocks it reads.
- **`objectLayout`**, which runs as each object view starts, so Svelte context it sets reaches the object's fields.
  - It says which one-line fields take their row whole, and which one goes in a column beside them (`.au-aside`).
  - It can mark which image the document is about (`markShownLarge` from `viewer/render/context`). The viewer then shows that image fitted to the pane instead of as a thumbnail.
- **`statusBar`**: a component the web app shows in its status bar for as long as the page lives, whatever document is open. Music's player (`NowPlaying.svelte`) uses it. Hosts without a status bar leave it out, so a plugin must work without it.
- **icons**.

### shipped

`packages/shipped` is what this build ships.

- Every host's entry imports `install.ts`.
- Every host's stylesheet imports `layout.css`.
- The VS Code extension's Node side imports `core.ts`, because it needs file types, not components.
- The step that writes the aui file's JSON Schema for VS Code imports `aui-schema.ts`.

### Translations

A plugin's catalogs live in its package, every key under its name (`music.play`). They are typed by its own generated `message-args.ts`. `npm run i18n` writes every package's.

- **English is loaded with the plugin.** Every other language is a loader, run when the UI first needs that language: `pluginWords` in its `i18n/index.ts` takes both from `import.meta.glob`.
- **A host that can wait loads the language first** (`loadLanguage`, `@arbitrary-ui/core/i18n/index`), so it doesn't draw in English and then switch. `useLanguage` starts the load too, and the words follow once it ends.

## Backlog

These are what someone writing a plugin would still trip on, most likely first.

- **Three lists for one plugin.** Adding a plugin means `plugins.ts`, `core.ts` and `layout.css` in `packages/shipped`. A spec catches the first two disagreeing. Nothing catches a missing stylesheet, whose only symptom is unstyled components. A plugin package with fixed export names (`core`, `viewer`, `styles.css`) would let one list generate the rest.
- **No stable contract.** The hooks are our internal interfaces. When we change one, someone else's plugin stops compiling, and nothing warned them. Wanted: a version number for the plugin contract, and a spec plugin that exercises every hook. Then a change that breaks plugins fails our build first.
- **Hooks plugin authors will ask for next:**
  - options of their own, not only `format` and `view` names
  - charts
  - actions in the web app's folder listing or toolbar
  - settings
  - behavior in the Chrome extension's capture or the VS Code extension's Node side
- **Untyped payloads.** A plugin's value carries its data as `unknown`, and a view's model as `any`. Components cast them back. Typing them by kind would catch a mismatch at compile time.
- **Order is fixed.** The first installed plugin wins a value, and plugins only ever run at their fixed points. Two plugins wanting the same values, or one wanting to go before a built-in rule, need a priority.
- **Install first, or words go missing.** A message looked up before its plugin is installed is cached as its key. Every host installs at its entry, before anything shows. A warning when `t` runs before installing would make the mistake visible.
- **A reader's translation covers plugins by hand.** A reader adding a language copies `en.yaml`. Music's words are in another file they also have to find and copy.
