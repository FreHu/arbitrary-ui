# Diagrams

Mermaid diagrams in markdown are drawn: flowcharts, sequence, state, class and entity relationship diagrams, Gantt charts, timelines, user journeys, git graphs, mind maps, and pie, quadrant and XY charts. They take the page's colors, light and dark, in every theme.

## Every diagram

- Every drawn diagram stays text in the page, so you can search it and copy from it.
- A diagram too wide for the page shows in a pane instead of shrinking until it can't be read. Drag it to move it, Ctrl+wheel or a pinch zooms it, and it can fill the window. **SVG** still takes the whole diagram at its own size.
- **Right-click** a diagram to show its code under it.
- **Right-click** also offers **SVG**: copy the diagram, or download it as a file, in the colors it has on the page.
- A diagram's `accTitle` names it to a screen reader, and its `accDescr` describes it, as in Mermaid. `accDescr` can be one line or a `{ … }` block. This works whatever the kind of diagram.

A diagram stays as its code, under the caption "Mermaid diagram", when:

- it has a line that can't be read
- it is a kind of Mermaid diagram that isn't drawn

A drawing that's wrong would be worse than the code.

Mermaid code is colored wherever it shows: under a drawing, in place of one, and in a block named `mmd`. Each kind's first word, the words statements start with, labels, arrows and comments each take their own color.

## Mermaid flowcharts

A ` ```mermaid ` block that starts with `flowchart` or `graph` is drawn.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/flowchart.html) describes them:

- The direction: `TB`/`TD`, `BT`, `LR`, `RL`.
- Every node shape by its brackets (`[ ]`, `( )`, `([ ])`, `[[ ]]`, `[( )]`, `(( ))`, `((( )))`, `> ]`, `{ }`, `{{ }}`, `[/ /]`, `[\ \]`, `[/ \]`, `[\ /]`), and the named shapes of `A@{ shape: …, label: … }`.
- Labels:
  - quoted
  - with `<br>` breaks
  - with Mermaid's `#quot;` codes
  - markdown strings (``"`**bold**`"``), shown plain
  - written over several lines, each break kept
- Edges `-->`, `---`, `-.->`, `==>`, `~~~`:
  - with `o` and `x` ends
  - both ways (`<-->`)
  - longer (`--->`)
  - labeled (`-->|yes|`, `-- yes -->`, `--yes-->`)
- Chains (`A --> B --> C`) and groups (`A & B --> C`).
- Ids with `/` and `::` in them (`app/api`, `JE::WorldMap`), as generated dependency graphs write them.
- Subgraphs, nested, with titles. An edge to a subgraph goes to the first node written inside it, and one from it leaves from the last, as a state diagram's composite states do.

These are read and left out, because the chart takes the viewer's colors:

- styling (`classDef`, `class`, `style`, `linkStyle`, `:::name`)
- `click`
- `direction` inside a subgraph

The text uses the page's font and wraps as Mermaid wraps it.

**Right-click** a chart to lay it out another way. The choices last until the page reloads.

- its direction: down, right, up, left, or whatever its code says
- the spacing: compact, normal or roomy
- lines curved or straight
- the labels on lines shown or left out

A big diagram is laid out without holding up the page. Until it is drawn, it shows a frame with its name. After a layout choice, the drawing before it stays, dimmed. Switching back to a choice made before draws at once.

## Mermaid sequence diagrams

A ` ```mermaid ` block that starts with `sequenceDiagram` is drawn.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/sequenceDiagram.html) describes them:

- Participants and actors, in the order they come. They can be declared (`participant A as Alice`, `actor B`) or first appear in a message. A name may hold a hyphen (`api-gw`).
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

## Mermaid class diagrams

A ` ```mermaid ` block that starts with `classDiagram` is drawn. Each class is a box of three compartments: its name, its attributes, its methods. It is laid out as a flowchart is, with the same right-click menu.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/classDiagram.html) describes them:

- Classes: `class A`, `class A { … }` (its body on the same line too, `;` between members), `class A["Label"]`, and members one by one (`A : +int count`).
- Members with their visibility (`+ - # ~`). A method's return type is shown after a colon (`+total() : Decimal`).
- `$` static members, underlined; `*` abstract methods, in italics.
- Generics `~T~`, nested too, shown as `<T>`.
- Annotations (`<<interface>>`), in the box, after the class's name or on their own line.
- Relations `<|--`, `*--`, `o--`, `-->`, `--`, `..>`, `..|>`, `..`:
  - either way round
  - two-way (`<|--|>`)
  - with cardinalities (`"1" --> "*"`)
  - labeled (`: label`)
- Namespaces, drawn as frames.
- Notes, on the diagram or for a class (`note for A "…"`).
- The direction.

These are read and left out, because the diagram takes the viewer's colors: styling (`classDef`, `style`, `cssClass`, `:::name`), `click`, `callback` and `link`. A lollipop interface (`()--`) keeps the diagram as its code.

## Mermaid entity relationship diagrams

