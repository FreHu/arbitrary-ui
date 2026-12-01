# Diagrams plugin

- `src/source-lines.ts`: shared by every reader (`mermaidText` unquotes labels, `titleOf` reads `title`); every reader uses them, none unquotes its own.
- Shared frame, code/SVG menu, text measurement, and SVG export: `src/Diagram.svelte`, `src/code-toggle.svelte.ts`, `src/measure.ts`, `packages/viewer/src/render/charts/svg-file.ts`.
