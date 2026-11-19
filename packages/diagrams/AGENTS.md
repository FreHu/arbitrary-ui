# Diagrams plugin

What it does for the reader is in [README.md](README.md); what a plugin may do in [docs/plugins.md](../../docs/plugins.md).

## Where things are

- `src/flowchart.ts`, `src/layout.ts`, `src/Flowchart.svelte`: reading a flowchart, placing it with dagre, drawing it.
- `src/sequence.ts`, `src/sequence-layout.ts`, `src/SequenceDiagram.svelte`: the same for a sequence diagram.
- `src/pie.ts`, `src/MermaidPie.svelte`: reading a pie, shown by the viewer's `PieChart`.
- `src/xychart.ts`, `src/MermaidXyChart.svelte`: reading an XY chart, shown by the viewer's `BarChart` (grouped, with lines, axis titles and range).
- `src/states.ts`: reading a state diagram into a flowchart's nodes, edges and subgraphs, which the flowchart's layout and drawing take from there.
- `src/Diagram.svelte`, `src/code-toggle.svelte.ts`, `src/measure.ts`, `src/TextLines.svelte`, `svg-file.ts` (the viewer's, `packages/viewer/src/render/`): what every diagram shares: its frame, arrowheads and look, the menu's lines for its code and SVG, its text measured in the page's font.
- `src/source-lines.ts`: what every reader shares: a diagram's lines after its header, a line's statements split at `;`, `<br>` as a line break, Mermaid's character codes (`#59;`, `#quot;`).
- `src/mermaid.ts`, `src/Mermaid.svelte`, `src/viewer.ts`: which ` ```mermaid ` blocks it draws (`ViewerPlugin.fences` with `draws`).

## Testing

- Node specs (`*.spec.ts`): `npx vitest run --project diagrams`.
- Rendering specs (`*.svelte.spec.ts`): `npx vitest run --project browser packages/diagrams`, under the browser lock when other agents run.
