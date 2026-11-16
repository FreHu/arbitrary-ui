# Diagrams

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)): Mermaid's flowcharts in markdown, drawn in the viewer's own colours, light and dark, in every theme.

## Mermaid flowcharts

A ` ```mermaid ` block that starts with `flowchart` or `graph` is drawn: flowcharts are most of the Mermaid people and LLMs write. What it reads, by [Mermaid's documentation](https://mermaid.js.org/syntax/flowchart.html):

- The direction: `TB`/`TD`, `BT`, `LR`, `RL`.
- Every node shape by its brackets (`[ ]`, `( )`, `([ ])`, `[[ ]]`, `[( )]`, `(( ))`, `((( )))`, `> ]`, `{ }`, `{{ }}`, `[/ /]`, `[\ \]`, `[/ \]`, `[\ /]`), and the named shapes of `A@{ shape: …, label: … }`.
- Labels quoted, with `<br>` breaks, Mermaid's `#quot;` codes, and markdown strings (``"`**bold**`"``, shown plain).
- Edges `-->`, `---`, `-.->`, `==>`, `~~~`, with `o` and `x` ends, both ways (`<-->`), longer (`--->`), and labelled (`-->|yes|`, `-- yes -->`).
- Chains (`A --> B --> C`), groups (`A & B --> C`), and subgraphs, nested, with titles.
- Styling (`classDef`, `class`, `style`, `linkStyle`, `:::name`), `click` and `direction` inside a subgraph are read and left out: the chart takes the viewer's colours.

A flowchart with a line it can't read stays its code, as do the other kinds of Mermaid diagram, under the caption "Mermaid diagram": a drawing that's wrong would be worse.

The layout is [dagre](https://github.com/dagrejs/dagre)'s (MIT): ranks along the direction, crossings kept few. The text is the page's font, wrapped as Mermaid wraps it, and stays text in the page.

**Right-click** a chart to lay it out another way: its direction (down, right, up, left, whatever its code says), the spacing (compact, normal, roomy), lines curved or straight, the labels on lines shown or left out, and its code shown under it. **SVG** copies the chart or downloads it as a file, in the colours it has on the page. The choices last until the page reloads.

## Inside

- `src/flowchart.ts`: reading a flowchart into nodes, edges and subgraphs.
- `src/layout.ts`: placing it with dagre.
- `src/Flowchart.svelte`: drawing it as SVG.
- `src/mermaid.ts`, `src/Mermaid.svelte`, `src/viewer.ts`: which ` ```mermaid ` blocks it draws (`ViewerPlugin.fences` with `draws`).
