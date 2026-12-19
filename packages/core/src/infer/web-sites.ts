/**
 * The sites media may load from without asking, written as a page's Content Security Policy writes a
 * source: `example.com`, `*.example.com` (its subdomains, not itself), `https://cdn.example.com/img/`
 * (that path and below), `example.com:8443`, `*` for every site. Written the same way, the list can
 * also go into a page's policy, where the browser keeps to it.
 */
export type WebSites = readonly string[];

/** Stands for every site. */
export const EVERY_SITE = '*';

interface Site {
	scheme?: 'http' | 'https';
	host: string;
	/** Matches the subdomains of `host`, not `host` itself (`*.example.com`). */
	subdomains: boolean;
	/** A port, `*` for any; unset, the scheme's own. */
	port?: string;
	/** A path: ending in `/`, it and below; else that one file. */
	path?: string;
}

const SITE =
	/^(?:(https?):\/\/)?(\*\.)?([^\s/:*?#@[\]]+)(?::(\d{1,5}|\*))?(\/[^\s?#]*)?$/i;

/** Reads one entry of the list; undefined when it is none (a typo, a user name, a bare `*.`). */
export function readSite(entry: string): Site | typeof EVERY_SITE | undefined {
	const s = entry.trim();
	if (s === EVERY_SITE) return EVERY_SITE;
	const m = SITE.exec(s);
	if (!m) return undefined;
	const [, scheme, star, name, port, path] = m;
	const host = hostName(name);
	if (!host) return undefined;
	return {
		scheme: scheme?.toLowerCase() as Site['scheme'],
		host,
		subdomains: !!star,
		port,
		path
	};
}

/** Gives a host name as a URL holds it: lowercase, an international name in its `xn--` spelling. */
function hostName(name: string): string | undefined {
	try {
		const host = new URL(`https://${name}`).hostname;
		return host.split('.').every(Boolean) ? host : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Tells whether media at `url` may load without asking. Only http and https addresses load. One with a
 * user name before `@` (`https://bank.example.com@evil.example/`) loads only when every site may: it
 * reads as a site it isn't.
 */
export function allowsSite(sites: WebSites, url: string): boolean {
	if (sites.length === 0) return false;
	let u: URL;
	try {
		u = new URL(url);
	} catch {
		return false;
	}
	if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
	if (sites.includes(EVERY_SITE)) return true;
	if (u.username || u.password) return false;
	return sites.some((entry) => {
		const site = readSite(entry);
		return site !== undefined && site !== EVERY_SITE && matches(site, u);
	});
}

function matches(site: Site, u: URL): boolean {
	if (site.scheme && `${site.scheme}:` !== u.protocol) return false;
	const host = u.hostname;
	if (site.subdomains ? !host.endsWith(`.${site.host}`) : host !== site.host)
		return false;
	if (site.port !== '*' && (site.port ?? '') !== u.port) return false;
	if (!site.path) return true;
	return site.path.endsWith('/')
		? u.pathname.startsWith(site.path)
		: u.pathname === site.path;
}

/**
 * Reads the list as a host keeps it: a JSON list of entries. `on`, kept before there was a list, is
 * every site; anything else none.
 */
export function readWebSites(kept: string | null | undefined): string[] {
	if (kept === 'on') return [EVERY_SITE];
	try {
		const list: unknown = JSON.parse(kept ?? '');
		return Array.isArray(list)
			? list.filter((e): e is string => typeof e === 'string' && !!readSite(e))
			: [];
	} catch {
		return [];
	}
}

/** Tells whether the list lets every site load. */
export const allowsEverySite = (sites: WebSites) => sites.includes(EVERY_SITE);

/** What the question offers to keep for `url`: its site, and its domain with the subdomains. */
export interface SiteChoices {
	/** The site as the list writes it (`cdn.example.com`, `cdn.example.com:8443`). */
	site: string;
	/** The domain (`example.com`), when it isn't the site itself; the entries are it and its subdomains. */
	domain?: string;
}

/**
 * Gives the choices the question offers for `url`, or undefined for an address the list can't name.
 * `domainOf` finds the domain one registers (`bbc.co.uk` for `www.bbc.co.uk`, `alice.github.io` for
 * `x.alice.github.io`); it needs the Public Suffix List, which the caller loads.
 */
export function siteChoices(
	url: string,
	domainOf: (host: string) => string | null | undefined
): SiteChoices | undefined {
	let u: URL;
	try {
		u = new URL(url);
	} catch {
		return undefined;
	}
	if (u.protocol !== 'http:' && u.protocol !== 'https:') return undefined;
	if (u.username || u.password) return undefined;
	const site = u.port ? `${u.hostname}:${u.port}` : u.hostname;
	const domain = u.port ? undefined : domainOf(u.hostname);
	return domain && domain !== u.hostname ? { site, domain } : { site };
}

/** Gives the entries that let a domain and its subdomains load. */
export const domainEntries = (domain: string) => [domain, `*.${domain}`];
