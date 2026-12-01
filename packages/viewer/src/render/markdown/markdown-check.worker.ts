// Reads a markdown text into tokens off the page's main thread, only to say when it is done (see
// markdown-check.svelte.ts): some texts take micromark far longer than their length, and the page
// stops this worker rather than freeze reading one.
import './markdown-check-dom';
import { markdownTokens } from '@arbitrary-ui/core/infer/markdown/markdown-tokens';
import { serve } from '../worker-channel';

serve<{ id: number; text: string }, { id: number }>((reply) => (m) => {
	markdownTokens(m.text);
	reply({ id: m.id });
});
