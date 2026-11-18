import { mount, unmount } from 'svelte';
import CodeBlockTools from './CodeBlockTools.svelte';
import { inBackground } from './in-background';

/**
 * Wrapping and filling the window, for each code block in `root` (or `root` itself): a
 * `.code-frame` holding the `<pre>` and, optionally, a `.code-tools` row of its own buttons
 * (Copy) the new ones go before. Markdown's blocks are HTML (core's markdownHtml writes the
 * frame), so the buttons are mounted into it, as drawn fences are; a drawn fence's code is hidden
 * and gets none.
 */
export function codeBlockTools(root: HTMLElement) {
	const mounted: Record<string, unknown>[] = [];
	const made: HTMLElement[] = [];
	const frames = root.matches('.code-frame')
		? [root]
		: root.querySelectorAll<HTMLElement>('.code-frame');
	for (const frame of frames) {
		if (frame.closest('[data-drawn]')) continue;
		const pre = frame.querySelector<HTMLElement>(':scope > pre');
		if (!pre) continue;
		let row = frame.querySelector<HTMLElement>(':scope > .code-tools');
		if (!row) {
			row = document.createElement('div');
			row.className = 'code-tools';
			frame.append(row);
			made.push(row);
		}
		mounted.push(
			mount(CodeBlockTools, {
				target: row,
				anchor: row.firstChild ?? undefined,
				props: { frame, pre }
			})
		);
	}
	return () => {
		for (const m of mounted) inBackground(unmount(m));
		for (const row of made) row.remove();
	};
}
