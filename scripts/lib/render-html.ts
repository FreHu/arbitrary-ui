// A document rendered to HTML on the server, the way a library would hand it back: no script
// takes the page over afterwards, so Svelte's hydration markers (<!--[-->…) are left out.
import ValueViewer from '@arbitrary-ui/viewer/ValueViewer.svelte';
import type { ViewerSettings } from '@arbitrary-ui/viewer/types';
import { render } from 'svelte/server';

export function renderHtml(value: unknown, settings: ViewerSettings) {
	const { head, body } = render(ValueViewer, { props: { value, settings } });
	// Text from the document arrives escaped (`&lt;!--`): every comment here is Svelte's own.
	return (head + body).replace(/<!--[\s\S]*?-->/g, '');
}