A ` ```mermaid ` block that starts with `erDiagram` is drawn. Each entity is a box with its name and a table of its attributes: type, name, keys, comment. Each relationship is a line whose ends show how many take part, in crow's-foot notation. A relationship that doesn't identify is dashed. It is laid out as a flowchart is, with the same right-click menu.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/entityRelationshipDiagram.html) describes them:

- Entities, plain or quoted, with an alias (`p[Person]`).
- Attributes: `PK`, `FK` and `UK` keys, `*name` as a primary key, a quoted comment, types such as `string(99)` and `decimal(10,2)`.
- The cardinality symbols on either side, and their word forms (`only one`, `zero or more`, `1+`).
- `to` and `optionally to`, as `--` and `..`.
- Labels, quoted or empty, and the direction.

Styling (`style`, `classDef`, `class`, `:::name`) is read and left out. A block with subgraphs stays as its code.

## Mermaid pie charts

A ` ```mermaid ` block that starts with `pie` shows as the viewer's own pie chart. Examples are `pie showData` and `pie title Orders`.

- Each slice is a line `"Label" : value`.
- `title` names the chart. It can also be on a line of its own.
- The chart has the viewer's colors and tooltips.
- Its legend shows each value as written, and its share.
- Its right-click menu orders the slices and copies or downloads them as CSV. **Show the code** is added to it.
- Past eight slices, the smallest share one slice, as in any pie chart here.

## Mermaid quadrant charts

A ` ```mermaid ` block that starts with `quadrantChart` shows as the viewer's own quadrant chart. It is laid out as Mermaid lays it out:

- Each quarter is named in its corner, or in its middle while there are no points yet. `quadrant-1` is top right, `quadrant-2` top left, `quadrant-3` bottom left and `quadrant-4` bottom right.
- Each axis's ends are named under (or beside) its halves, for example `x-axis Low Reach --> High Reach`. One end can stand alone.
- There are no numbers on the axes.

Each point is a line such as `Campaign A: [0.3, 0.6]`. Its name shows beside its dot where there's room, clear of the quarters' names. On hover it always shows.

`title` names the chart. These are read and left out, because the chart takes the viewer's colors:

- a point's `radius`, `color` and `:::class`
- `classDef`

Its right-click menu copies or downloads the chart as an image or as CSV. **Show the code** is added to it.

## Mermaid XY charts

A ` ```mermaid ` block that starts with `xychart-beta` or `xychart` shows as the viewer's own bar chart. It has the viewer's colors, tooltips and right-click menu, which copies or downloads it as an image or as CSV. **Show the code** is added to the menu.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/xyChart.html) and its grammar describe them:

- `title`.
- `horizontal` after the header: bars run across, and the categories go down the side.
- `x-axis` with an optional title, then either:
  - a list of categories (`[Jul, Aug, "Sep 2026"]`)
  - a range (`2020 --> 2026`), whose numbers are spread over the points as Mermaid places them

  With no x axis, the points are numbered from 1.

- `y-axis` with an optional title and range. The chart is drawn on that range. Where a bar or point goes past an end, that end moves to the next round number that covers it, and a note under the chart says so.
- `bar [...]` and `line [...]`, named or not (`line "Target" [...]`), as many as written. A line's point labels (`5 "high"`) are read and left out.
- Text as Mermaid's grammar reads it: quoted, a markdown string (``"`**bold**`"``, shown plain), or unquoted words in ASCII letters and digits.
- `%%` comments, which are read and left out.

One block draws one chart:

- Its lines are drawn over the bars on the same scale. Each point sits at the middle of its category. With `horizontal`, the lines run down the chart.
- Hovering over a category shows every series' value there.
- The image and the CSV include the lines.
- An unnamed series takes the y axis' title when it's the only series. Otherwise it is named "Series 2" and so on.

### Where it differs from Mermaid, on purpose

- **Unquoted text keeps its spaces.** `title Orders per month` shows "Orders per month". Mermaid's grammar runs the words together ("Orderspermonth").
- **Several bar series stand side by side** in each category. Mermaid draws them over each other in the same place, so whether a shorter bar is hidden depends only on the order they're written in. Side by side shows the same numbers with none hidden.
- **A y range the data doesn't fit widens to fit it.**
  - A range every value fits is the scale, as in Mermaid, including a start above zero.
  - A value past its top or under its start moves that end alone to cover it. The note names the values: "The axis is stated as 0 to 1,200; it runs to 1,500 to fit March (1,450)."
  - Mermaid keeps the range and says nothing. A bar past the top stops at the plot's edge, as if that were its value. A line is cut off there, and a bar under the start isn't drawn at all.
  - Without a range, the scale runs from zero to the highest value of the bars and lines. Mermaid starts at the lowest value, so its smallest bar has no height.
  - A range whose start isn't below its end is left out.
  - The y axis' title shows either way.

A block stays as its code when:

- a value list has fewer values than there are categories (Mermaid leaves gaps there)
- series over a range have different lengths (their points would sit apart)
- a statement doesn't read, such as unquoted text in brackets, unquoted letters outside ASCII, or an empty value

## Mermaid Gantt charts

