# Plugins

## What they are for

A studio buys a license to Arbitrary UI. The license lets them change the code and publish their own builds. They want something the product doesn't do, say music: a song file that opens as a player, lyrics that scroll in time with it, a folder of songs that plays as a playlist. They add it as a plugin: a package of their own, listed in their build. They edit none of our files, so every update from us applies cleanly.

Music is built exactly that way. It is a package (`packages/music`) that the app's core and viewer don't mention anywhere: a build without it works, and lint fails if core or the viewer imports a plugin.

**Our own build always ships every plugin we make.** A plugin is how a feature is built, not a paid extra: the product a reader gets from us is the whole thing, and the plugin boundary exists so others can extend it.

### Why not just edit the code

A feature like music touches the function that decides what a value is, the component that shows values, the one that lays out objects, the code that reads files, the web app's file picker and folder listing, the VS Code extension, and the translation files. Written straight into those, a buyer's feature would sit in the same lines as our next release's changes, and every update would conflict there. Two teams changing the same lines, each correctly, is the arrangement that lost the Mars Climate Orbiter: each side's work checked out, and the combination still crashed. Plugins keep a buyer's lines and ours apart.

## What a plugin can add

- **Kinds of value.** A plugin recognises a value (a link to an MP3, a MIDI note number, lyrics with timestamps) and shows it with a component of its own: a player, a note name, scrolling lyrics. A `format` hint can ask for it by name.
- **Ways to draw a structure.** A list of notes drawn as a piano roll above the data, a list of waveform levels drawn as a waveform instead of numbers, a list of songs played as a playlist when a `view` hint asks for one. The hints editor offers the plugin's view names.
- **Layout of an object's fields.** A field can take its row whole (a page-wide player), or move into a column beside the others (the lyrics next to the song).
- **Kinds of file.** Extensions the file picker offers. A text file can open as its own text (lyrics), a binary file as a short summary read from its bytes (a song with its tags) that is never saved back. A file of the same name can join it (`song.lrc` beside `song.mp3`), and a folder holding several can offer to open them as one (play the folder as a playlist). A kind of file can add columns to a folder's table (a picture's dimensions, a song's length), hidden until the reader shows one; only then does the plugin read the files on show, from as few of their bytes as tell it.
- **Something in the status bar.** A component the web app shows under every document for as long as the page is open: music's player, which plays a playlist on while the reader opens other files. Other hosts have no status bar, so a plugin works without it (the songs then stop with their page).
- **Words.** A plugin's own translations, in each language it has, joined to the app's.
- **Styles.** A stylesheet for its global rules; its components' own rules are in their `<style>`.
- **Examples.** Its own, listed in the example library with the app's while it is installed.
- **Its README.** What it adds for a reader, its hints and its CSS hooks. The app's README lists the built-in plugins and links to theirs.

## What a plugin can't do

- **Reach the network, or widen what the page may load.** The page's security policy stays ours. The app's promise is that the reader's data never leaves their machine. That's what we sell, and no plugin can lift it.
- **Be loaded at run time.** A plugin is source code, built into the app. Nobody installs a plugin into a running copy, and the page never runs code it didn't ship with.
- **Change built-in detection.** Plugins are asked at fixed points: after markdown and images, before dates and links for text; after money, units and percentages for numbers. A plugin can't put itself ahead of money.

## Adding one

