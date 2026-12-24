import {
	allowsSite,
	domainEntries,
	EVERY_SITE,
	readSite,
	siteChoices
} from '@arbitrary-ui/core/infer/web-sites';
import { getDomain } from 'tldts';
import * as vscode from 'vscode';

/**
 * Lists the sites media load from in the preview without asking: the user's `webMediaSites`, and
 * every site (`*`) when `loadWebMedia` is on. Both are read from the user's settings only (their
 * scope is `application`), so a workspace can't widen them.
 */
export function webMediaSites(): string[] {
	const sites = keptSites();
	const every = vscode.workspace
		.getConfiguration('arbitraryUi')
		.get<boolean>('loadWebMedia', false);
	return every ? [EVERY_SITE, ...sites] : sites;
}

/**
 * Lists the entries in the user's `webMediaSites` that are sites: a typo there allows nothing. Media and
 * schemas load from them; `loadWebMedia` is about media alone.
 */
export const keptSites = () =>
	vscode.workspace
		.getConfiguration('arbitraryUi')
		.get<unknown[]>('webMediaSites', [])
		.filter((e): e is string => typeof e === 'string' && !!readSite(e));

/**
 * Asks, in a VS Code dialog, whether media at `url` may load: this one, or from now on its site or
 * its domain, which goes into the user's `webMediaSites`. Never every site: that is the setting's.
 * With `onPage`, the reader asked about the site's images waiting on the page, that many: "once"
 * shows them on that page. Resolves true to load.
 */
export function askWebMedia(url: string, onPage?: number): Promise<boolean> {
	if (allowsSite(webMediaSites(), url)) return Promise.resolve(true);
	const several = !!onPage && onPage > 1;
	let once = vscode.l10n.t('Load this one');
	if (several) once = vscode.l10n.t('Show them on this page');
	else if (onPage !== undefined) once = vscode.l10n.t('Show it on this page');
	return askSite(url, once, (site) =>
		several
			? vscode.l10n.t(
					"They're on {site}, not in your file. Loading them tells that site your IP address and that you opened the file.",
					{ site }
				)
			: vscode.l10n.t(
					"It's on {site}, not in your file. Loading it tells that site your IP address and that you opened the file.",
					{ site }
				)
	);
}

/** Asks the same about the JSON Schema at `url`: its whole address shows, as one can hold more than a place. */
export const askWebSchema = (url: string): Promise<boolean> =>
	askSite(url, vscode.l10n.t('Load this one'), (site) =>
		vscode.l10n.t(
			"The file's schema is at {url}. Loading it tells {site} your IP address and that you opened a file that uses it.",
			{ url, site }
		)
	);

/**
 * Asks whether what is at `url` may load: `once` words the answer for now, and `detail` what loading it from
 * a site tells. "Always" goes into the user's `webMediaSites`, one list for media and schemas.
 */
async function askSite(
	url: string,
	once: string,
	detail: (site: string) => string
): Promise<boolean> {
	const choices = siteChoices(url, (host) =>
		getDomain(host, { allowPrivateDomains: true })
	);
	if (!choices) return false;
	const site = vscode.l10n.t('Always from {site}', { site: choices.site });
	const domain =
		choices.domain
		&& vscode.l10n.t('Always from {domain} and its subdomains', {
			domain: choices.domain
		});
	const picked = await vscode.window.showWarningMessage(
		vscode.l10n.t('Load from {site}?', { site: choices.site }),
		{
			modal: true,
			detail: `${detail(choices.site)}\n\n${vscode.l10n.t('“Always” holds for images, sounds, videos and JSON Schemas.')}`
		},
		...[once, site, domain].filter((b): b is string => !!b)
	);
	if (!picked) return false;
	if (picked === site) await allowSites([choices.site]);
	else if (picked === domain && choices.domain)
		await allowSites(domainEntries(choices.domain));
	return true;
}

/** Adds entries to the user's `webMediaSites`, each once. */
async function allowSites(entries: string[]) {
	const sites = keptSites();
	await vscode.workspace
		.getConfiguration('arbitraryUi')
		.update(
			'webMediaSites',
			[...sites, ...entries.filter((e) => !sites.includes(e))],
			vscode.ConfigurationTarget.Global
		);
}