A ` ```mermaid ` block that starts with `gantt` is drawn.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/gantt.html) describes them:

- `title` and `section`.
- Tasks, `Name : [tags,] [id,] start, end`:
  - tags `done`, `active`, `crit`, `milestone`, `vert`
  - a start by date, `after` one or more tasks, or none (it follows the task before)
  - an end by date, `until` a task, or a duration in `ms`, `s`, `m`, `h`, `d`, `w`, `M`, `y`
- `dateFormat` with `YYYY`, `YY`, `M`, `MM`, `D`, `DD`, `H`, `HH`, `m`, `mm`, `s`, `ss`, `SSS` and `[text]`.
- `axisFormat` in d3's time format, `tickInterval`, `weekday`, `topAxis`.
- `excludes` (`weekends`, weekday names, dates), `weekend friday`, `includes`, `inclusiveEndDates`.
- `todayMarker off`.

`click` and the today line's own styling are read and left out.

Done tasks are muted, critical ones take the danger color, and milestones are diamonds. Skipped days are shaded, and a task that runs over them grows by as many days, as in Mermaid. The line at today is the real today, shown when it falls inside the chart.

### Where it differs from Mermaid, on purpose

- Dates are counted as written, the same in every time zone.
- A chart of times alone (`dateFormat HH:mm`) shows its axis as times, not dates.
- An end set by `until` stays where it is when days are skipped.
- A date in a format it can't read, or a task `after` one that isn't there, leaves the block as code. Mermaid would put it at today.

## Mermaid timelines

A ` ```mermaid ` block that starts with `timeline` is drawn. Its periods run left to right along a line, and each period's events are stacked under it.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/timeline.html) and its grammar describe them:

- `title`.
- Periods with their events: `2024 : Lease signed : Keys handed over`. A line starting with `:` adds events to the period before it.
- An event starts at a colon with a blank after it, so `10:30` stays inside one event.
- `section`, which groups the periods after it. Each section is a tinted band behind its periods, in a color of its own. Periods before the first section have no band.
- Without sections, each period has a color of its own.
- `<br>` as a line break. Long text wraps to its column.
- `#` after a period, and `%%`, which start comments.

Styling and themes are read and left out.

### Where it differs from Mermaid, on purpose

- **`timeline TD` runs left to right too.** The periods and events are the same; only the direction differs.

## Mermaid user journeys

A ` ```mermaid ` block that starts with `journey` is drawn. Its tasks run left to right under their sections. Under each task is a face, higher the better its score: a smile above 3, a straight mouth at 3, a frown below. Each actor has a colored dot in the legend and on every task they take part in.

It reads `title`, `section`, and tasks as `Name: score: Actor, Actor`, as [Mermaid's documentation](https://mermaid.js.org/syntax/userJourney.html) describes them. Actors are optional. Scores run from 0 to 5, as Mermaid's grammar reads them. Any other score, or a line it can't read, leaves the block as code. Section colors and theme settings are left out.

## Mermaid git graphs

A ` ```mermaid ` block that starts with `gitGraph` is drawn, left to right, or down or up with `gitGraph TB:` and `gitGraph BT:`.

- Each branch is a lane in a color of its own, its name at the start.
- Commits are dots on their branch's lane: a cross for `REVERSE`, a square for `HIGHLIGHT`, a ring for a merge.
- Lines bend where a branch leaves and where it merges back.
- Ids and tags written in the code show beside the dots. Mermaid makes up a random id for a commit written without one; none is shown here.
- A cherry-pick is tagged with the commit it copies.

It reads `commit`, `branch` (with `order`), `checkout` and `switch`, `merge` and `cherry-pick`, as [Mermaid's documentation](https://mermaid.js.org/syntax/gitgraph.html) describes them, and a main branch renamed in the configuration.

A checkout of a branch never made, a merge of an unknown branch, or a cherry-pick of an id never written leaves the block as code, as Mermaid stops at them. These are read and left out: `msg`, colors, `showBranches`, `showCommitLabel`, `rotateCommitLabel`, `parallelCommits`.

## Mermaid mind maps

A ` ```mermaid ` block that starts with `mindmap` is drawn.

It reads the following, as [Mermaid's documentation](https://mermaid.js.org/syntax/mindmap.html) describes them:

- The tree, by indentation. A line's parent is the nearest line above it that is indented less, so only how far lines are indented compared with each other counts.
- Every node shape: `[square]`, `(rounded)`, `((circle))`, `))bang((`, `)cloud(`, `{{hexagon}}`, and plain text, drawn as text over a line. A node can have an id before its shape (`id[text]`) or not.
- Quoted labels and markdown strings (``"`**bold** text`"``), shown plain, over several lines when written so. `<br>` breaks a line.

Icons (`::icon(…)`) and classes (`:::urgent`) are read and left out. A map with more than one root stays as its code, as Mermaid refuses it.

Each branch from the root takes a color of its own, and its lines get thinner further out.

### Where it differs from Mermaid, on purpose

Mermaid spreads a mind map's branches in a circle around the root. Here they grow to the right and the left of it, as a tree. Each side reads from top to bottom in the order they're written, and the two sides end in about as many topics. A root written as plain text is drawn as a rounded box.