1. Make a package beside `packages/music` with its own `package.json`. It depends on `@arbitrary-ui/core` and `@arbitrary-ui/viewer`, nothing above them (lint enforces it).
2. Export the plugin twice: its core half (`Plugin`: kinds of value, views, file types, messages) and the whole of it (`ViewerPlugin`: the same, plus components, icons and object layout). Music's are `packages/music/src/core.ts` and `viewer.ts`.
3. Give it a README for readers, and its examples in `src/examples/NN-category/` (listed by core's `examplesFrom`, exported from their own module, not from the plugin: a single-file build such as the exported page would carry them all inlined; a generator in `scripts/generate-examples.ts` runs with `npm run examples`; the folder goes in `.vscode/examples.code-workspace` for the VS Code extension's F5 window). Files an example names by path go in a folder of its category (music's `06-audio/claude-md/`), given to `examplesFrom` as `beside` (`?url`): the web app reads them as an opened folder's.
4. List it in `packages/shipped`: the whole plugin in `plugins.ts`, its core half in `core.ts`, its stylesheet in `layout.css`, its examples in `examples.ts`. Every host (web page, exported page, Chrome extension, VS Code extension) installs the plugin list; only the web app, which has the example library, imports the examples (lint holds the single-file builds to it). The README's **Built-in plugins** gets a line linking its README. Nothing else changes.
5. Its specs install it themselves (`install(plugin)`), and check the app without it where that matters (`uninstall`).

[How it fits together](#how-it-fits-together) has the hooks, and music is the worked example of each.

### Inside a plugin's package

Every plugin we ship is laid out the same way, so its own `AGENTS.md` lists only the files particular to it.

- `README.md`: what it does for a reader. `AGENTS.md`: where its code is, for whoever changes it.
- `src/core.ts`: its core half, all a host without the viewer needs (the command line, the VS Code extension's Node side).
- `src/viewer.ts`: the whole plugin, with its components and icons.
- `src/i18n/`: its words, every key under its name.
- `src/styles.css`, when it has global rules.
- `src/examples/` and `scripts/generate-examples.ts`, when it has examples.
- Larger plugins split their code into `src/infer/` (reading, no components) and `src/render/` (components), as core and the viewer do.
- Its specs follow [testing.md](testing.md): node specs in a project named after its folder (`npx vitest run --project music`), rendering specs under `--project browser packages/music`.

## Leaving one out

A build without a plugin takes it out of the same four places in `packages/shipped`, out of its `package.json`, and out of the README's list of built-in plugins. Its examples and its docs go with it. The app's specs pass either way: specs of a plugin's behaviour live in its package, and the app's own specs of plugin plumbing use a made-up plugin (`apps/web/src/web/workspace/test-plugin.ts`). What the plugin recognised then shows as plain data: a sound link as a link, lyrics as text.

## How it fits together

```
core  ←  viewer  ←  plugins (music, a buyer's)  ←  shipped  ←  apps (web, Chrome, VS Code)
```

- **core** (`packages/core/src/plugins.ts`): the registry and the hooks that need no components, on `Plugin`. `install()` turns plugins on for the whole page, in order; the first plugin to claim a value has it.
  - `ValueKind`: detectors for strings and numbers, a `hinted` formatter, `opensBelow`. A detector returns a `Formatted` whose `kind` is the plugin's own, its payload in `data`.
  - `StructureView`: `detect` for data whose hints ask for no view, `hinted` for `"view": name` (its `description` goes into the hints schema), drawn `above` the data or `instead` of it. Either returns the view's model.
  - `FileType`: extensions and the MIME type the open dialog offers them under. A text type opens as its text, for the plugin's value kinds to recognise (lyrics); one with `document` opens as what its bytes say (a sound file) and is never saved back. `companion` joins a same-named file's text to it (`song.lrc` by `song.mp3`), `together` gives the hints for several opened at once (a playlist).
  - `messages`: its words.
- **viewer** (`packages/viewer/src/plugins.ts`): `ViewerPlugin` adds
  - `components` by kind or view name, given `ValueProps` or `ViewProps` (with the model);
  - `fences`: a component per language a markdown fenced block names (`mermaid`), given `FenceProps` and mounted in the block's figure with the page's context, in place of the code; a `FenceDrawing` with `draws` takes only the blocks it reads;
  - `objectLayout`: runs as each object view starts, so Svelte context it sets reaches the object's fields; says which one-line fields take their row whole and which one goes in a column beside them (`.au-aside`), and can mark which image the document is about (`markShownLarge` from `viewer/render/context`), which the viewer then shows fitted to the pane instead of as a thumbnail;
  - `statusBar`: a component the web app shows in its status bar for as long as the page lives, whatever document is open (music's player, `NowPlaying.svelte`). Hosts without a status bar leave it out, so a plugin must work without it;
  - icons.
- **shipped** (`packages/shipped`): what this build ships. `install.ts` is imported by every host's entry, `layout.css` by every host's stylesheet, `core.ts` by the VS Code extension's Node side (which needs file types, not components), `hints-schema.ts` by the step that writes the VS Code hints schema.
- **Translations**: a plugin's catalogs live in its package, every key under its name (`music.play`), typed by its own generated `message-args.ts`. `npm run i18n` writes every package's.

## Backlog

What a buyer would still trip on, most likely first.

- **Three lists for one plugin.** Adding a plugin means `plugins.ts`, `core.ts` and `layout.css` in `packages/shipped`. A spec catches the first two disagreeing; nothing catches a missing stylesheet, whose only symptom is unstyled components. A plugin package with fixed export names (`core`, `viewer`, `styles.css`) would let one list generate the rest.
- **No stable contract.** The hooks are our internal interfaces. When we change one, a buyer's plugin stops compiling and nothing warned them. Wanted: a version number for the plugin contract, and a spec plugin that exercises every hook, so a change that breaks plugins fails our build first.
- **Hooks a buyer will ask for next.** Hint options of their own (not only `format` and `view` names), charts, actions in the web app's folder listing or toolbar, settings, behaviour in the Chrome extension's capture or the VS Code extension's Node side.
- **Untyped payloads.** A plugin's value carries its data as `unknown` and a view's model as `any`; components cast them back. Typing them by kind would catch a mismatch at compile time.
- **Order is fixed.** The first installed plugin wins a value, and plugins only ever run at their fixed points. Two plugins wanting the same values, or one wanting to go before a built-in rule, need a priority.
- **Install first, or words go missing.** A message looked up before its plugin is installed is cached as its key. Every host installs at its entry, before anything shows; a warning when `t` runs before installing would make the mistake visible.
- **A reader's translation covers plugins by hand.** A reader adding a language copies `en.yaml`; music's words are in another file they also have to find and copy.
