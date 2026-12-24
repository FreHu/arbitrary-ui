// Tells whether VS Code itself would download a schema from an address without asking: the setting
// json.schemaDownload.trustedDomains, read by the rules of VS Code's own JSON support
// (extensions/json-language-features/client/src/utils/urlMatch.ts). The setting is only read here.

/** Matches this machine, which VS Code always loads schemas from. */
const THIS_MACHINE = /^(?:(?:.+\.)?localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

/**
 * Tells whether `trusted`, the setting's value, lets the schema at `address` load: the first entry that
 * matches it decides, and `false` there says no. An entry is a site (`https://example.com`), its subdomains
 * too (`https://*.example.com`), a path and what is below it, or `*` for every address.
 */
export function editorTrusts(
	address: string,
	trusted: Readonly<Record<string, unknown>>
): boolean {
	if (!URL.canParse(address)) return false;
	const url = new URL(address);
	if (THIS_MACHINE.test(url.host)) return true;
	for (const [pattern, trusts] of Object.entries(trusted))
		if (pattern === '*' || matches(url, pattern)) return trusts === true;
	return false;
}

function matches(url: URL, pattern: string): boolean {
	// One without a scheme is no address, and matches none.
	if (!/^https?:\/\//i.test(pattern) || !URL.canParse(pattern)) return false;
	const p = new URL(pattern);
	return (
		p.protocol === url.protocol
		&& hostMatches(url.host, p.host)
		&& pathMatches(url.pathname, p.pathname)
	);
}

function hostMatches(host: string, pattern: string): boolean {
	if (host === pattern) return true;
	if (!pattern.startsWith('*.')) return false;
	const domain = pattern.slice(2);
	return host === domain || host.endsWith(`.${domain}`);
}

/** Tells whether a path is the pattern's or below it: `/schemas` and `/schemas/` take `/schemas/a.json`. */
const pathMatches = (path: string, pattern: string) =>
	path === pattern
	|| path.startsWith(pattern.endsWith('/') ? pattern : `${pattern}/`);
