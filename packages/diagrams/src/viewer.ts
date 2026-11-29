import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { lazy } from '@arbitrary-ui/viewer/render/lazy';
import { diagramsCore } from './core';
import { readMermaid } from './mermaid';

/** Draws a diagram, its layout and drawing loaded when a document first shows one. */
const Mermaid = lazy(() => import('./Mermaid.svelte'));

/** Draws Mermaid's flowcharts in markdown, in the viewer's colors; other diagrams stay code. */
export const diagrams: ViewerPlugin = {
	...diagramsCore,
	fences: {
		mermaid: { component: Mermaid, draws: (code) => !!readMermaid(code) }
	}
};
