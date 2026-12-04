# Diagrams plugin

- **Which kinds come first:** flowcharts, sequence and state diagrams are most of the Mermaid in markdown files. On GitHub, about 70% are flowcharts, 15% sequence diagrams and 3% state diagrams.

- `src/source-lines.ts`: shared by every reader (`mermaidText` unquotes labels, `titleOf` reads `title`); every reader uses them, none unquotes its own.
- `src/Diagram.svelte` frames every diagram and adds the menu line that shows its code (`src/code-toggle.svelte.ts`).
- The frame under it comes from the viewer, so a diagram the viewer draws of its own looks the same: the SVG, line ends, shared look and the menu's SVG line (`packages/viewer/src/render/diagram/DiagramFrame.svelte`). So do text measurement (`measure.ts`), lines of text (`TextLines.svelte`) and curved lines (`edge-path.ts`), beside it. SVG export is `packages/viewer/src/render/charts/svg-file.ts`.
