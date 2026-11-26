import { vi } from 'vitest';
import type { Copied } from './clipboard';

/**
 * Records what copies put on the clipboard, whichever way they write it: the copy command and Ctrl+C
 * (a copy event, read as it passes), or the clipboard API (stubbed, so nothing reaches the real one).
 * `restore` ends it.
 */
export function watchCopies() {
	const copies: Copied[] = [];
	const onCopy = (e: ClipboardEvent) => {
		const html = e.clipboardData?.getData('text/html');
		copies.push({
			text: e.clipboardData?.getData('text/plain') ?? '',
			...(html && { html })
		});
	};
	addEventListener('copy', onCopy);
	const writeText = vi
		.spyOn(navigator.clipboard, 'writeText')
		.mockImplementation(async (text) => {
			copies.push({ text });
		});
	const write = vi
		.spyOn(navigator.clipboard, 'write')
		.mockImplementation(async (items) => {
			const [item] = items;
			const read = async (type: string) =>
				item.types.includes(type)
					? await (await item.getType(type)).text()
					: undefined;
			const html = await read('text/html');
			copies.push({
				text: (await read('text/plain')) ?? '',
				...(html && { html })
			});
		});
	return {
		copies,
		/** Gives the text of the latest copy. */
		lastText: () => copies.at(-1)?.text,
		restore() {
			removeEventListener('copy', onCopy);
			writeText.mockRestore();
			write.mockRestore();
		}
	};
}
