# Diagrams

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). It draws Mermaid diagrams in markdown: flowcharts, sequence and state diagrams, and pie, quadrant and XY charts. They take the viewer's own colours, light and dark, in every theme.

Flowcharts, sequence and state diagrams are most of the Mermaid in markdown files. On GitHub, about 70% are flowcharts, 15% sequence diagrams and 3% state diagrams.

## Every diagram

- Every drawn diagram stays text in the page, so you can search it and copy from it.
- **Right-click** a diagram to show its code under it.
- **Right-click** also offers **SVG**: copy the diagram, or download it as a file, in the colours it has on the page.
- A diagram's `accTitle` names it to a screen reader, and its `accDescr` describes it, as in Mermaid. `accDescr` can be one line or a `{ … }` block. This works whatever the kind of diagram.

A diagram stays as its code, under the caption "Mermaid diagram", when:

- it has a line the plugin can't read
- it is a kind of Mermaid diagram the plugin doesn't draw

A drawing that's wrong would be worse than the code.

## Mermaid flowcharts

A ` ```mermaid ` block that starts with `flowchart` or `graph` is drawn. Flowcharts are most of the Mermaid that people and LLMs write.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/flowchart.html) describes them:

- The direction: `TB`/`TD`, `BT`, `LR`, `RL`.
- Every node shape by its brackets (`[ ]`, `( )`, `([ ])`, `[[ ]]`, `[( )]`, `(( ))`, `((( )))`, `> ]`, `{ }`, `{{ }}`, `[/ /]`, `[\ \]`, `[/ \]`, `[\ /]`), and the named shapes of `A@{ shape: …, label: … }`.
- Labels:
  - quoted
  - with `<br>` breaks
  - with Mermaid's `#quot;` codes
  - markdown strings (``"`**bold**`"``), shown plain
- Edges `-->`, `---`, `-.->`, `==>`, `~~~`:
  - with `o` and `x` ends
  - both ways (`<-->`)
  - longer (`--->`)
  - labelled (`-->|yes|`, `-- yes -->`)
- Chains (`A --> B --> C`) and groups (`A & B --> C`).
- Subgraphs, nested, with titles.

These are read and left out, because the chart takes the viewer's colours:

- styling (`classDef`, `class`, `style`, `linkStyle`, `:::name`)
- `click`
- `direction` inside a subgraph

The layout comes from [dagre](https://github.com/dagrejs/dagre) (MIT). It places ranks along the direction and keeps crossings few. The text uses the page's font and wraps as Mermaid wraps it.

**Right-click** a chart to lay it out another way. The choices last until the page reloads.

- its direction: down, right, up, left, or whatever its code says
- the spacing: compact, normal or roomy
- lines curved or straight
- the labels on lines shown or left out

## Mermaid sequence diagrams

A ` ```mermaid ` block that starts with `sequenceDiagram` is drawn. Each participant gets a lifeline, and the messages go down between them.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/sequenceDiagram.html) describes them:

- Participants and actors, in the order they come. They can be declared (`participant A as Alice`, `actor B`) or first appear in a message.
- Messages with every arrow (`->`, `-->`, `->>`, `-->>`, `-x`, `--x`, `-)`, `--)`, `<<->>`, `<<-->>`). A message can go to another participant or back to the same one.
- Activations, by `activate`/`deactivate` or a message's `+`/`-`. Each draws a bar on the lifeline, and the arrows meet its edge.
- Notes left of, right of or over one participant, or over two.
- Blocks, nested: `loop`, `alt`/`else`, `opt`, `par`/`and`, `critical`/`option` and `break`. Each is framed around the participants it involves.
- `rect`, a tint behind the participants.
- `autonumber`, which numbers each message.

`box` is read and left out. `create`, `destroy` and links leave the diagram as its code.

**Right-click** to number the messages, or to leave out the participants drawn again at the bottom.

## Mermaid state diagrams

A ` ```mermaid ` block that starts with `stateDiagram-v2` or `stateDiagram` is drawn. It uses the flowchart's layout, look and right-click menu.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/stateDiagram.html) describes them:

- States and transitions (`A --> B : label`).
- Named states (`state "Waiting for payment" as Wait`).
- Described states (`Wait : up to a day`), drawn as a line under the name.
- `[*]`: a start dot where a transition leaves it, and an end bullseye where one arrives.
- Composite states (`state Packing { … }`), nested. Each is framed around its own states, with its own start and end.
- `<<fork>>` and `<<join>>`, drawn as a bar across the direction the diagram runs. `<<choice>>`, drawn as a small diamond.
- Notes left or right of a state, on one line or up to `end note`. A dotted line ties each to its state.
- The direction, for the whole diagram.

