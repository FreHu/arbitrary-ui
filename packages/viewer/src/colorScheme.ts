/**
 * Sets the page's colour scheme (`data-theme`, which the renderer's dark variant reads): the mode
 * given, else the system's, followed as it changes. Returns what stops following.
 */
export function followColorScheme(mode?: 'light' | 'dark'): () => void {
	const root = document.documentElement;
	if (mode) {
		root.dataset.theme = mode;
		return () => {};
	}
	const dark = matchMedia('(prefers-color-scheme: dark)');
	const apply = () => (root.dataset.theme = dark.matches ? 'dark' : 'light');
	apply();
	dark.addEventListener('change', apply);
	return () => dark.removeEventListener('change', apply);
}
