# arbitrary-ui

Paste or open any JSON, YAML, CSV, log or markdown file and get a readable page: tables you can sort, filter and group, formatted values, charts, comparisons, and sounds that play.

Everything happens in your browser. Nothing you open is uploaded, and opening a file fetches nothing from the internet.

- **Web app**: an editor with the data beside a live preview, an example library, and your own files and folders in the sidebar. Chromium browsers only (Chrome, Edge…): it reads folders through the File System Access API.
- **[Browser extension](#browser-extension)**: shows the JSON a website loads, as tables, in the side panel or a DevTools tab.
- **[VS Code extension](#vs-code-extension)**: a preview beside the editor for the data files in your workspace.

To run it yourself, see [docs/development.md](docs/development.md).

## What it reads

- **JSON**, including JSONC (comments, trailing commas), and JSON wrapped the way APIs send it (anti-hijacking prefixes, chunked bodies).
- **YAML** (`.yaml`, `.yml`), its comments shown as explanations of the keys they sit on.
- **CSV and TSV**, the delimiter detected. A column only becomes numbers, dates or yes/no when every value agrees: `007`, ZIP codes and long IDs stay text. Numbers read as any language writes them: `1 234,50`, `1.234.567`, `1’234.5`, `1,23,456`, Arabic or Devanagari digits. A column that could be read two ways (`1,234`: a thousand, or one and a bit) stays text, and so do phone numbers.
- **Logs** (`.log`, `.jsonl`, `.ndjson`, or pasted lines), one row per entry:
  - JSON lines (pino, bunyan, zap, Serilog, Docker)
  - logfmt (`level=info msg="…"`)
  - Apache and Nginx access logs
  - syslog
  - plain `timestamp LEVEL [thread] logger - message` lines, with stack traces kept with their entry
- **Markdown** (`.md`): front matter as fields, the text rendered, and each table in it as a real table to sort, filter and chart.
- **Sound files**: see [Sound](#sound).
- **Lyrics** (`.lrc`): see [Lyrics](#lyrics).

Encodings: a file that isn't UTF-8 has its encoding guessed. The guess always shows above the preview, with the line a wrong guess would garble most, so you can pick another. Saving writes the file back in the encoding it was read as; when an edit adds a character that encoding can't hold, it writes UTF-8 and says so.

## What it shows

Values are recognised and formatted:

- Numbers, money, percentages, sizes and durations, with IDs left without thousands separators.
- Dates, as dates or as "3 days ago".
- Statuses and tags as coloured chips.
- Links, emails and colours.
- JSON inside a string, base64, and JSON Web Tokens, decoded (signatures aren't checked).
- Images in the data (`data:image/…` or bare base64) as thumbnails. Image links show as links: nothing is downloaded.
- Images a database export wrote as bytes (PostgreSQL's `\x89504e47…`). Ones the export already damaged say so instead of showing garbage.
- Playwright accessibility snapshots, as an outline of roles and names.
- Markdown, only where it's certain: OpenAPI descriptions, fields named like `markdown`, or a hint.
- References: `$ref` pointers (OpenAPI, JSON Schema) open their target in place, and .NET's `$id`/`$ref`/`$values` read as plain lists.

Structures get a layout that fits them:

- **Objects** as label and value, nested parts in sections that open and close.
- **Lists of objects** as tables:
  - sort, filter and search; search ignores case and accents ("zofie" finds "Žofie", "strasse" "Straße"), as Unicode's default sort order compares letters
  - a path or an ID (a GUID, a token) too wide for its column loses its middle, not its end: `3f2a8c4e-…41ab07`, `/srv/exp…/orders-november.csv`; copying it still gets all of it. The `ellipsis` hint puts the "…" in the middle or at the end of any column, or wraps it whole
  - group and total, pin columns to either edge, drag their edges to resize them
  - pull nested fields up as columns
  - page through 100,000 rows
  - long cells show a glimpse and open in full under the row
- **Grids of numbers** as heatmaps, **lists of numbers** as sparklines.
- **Networks** (rows that link a "from" to a "to") as graphs.

## Comparing files

Open several files together (**Open files…**, or drop them on the page) and they become one document.

- **Configs or translations** (`config.prod.json`, `config.test.json`; `messages.en.yaml`, `messages.cs.yaml`) show side by side, one row per key:
  - Differences are highlighted. In translation files, missing keys are.
  - Lists line up by an identifying field (`id`, `key`, `name`…), so reordered items still match.
  - YAML comments come along. A translation table shows them as a **Note** column, so translators see what each message is for.
- **Two tables** (two CSV exports, two JSON lists) are compared row by row:
  - Rows are matched by a key column, which you can change.
  - Each row is marked added, removed, changed or the same. A changed cell shows its old value struck through, and how much a number moved.
  - Totals show how far they moved. **Swap** compares the other way round.
- **Songs** become a playlist: see [Sound](#sound).

## Charts

- **Grouped tables** chart their groups:
  - bars of a count or a total, stacked by another column
  - columns and lines over time
  - pie
  - box plots (**Spread**) of a number per group
- **Histogram** of a number column, from its menu.
- **Scatter** of two number columns, coloured by a third, with the correlation.
- **Colour scales** behind a number column: shade, bars, or red and blue around zero.

The **Charts** examples show each.

## Sound

- **Sound files** (`.mp3`, `.wav`, `.flac`, `.ogg`, `.opus`, `.aac`, `.m4a`, `.weba`, `.webm`) open as a player across the page:
  - a waveform you can click to jump
  - a spectrogram that scrolls as it plays, or a visualization picked over it: spectrum **Bars** as old music players had, an oscilloscope (**Scope**), a **Tunnel** of rings flying outward, a flight through **Stars**, **Birds**: a small flock for each band of the spectrum, in its colour, flying as high as its band is loud and rippling on each beat
  - **Full screen** for the picture, with the lyrics sung over it in large type; Esc returns
  - its tags: title, artist, album, year, track, genre, cover, lyrics
  - its stream: length, sample rate, bit depth, channels

  Tags are read from MP3 (ID3), FLAC and WAV. A 150 MB FLAC plays and draws in seconds, and nothing is written back to the file.

- **Sounds inside data** play too: `data:audio/…` URIs, base64 from text-to-speech APIs, and links to audio, which play from where they live without being downloaded.
- **Paths to files beside the data** (`clips/voice_123.mp3`, `img/logo.png`, as a dataset lists its clips) play and show when the data is opened from a folder.
- **Playlists**: open several songs together, or use the play button on a sidebar folder that holds songs. The list is in file-name order:
  - The track playing fills the page.
  - The songs are listed beside it.
  - Click one to play it. The next starts when one ends.

## Lyrics

- Synchronized lyrics (LRC, as `.lrc` files and lrclib.net write them) show as lines with their times.
- Beside a sound, they follow it:
  - The line being sung lights up, word by word when the file times words.
  - It shows large under the waveform.
  - Click a line to play from there.
  - The waveform marks where each line starts.
  - On a wide page they take a column of their own.
- Lyrics come from:
  - a field in the data
  - the song's own tags (ID3 `SYLT`/`USLT`, FLAC `LYRICS`)
  - a `song.lrc` beside `song.mp3`, which wins over the tags
- The **Spoken lyrics** example is read aloud by Windows' speech engine, so you can hear the timing match.

## Opening files and folders

- **Open files…** in the header, or drop files anywhere on the page. Nothing is written back.
- **Folders** opened from the sidebar stay listed between visits. Their files open with a click, and hints, CSS and labels are saved beside the file you're looking at.
- **Right-click** in an opened folder for a new file or folder, rename (**F2**), duplicate or delete (**Delete**). A data file's hints, CSS, schema and labels files are renamed, copied and deleted with it. Deleting asks first and skips the recycle bin.
- **Alt+click** a value in the preview to select it in the editor. **Alt+click** in the editor (or **Alt+Enter**) brings that value into view in the preview: sections open, tables page to the row.
- **The path under the cursor** shows in the header beside the file name (`$.orders[3].customer`). A click copies it; as a key in the hints, it applies to that value.

## Exporting a page

**Export** saves what you see as one `.html` file:

- It keeps your hints, labels, CSS, theme and language.
- A heading you give it (the `heading` hint on `$`) tops the page in big letters, whatever the data says, and names the page and its file.
- It still sorts, filters and groups.
- It opens offline: everything is inside the file, and it fetches nothing.

## Making it yours

- **Hints** say how a field shows: its label, format, currency, columns, totals, chips' colours, a chart, and markdown's headings, bold, italic and underline (`"text": ["h2", "bold"]`) without writing CSS. See [docs/customizing.md](docs/customizing.md#hints).
- **A JSON Schema** for the data is read as hints: titles, descriptions, formats, the order of columns.
- **Labels files** word the data in another language: `orders.cs.labels.json` beside `orders.json`.
- **The UI's language**: English, Czech, Slovak and Ukrainian are built in. Add another with an `xx.ui.yaml` file in an opened folder.
- **CSS and themes** restyle the preview; a theme's colours carry to the header, sidebar and editor too. Built-in themes sit beside the light/dark switch, and a `name.theme.css` in an opened folder adds your own.

All of these live beside the data file (`orders.hints.json`, `orders.css`), so they travel with it. [docs/customizing.md](docs/customizing.md) covers each.

## Browser extension

A Chromium extension that shows the JSON a website loads, in the browser's side panel. Old admin pages that fetch their grids from an API become searchable, sortable tables.

- Every JSON response the page loads while the panel is open is captured, up to 20 MB each; an XHR the page asked for as bytes (`blob`, `arraybuffer`) isn't. The page still gets its responses unchanged.
- With the panel closed, pages pay almost nothing: the extension notes what loaded but doesn't read it. Open the panel later and it lists those responses; **Reload to capture** reads them from the page's first response.
- The panel opens the newest response that holds a list, and follows new ones until you pick one.
- An **Arbitrary UI** tab in DevTools does the same from DevTools' own network log. It also sees workers and frames, but only what loaded while DevTools was open.
- Pages rendered on the server send HTML, not JSON, so there's nothing to capture. Tabs opened before installing need a reload.

It isn't in the Chrome Web Store yet: build it and load it unpacked ([docs/development.md](docs/development.md#browser-extension)).

## VS Code extension

A preview beside the editor, rendered the same way. Not on the Marketplace yet ([docs/development.md](docs/development.md#vs-code-extension)).

- **Open Preview to the Side** on a data file opens one preview that follows the active file, like VS Code's Markdown preview.
- It updates on save, along with the file's hints, CSS, labels and schema. `*.hints.json` files get completion and checking.
- The value under the cursor comes into view in the preview. **Alt+click** in the preview selects the value in the editor.
- **Compare in Preview** on several files, or **Compare Folder in Preview**, combines them as the web app does.
- `arbitraryUi.theme` picks a theme. VS Code's language picks the UI's.

## License

Free for personal use, noncommercial organizations, and companies with fewer than 100 people and under $1 million in revenue: the [PolyForm Noncommercial or PolyForm Small Business License 1.0.0](LICENSE.md), whichever fits. Bigger companies buy one license that covers every part: see [LICENSING.md](LICENSING.md).
