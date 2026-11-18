# Diagrams

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)): Mermaid's flowcharts, sequence and state diagrams in markdown, drawn in the viewer's own colours, light and dark, in every theme. They are most of the Mermaid in markdown files: on GitHub, about 70% flowcharts, 15% sequence and 3% state diagrams.

Every drawn diagram stays text in the page, for search and copying. **Right-click** one to show its code under it, or for **SVG**: copy it or download it as a file, in the colours it has on the page. A diagram with a line it can't read stays its code, as do the other kinds of Mermaid diagram, under the caption "Mermaid diagram": a drawing that's wrong would be worse.

## Mermaid flowcharts

A ` ```mermaid ` block that starts with `flowchart` or `graph` is drawn: flowcharts are most of the Mermaid people and LLMs write. What it reads, by [Mermaid's documentation](https://mermaid.js.org/syntax/flowchart.html):

- The direction: `TB`/`TD`, `BT`, `LR`, `RL`.
- Every node shape by its brackets (`[ ]`, `( )`, `([ ])`, `[[ ]]`, `[( )]`, `(( ))`, `((( )))`, `> ]`, `{ }`, `{{ }}`, `[/ /]`, `[\ \]`, `[/ \]`, `[\ /]`), and the named shapes of `A@{ shape: …, label: … }`.
- Labels quoted, with `<br>` breaks, Mermaid's `#quot;` codes, and markdown strings (``"`**bold**`"``, shown plain).
- Edges `-->`, `---`, `-.->`, `==>`, `~~~`, with `o` and `x` ends, both ways (`<-->`), longer (`--->`), and labelled (`-->|yes|`, `-- yes -->`).
- Chains (`A --> B --> C`), groups (`A & B --> C`), and subgraphs, nested, with titles.
- Styling (`classDef`, `class`, `style`, `linkStyle`, `:::name`), `click` and `direction` inside a subgraph are read and left out: the chart takes the viewer's colours.

