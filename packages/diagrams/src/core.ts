import type { Plugin } from '@arbitrary-ui/core/plugins';
import { messages } from './i18n/index';

/** Holds diagrams' core half: its words. Reading a diagram needs nothing of a host's; drawing it is the viewer's. */
export const diagramsCore = {
	name: 'diagrams',
	messages
} satisfies Plugin;
