// Applies light or dark before first paint so a dark page doesn't flash white. A file, not inline:
// the Content-Security-Policy allows no inline scripts but SvelteKit's own, which it hashes.
try {
	const t = localStorage.getItem('arbitrary-ui:color-scheme');
	const dark =
		t === 'dark'
		|| (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
	document.documentElement.dataset.colorScheme = dark ? 'dark' : 'light';
} catch {
	/* storage unavailable: the light default stands */
}
