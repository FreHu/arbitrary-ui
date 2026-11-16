import type { ViewerPlugin } from '@arbitrary-ui/viewer/plugins';
import { diagramsCore } from './core';
import Mermaid from './Mermaid.svelte';
import { readMermaid } from './mermaid';

/** Mermaid's flowcharts in markdown, drawn in the viewer's colours; other diagrams stay code. */
export const diagrams: ViewerPlugin = {
	...diagramsCore,
	fences: {
		mermaid: { component: Mermaid, draws: (code) => !!readMermaid(code) }
	}
};
