# Diagrams plugin

- **Which kinds come first:** five kinds are 95% of the Mermaid blocks on GitHub: flowcharts about 63%, sequence diagrams 18%, class and entity relationship diagrams 5% each, state diagrams 3%. The other kinds drawn are under 1% each; block and C4, not drawn, are about 0.5% each; the rest are rarer than 0.1%. Measured on 4,769 blocks from 1,775 repositories, December 2026.

- `src/source-lines.ts`: shared by every reader (`mermaidText` unquotes labels, `titleOf` reads `title`); every reader uses them, none unquotes its own.
- Diagrams laid out by dagre (flowcharts, state, class and entity relationship diagrams) share `src/layout.ts`, its menu (`src/layout-menu.svelte.ts`), `src/EdgeLabel.svelte` and `src/Cluster.svelte`.
- dagre runs in `src/dagre-run.ts`: on the page for small diagrams, in `src/layout.worker.ts` (inline, through the viewer's `WorkerChannel`) above `SYNC_UP_TO` (`src/layout-estimate.ts`). `src/layouts.svelte.ts` (`DagreLayout`) decides which, keeps layouts (`src/layout-cache.ts`) and lines requests up (`src/layout-queue.ts`). Components build a job (`flowchartJob`, `classesJob`, `entitiesJob`) and never call dagre.
- Browser specs show their blocks through `showMermaid` and find what's drawn with the other helpers in `src/diagram-page-testing.ts`; node specs measure text with `fakeMeasure` (`src/diagram-testing.ts`).
- `src/Diagram.svelte` frames every diagram and adds the menu line that shows its code (`src/code-toggle.svelte.ts`).
- The frame under it comes from the viewer, so a diagram the viewer draws of its own looks the same: the SVG, line ends, shared look and the menu's SVG line (`packages/viewer/src/render/diagram/DiagramFrame.svelte`). So do text measurement (`measure.ts`), lines of text (`TextLines.svelte`) and curved lines (`edge-path.ts`), beside it. SVG export is `packages/viewer/src/render/charts/svg-file.ts`.
