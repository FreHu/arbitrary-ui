# Plugins

A plugin adds a feature to Arbitrary UI without editing its files, so that our next release doesn't conflict with yours. It is for a team that builds on the code, and for whoever changes our own plugins. Building on the code at a company needs [a license](https://ui.arbitrary.one/business#licensing).

A plugin is a package of source code, listed in your build. Music (`packages/music`) is the example to copy: core and the viewer never mention it.

> [!WARNING]
> The hooks aren't a stable contract yet. A release of ours can change one, and your plugin then stops compiling. Run `npm run check` after each update.

## What a plugin can add

- **Kinds of value**: a link to a song becomes a player. A `format` option can ask for the kind by name.
- **Ways to draw a structure**: a list of notes as a piano roll. A `view` option can ask for one by name.
- **Layout of an object's fields**: a field across the whole row, or in a column beside the others.
- **Kinds of file**: what opens, how it is read, and columns for a folder's table.
- **Markdown**: syntax of its own, and a drawing for a code block or inline code in a language.
- **Something in the status bar** of the web app. Other hosts have none, so the plugin must work without it.
- **Its words, styles and examples.**

## What a plugin can't do

- **Reach the network, or widen what the page may load.** The page's security policy stays ours.
- **Be loaded at run time.** It is built in. Nobody installs a plugin into a running copy.
- **Go before built-in detection.** Text is offered to plugins after markdown and images, and before dates and links. Numbers come after money, units and percentages. When two plugins claim one value, the one installed first gets it.
- **Add options of its own** to the aui file, beyond `format` and `view` names. It can't add charts, settings or actions in the toolbar or the folder listing either.

## Adding one

1. **Make a package** beside `packages/music`, with its own `package.json`. It may depend on `@arbitrary-ui/core` and `@arbitrary-ui/viewer`, and on nothing above them. Lint enforces it.
2. **Export it twice**, as music does:
   - `src/core.ts`, a `Plugin`: values, views, files, messages. The command line and VS Code's Node side load this half alone.
   - `src/viewer.ts`, a `ViewerPlugin`: the same, plus components, icons and object layout.
3. **Load what only some documents need with `import()`**: a library, or a component through the viewer's `lazy`. Every page loads the registration, so keep it small.
4. **List it in `packages/shipped`**, and in that package's `package.json`:
   - in `src/plugins.ts` and `src/core.ts`, in the same order. A spec fails when they differ.
   - its stylesheet in `src/layout.css`, if it has one. A spec fails without it.
   - its examples in `src/examples.ts`.
5. **Give it a README** for readers, linked from the last paragraph of the root README's "Making it yours".
6. **Write its specs.** They install it themselves ([testing.md](testing.md#helpers-for-specs)).

VS Code's preview leaves the PDF plugin out (`apps/vscode/src/plugins.ts`). Every other host installs the whole list.

### Inside a plugin's package

| Path                        | Holds                                                                         |
| --------------------------- | ----------------------------------------------------------------------------- |
| `README.md`                 | what it does, for a reader                                                    |
| `AGENTS.md`                 | where its code is, and its rules                                              |
| `src/core.ts`               | its core half                                                                 |
| `src/viewer.ts`             | the whole plugin                                                              |
| `src/infer/`, `src/render/` | reading without components, and components                                    |
| `src/i18n/`                 | its words, every key under its name (`music.play`). `npm run i18n` types them |
| `src/styles.css`            | its global rules, if any                                                      |
| `src/examples/<category>/`  | its examples, if any                                                          |

### Its examples

Build the list with core's `examplesFrom`, as `packages/music/src/examples/index.ts` does.

- **Export it from its own module**, never from the plugin. A single-file build, such as the exported page, would carry every example.
- **An example's file name is its id and its link.** It can't be one that the app or another plugin uses.
- **Files that an example names by path** go in a folder of its category. Pass them as `beside`.
- **Binary files** go in as `opened`, and folders of them as `openedFolders`.
- **For the F5 window**, add the folder to `.vscode/examples.code-workspace`.

## Leaving one out

Take it out of the same files in `packages/shipped`, its `package.json` and the README's links. The app's specs pass without it. What it recognized then shows as plain data: a sound link as a link, lyrics as text.

## How it fits together

```
core  ←  viewer  ←  plugins  ←  shipped  ←  apps
```

The hooks are typed and documented in two files: `packages/core/src/plugins.ts` (`Plugin`) and `packages/viewer/src/plugins.ts` (`ViewerPlugin`). `install()` turns plugins on for the whole page.

> [!WARNING]
> Install before anything shows. A message looked up before its plugin is installed is cached as its key, and the reader sees `music.play`.

### core

| Hook                      | On           | Use it to                                                                                             |
| ------------------------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| `string`, `number`        | `ValueKind`  | recognize a value. Return a `Formatted` with your own `kind`, and what your component needs in `data` |
| `fromOptions`             | `ValueKind`  | format a value whose options name your kind                                                           |
| `opensBelow`              | `ValueKind`  | show a glimpse in a table's cell, and the whole in a row below                                        |
| `detect`                  | `PluginView` | recognize a structure whose options ask for no view. Return the model your component draws            |
| `fromOptions`             | `PluginView` | draw a structure whose `view` option names it                                                         |
| `placement`               | `PluginView` | draw `above` the data, or `instead` of it                                                             |
| `extensions`, `mime`      | `FileType`   | offer the files in the open dialog. Without `document`, a file opens as its text                      |
| `document`                | `FileType`   | read a file from its bytes. It is never saved back                                                    |
| `sniff`, `reads`          | `FileType`   | tell the kind by its first bytes; read only the start and the end of a huge file                      |
| `companion`               | `FileType`   | join a file of the same name: `song.lrc` to `song.mp3`                                                |
| `together`                | `FileType`   | open several at once: a playlist                                                                      |
| `columns`                 | `FileType`   | add columns to a folder's table, read only once a person shows them                                   |
| `embeds`, `embedMaxBytes` | `FileType`   | show in place where markdown embeds the file, up to a size                                            |
| `markdown`                | `Plugin`     | add syntax to markdown, as micromark extensions                                                       |
| `fenceFiles`              | `Plugin`     | name the files a code block you draw is made from, so an export carries them                          |
| `messages`                | `Plugin`     | its words. English comes whole, every other language as a loader (`pluginWords`)                      |

What `document` may do besides returning the document:

- **Return `withOptions(document, auiOptions)`** for options the file states, such as a workbook's number formats. The reader's options win over them.
- **Return `inPart(document, { shown, total })`** when it read only the first items. The page then says so and offers **Read all**, which calls it again with `whole`. When `whole` is set, read everything: the command line has no page to say it on.
- **Return `leavingOut(document, sheets)`** when a workbook has sheets it can't show. Every host then names them. With an empty document, the file opens as that message.
- **Throw `UnreadableFile(why, detail)`** for a file it can't read. `why` is what the reader sees, and `detail` the library's own message.

### viewer

| Hook                   | Use it to                                                                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components`           | show your kinds and views, by name. They get `ValueProps`, or `ViewProps` with the model                                                          |
| `fences`, `inlineCode` | draw a code block, or inline code, by its language. With `draws`, only the blocks it can read                                                     |
| `objectLayout`         | say which field takes its row whole (`wholeRow`), and which goes beside the others (`aside`). Svelte context set here reaches the object's fields |
| `statusBar`            | show a component in the web app's status bar while the page is open                                                                               |
| `icons`                | give the icons that your core half names                                                                                                          |

A value's `data` and a view's model reach your component untyped: cast them to your own types.
