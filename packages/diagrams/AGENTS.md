# Diagrams plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/flowchart.ts`, `src/layout.ts`, `src/Flowchart.svelte`: reading a flowchart, placing it with dagre, drawing it.
- `src/sequence.ts`, `src/sequence-layout.ts`, `src/SequenceDiagram.svelte`: same for sequence diagram.
- `src/pie.ts`, `src/MermaidPie.svelte`: reading a pie, shown by viewer's `PieChart`.
- `src/quadrant.ts`, `src/MermaidQuadrant.svelte`: reading a quadrant chart, shown by viewer's `ScatterChart` as a quadrant chart (Mermaid's layout: square, axis ends, no numbers).
- `src/xychart.ts`, `src/MermaidXyChart.svelte`: reading XY chart, shown by viewer's `BarChart` (grouped, with lines, axis titles, range).
- `src/states.ts`: reading state diagram into flowchart's nodes, edges, subgraphs - flowchart's layout + drawing take over from there.
- shared by every diagram: `src/Diagram.svelte`, `src/code-toggle.svelte.ts`, `src/measure.ts`, `src/TextLines.svelte`, `svg-file.ts` (viewer's, `packages/viewer/src/render/`).
  - frame, arrowheads, look
  - menu's lines for its code + SVG
  - text measured in page's font
- `src/source-lines.ts`: shared by every reader: diagram's lines after its header, line's statements split at `;`, `<br>` as line break, Mermaid's character codes (`#59;`, `#quot;`). `mermaidText` turns a label as written into its text (quotes, markdown strings, `<br>`, codes; options for what differs per diagram type), `titleOf` reads a `title` line: every reader uses them, none unquotes its own.
- `src/mermaid.ts`, `src/Mermaid.svelte`, `src/viewer.ts`: which ` ```mermaid ` blocks it draws (`ViewerPlugin.fences` with `draws`).
