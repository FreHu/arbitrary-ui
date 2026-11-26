import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { diagramsCore } from './core';
import Mermaid from './Mermaid.svelte';
import { readMermaid } from './mermaid';

/** Draws Mermaid's flowcharts in markdown, in the viewer's colors; other diagrams stay code. */
export const diagrams: ViewerPlugin = {
	...diagramsCore,
	fences: {
		mermaid: { component: Mermaid, draws: (code) => !!readMermaid(code) }
	}
};