The layout is [dagre](https://github.com/dagrejs/dagre)'s (MIT): ranks along the direction, crossings kept few. The text is the page's font, wrapped as Mermaid wraps it.

**Right-click** a chart to lay it out another way: its direction (down, right, up, left, whatever its code says), the spacing (compact, normal, roomy), lines curved or straight, and the labels on lines shown or left out. The choices last until the page reloads.

## Mermaid sequence diagrams

A ` ```mermaid ` block that starts with `sequenceDiagram` is drawn: a lifeline per participant, the messages going down between them. What it reads, by [Mermaid's documentation](https://mermaid.js.org/syntax/sequenceDiagram.html):

- Participants and actors, declared (`participant A as Alice`, `actor B`) or met in a message, in the order they come.
- Messages with every arrow (`->`, `-->`, `->>`, `-->>`, `-x`, `--x`, `-)`, `--)`, `<<->>`, `<<-->>`), to another participant or back to the same one.
- Activations, by `activate`/`deactivate` or a message's `+`/`-`: a bar on the lifeline, the arrows meeting its edge.
- Notes left of, right of or over one participant, or over two.
- Blocks, nested: `loop`, `alt`/`else`, `opt`, `par`/`and`, `critical`/`option`, `break`, framed around the participants they involve, and `rect`, a tint behind them. `box` is read and left out.
- `autonumber`: each message numbered.

`create`, `destroy` and links leave the diagram as its code. **Right-click** to number the messages, or to leave out the participants drawn again at the bottom.

## Mermaid state diagrams

A ` ```mermaid ` block that starts with `stateDiagram-v2` or `stateDiagram` is drawn with the flowchart's layout and look, and its right-click menu. What it reads, by [Mermaid's documentation](https://mermaid.js.org/syntax/stateDiagram.html):

- States and transitions (`A --> B : label`), named (`state "Waiting for payment" as Wait`) and described (`Wait : up to a day`, a line under the name).
- `[*]`: a start dot where a transition leaves it, an end bullseye where one arrives.
- Composite states (`state Packing { … }`), nested, framed around their own states with their own start and end. A transition into one goes to its start (or its first state), one out of it leaves from its end (or its last state): the layout draws no line to a frame.
- `<<fork>>` and `<<join>>` as a bar across the way it runs, `<<choice>>` as a small diamond.
- Notes left or right of a state, on one line or up to `end note`, tied to it by a dotted line.
- The direction, for the whole diagram: Mermaid lets a composite state run its own way, here it runs the diagram's.
- Styling (`classDef`, `class`, `:::name`), `hide empty description` and the `--` between concurrent regions are read and left out.

## Mermaid pie charts

A ` ```mermaid ` block that starts with `pie` (`pie showData`, `pie title Orders`) shows as the viewer's own pie chart: its colours, its legend with each value as written and its share, its tooltips, and its right-click menu, which orders the slices and copies or downloads them as CSV, with **Show the code** added. Each slice is a line `"Label" : value`; `title` names it on a line of its own too. Past eight slices the smallest share one, as in any pie here.

## Mermaid XY charts

A ` ```mermaid ` block that starts with `xychart-beta` or `xychart` shows as the viewer's own bar chart, with their colours, tooltips and right-click menu (copy or download as a picture or as CSV), with **Show the code** added. What it reads, by [Mermaid's documentation](https://mermaid.js.org/syntax/xyChart.html) and its grammar:

- `title`, and `horizontal` after the header: bars across, the categories down the side.
- `x-axis` with an optional title, then a list of categories (`[Jul, Aug, "Sep 2026"]`) or a range (`2020 --> 2026`), whose numbers are spread over the points as Mermaid places them. With no x axis, the points are numbered from 1.
- `y-axis` with an optional title and range.
- `bar [...]` and `line [...]`, named or not (`line "Target" [...]`), as many as written. A line's point labels (`5 "high"`) are read and left out.
- Text as Mermaid's grammar reads it: quoted, a markdown string (``"`**bold**`"``, shown plain), or unquoted words in ASCII letters and digits. `accTitle`, `accDescr` and `%%` comments are read and left out.

One block draws one chart: its bars as columns (across with `horizontal`), its lines over them on the same scale, each point at the middle of its category (with `horizontal`, the lines run down the chart), the axis titles along their axes. Hovering a category shows every series' value there, the legend names each, and the picture and CSV take the lines along. An unnamed series takes the y axis' title when it's the only one, else "Series 2".

Where it differs from Mermaid, on purpose:

- **Unquoted text keeps its spaces**: `title Orders per month` shows "Orders per month"; Mermaid's grammar runs the words together ("Orderspermonth").
- **Several bar series stand side by side** in each category; Mermaid draws them over each other at the same place, so a shorter bar hides behind a taller one only by the order they're written in. Side by side shows the same numbers with none hidden.
- **A y range the data doesn't fit is ignored.** When every value of bars and lines lies within it, the range is the scale, as in Mermaid, a start above zero included. When any value lies outside it, the chart draws as if no range were given; Mermaid keeps the range and draws a bar over its top past the plot, over the title, and one under its bottom not at all. Without a range, the scale runs from zero to the highest value of bars and lines (Mermaid starts at the lowest value, so its smallest bar has no height). A range whose start isn't below its end is left out. The y axis' title shows either way.

A block stays its code when a value list has fewer values than there are categories (Mermaid leaves gaps there), when series over a range have different lengths (their points would sit apart), or when a statement doesn't read: text in brackets or letters outside ASCII unquoted, an empty value.

## Inside

- `src/flowchart.ts`, `src/layout.ts`, `src/Flowchart.svelte`: reading a flowchart, placing it with dagre, drawing it.
- `src/sequence.ts`, `src/sequence-layout.ts`, `src/SequenceDiagram.svelte`: the same for a sequence diagram.
- `src/pie.ts`, `src/MermaidPie.svelte`: reading a pie, shown by the viewer's `PieChart`.
- `src/xychart.ts`, `src/MermaidXyChart.svelte`: reading an XY chart, shown by the viewer's `BarChart` (grouped, with lines, axis titles and range).
- `src/states.ts`: reading a state diagram into a flowchart's nodes, edges and subgraphs, which the flowchart's layout and drawing take from there.
- `src/Diagram.svelte`, `src/code-toggle.svelte.ts`, `src/measure.ts`, `src/TextLines.svelte`, `src/svg-file.ts`: what every diagram shares: its frame, arrowheads and look, the menu's lines for its code and SVG, its text measured in the page's font.
- `src/mermaid.ts`, `src/Mermaid.svelte`, `src/viewer.ts`: which ` ```mermaid ` blocks it draws (`ViewerPlugin.fences` with `draws`).
