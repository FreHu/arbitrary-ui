/**
 * Hands each web or mail link clicked on the page to `open`, for a host whose frame may not go there
 * itself. The click is found through shadow roots (composedPath), where the viewer may draw.
 */
export function opensWebLinks(open: (url: string) => void) {
	const onclick = (e: MouseEvent) => {
		if (e.defaultPrevented || e.button !== 0) return;
		const link = e
			.composedPath()
			.find((t): t is HTMLAnchorElement => t instanceof HTMLAnchorElement);
		// As written: a path to a file beside reads as an address of the frame's own once resolved.
		const written = link?.getAttribute('href')?.trim() ?? '';
		if (!link || !/^(https?:|mailto:|\/\/)/i.test(written)) return;
		e.preventDefault();
		// Resolved, `//host` would take the frame's own scheme.
		open(written.startsWith('//') ? `https:${written}` : link.href);
	};
	addEventListener('click', onclick, true);
	return () => removeEventListener('click', onclick, true);
}