A transition into a composite state goes to its start, or to its first state if it has no start. A transition out of one leaves from its end, or from its last state. That's because the layout draws no line to a frame.

Mermaid lets a composite state run in its own direction. Here, every composite state runs in the diagram's direction.

These are read and left out:

- styling (`classDef`, `class`, `:::name`)
- `hide empty description`
- the `--` between concurrent regions

## Mermaid pie charts

A ` ```mermaid ` block that starts with `pie` shows as the viewer's own pie chart. Examples are `pie showData` and `pie title Orders`.

- Each slice is a line `"Label" : value`.
- `title` names the chart. It can also be on a line of its own.
- The chart has the viewer's colours and tooltips.
- Its legend shows each value as written, and its share.
- Its right-click menu orders the slices and copies or downloads them as CSV. **Show the code** is added to it.
- Past eight slices, the smallest share one slice, as in any pie chart here.

## Mermaid quadrant charts

A ` ```mermaid ` block that starts with `quadrantChart` shows as the viewer's own quadrant chart. It is laid out as Mermaid lays it out:

- A square split into four quarters, each faintly tinted.
- Each quarter is named in its corner, or in its middle while there are no points yet. `quadrant-1` is top right, `quadrant-2` top left, `quadrant-3` bottom left and `quadrant-4` bottom right.
- Each axis's ends are named under (or beside) its halves, for example `x-axis Low Reach --> High Reach`. One end can stand alone.
- There are no numbers on the axes.

Each point is a line such as `Campaign A: [0.3, 0.6]`. Its name shows beside its dot where there's room, clear of the quarters' names. On hover it always shows.

`title` names the chart. These are read and left out, because the chart takes the viewer's colours:

- a point's `radius`, `color` and `:::class`
- `classDef`

Its right-click menu copies or downloads the chart as a picture or as CSV. **Show the code** is added to it.

## Mermaid XY charts

A ` ```mermaid ` block that starts with `xychart-beta` or `xychart` shows as the viewer's own bar chart. It has the viewer's colours, tooltips and right-click menu, which copies or downloads it as a picture or as CSV. **Show the code** is added to the menu.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/xyChart.html) and its grammar describe them:

- `title`.
- `horizontal` after the header: bars run across, and the categories go down the side.
- `x-axis` with an optional title, then either:
  - a list of categories (`[Jul, Aug, "Sep 2026"]`)
  - a range (`2020 --> 2026`), whose numbers are spread over the points as Mermaid places them

  With no x axis, the points are numbered from 1.

- `y-axis` with an optional title and range.
- `bar [...]` and `line [...]`, named or not (`line "Target" [...]`), as many as written. A line's point labels (`5 "high"`) are read and left out.
- Text as Mermaid's grammar reads it: quoted, a markdown string (``"`**bold**`"``, shown plain), or unquoted words in ASCII letters and digits.
- `%%` comments, which are read and left out.

One block draws one chart:

- Its bars stand as columns, or run across with `horizontal`.
- Its lines are drawn over the bars on the same scale. Each point sits at the middle of its category. With `horizontal`, the lines run down the chart.
- The axis titles run along their axes.
- Hovering over a category shows every series' value there.
- The legend names each series.
- The picture and the CSV include the lines.
- An unnamed series takes the y axis' title when it's the only series. Otherwise it is named "Series 2" and so on.

### Where it differs from Mermaid, on purpose

- **Unquoted text keeps its spaces.** `title Orders per month` shows "Orders per month". Mermaid's grammar runs the words together ("Orderspermonth").
- **Several bar series stand side by side** in each category. Mermaid draws them over each other in the same place, so whether a shorter bar is hidden depends only on the order they're written in. Side by side shows the same numbers with none hidden.
- **A y range the data doesn't fit is ignored.**
  - When every value of the bars and lines lies within the range, the range is the scale, as in Mermaid. That includes a start above zero.
  - When any value lies outside it, the chart draws as if no range were given. Mermaid keeps the range: it draws a bar over its top past the plot, over the title, and a bar under its bottom not at all.
  - Without a range, the scale runs from zero to the highest value of the bars and lines. Mermaid starts at the lowest value, so its smallest bar has no height.
  - A range whose start isn't below its end is left out.
  - The y axis' title shows either way.

A block stays as its code when:

- a value list has fewer values than there are categories (Mermaid leaves gaps there)
- series over a range have different lengths (their points would sit apart)
- a statement doesn't read, such as unquoted text in brackets, unquoted letters outside ASCII, or an empty value
