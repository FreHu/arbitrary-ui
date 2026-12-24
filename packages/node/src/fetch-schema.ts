// Downloads one JSON Schema a file names, within limits, telling its site no more than it must: the address,
// and whatever any request tells (the IP address, the time). Which sites may be asked is the caller's to
// say, for the first address and for every one it redirects to.
import { BlockList, isIPv4 } from 'node:net';

/**
 * Says whether an address may be asked: `trusted` whatever it is (the editor loads schemas from there
 * itself, this machine among them), `allowed` when it is a public one, undefined not at all.
 */
export type Allows = (url: string) => 'trusted' | 'allowed' | undefined;

/** Says why a schema didn't load. */
export type FetchFailure =
	/** Not an address schemas load from (publicAddress). */
	| { reason: 'address' }
	/** It redirects to `to`, on a site that may not be asked. */
	| { reason: 'moved'; to: string }
	| { reason: 'redirects' }
	| { reason: 'status'; status: number }
	| { reason: 'size' }
	| { reason: 'time' }
	| { reason: 'network' }
	/** What came isn't JSON. */
	| { reason: 'json' };

export type Fetched =
	/** Holds the text, and the address it came from in the end. */
	| { text: string; from: string; etag?: string }
	/** The copy with the ETag given is still the current one. */
	| { unchanged: true }
	| { failed: FetchFailure };

export const SCHEMA_MAX_BYTES = 2 * 1024 * 1024;
const TIME_MS = 8000;
const REDIRECTS = 5;

/** Holds the IPv4 ranges that aren't a public site's: this machine, private networks, reserved ones. */
const notPublic = new BlockList();
for (const [net, bits] of [
	['0.0.0.0', 8],
	['10.0.0.0', 8],
	['100.64.0.0', 10],
	['127.0.0.0', 8],
	['169.254.0.0', 16],
	['172.16.0.0', 12],
	['192.0.0.0', 24],
	['192.168.0.0', 16],
	['198.18.0.0', 15],
	['224.0.0.0', 3]
] as const)
	notPublic.addSubnet(net, bits);

/** Tells whether an address holds a user name or password, which no schema is asked for with. */
const holdsLogin = (u: URL) => !!(u.username || u.password);

/**
 * Tells whether a schema may load from `url` once the reader agrees: over HTTPS, from a site with a name or a
 * public IPv4 address. A company's own host name passes, wherever it leads: the reader agrees to its name.
 */
export function publicAddress(url: string): boolean {
	if (!URL.canParse(url)) return false;
	const u = new URL(url);
	if (u.protocol !== 'https:' || holdsLogin(u)) return false;
	const host = u.hostname.replace(/\.$/, '');
	if (host.startsWith('[')) return false;
	if (isIPv4(host)) return !notPublic.check(host);
	return !/(?:^|\.)(?:localhost|local|internal)$/.test(host);
}

/** Says why `url` may not be asked; undefined where it may. */
function refused(url: string, allows: Allows): 'address' | 'site' | undefined {
	if (!URL.canParse(url)) return 'address';
	const u = new URL(url);
	if (!/^https?:$/.test(u.protocol) || holdsLogin(u)) return 'address';
	const verdict = allows(url);
	if (verdict === 'trusted') return undefined;
	if (!publicAddress(url)) return 'address';
	return verdict ? undefined : 'site';
}

/** Reads a body as text up to `max` bytes, whatever length it says it has; undefined past that. */
async function textUpTo(
	response: Response,
	max: number
): Promise<string | undefined> {
	const chunks: Uint8Array[] = [];
	let size = 0;
	const reader = response.body?.getReader();
	for (let r = await reader?.read(); r && !r.done; r = await reader?.read()) {
		size += r.value.length;
		if (size > max) {
			await reader?.cancel();
			return undefined;
		}
		chunks.push(r.value);
	}
	return new TextDecoder().decode(Buffer.concat(chunks));
}

/**
 * Downloads the schema at `url`, asking only addresses `allows` lets it. `etag` names the copy the caller
 * keeps: where that is the current one, nothing is downloaded. Never throws.
 */
export async function fetchSchema(
	url: string,
	allows: Allows,
	{
		etag,
		timeMs = TIME_MS,
		request = fetch
	}: { etag?: string; timeMs?: number; request?: typeof fetch } = {}
): Promise<Fetched> {
	const signal = AbortSignal.timeout(timeMs);
	let at = url;
	try {
		for (let hop = 0; hop <= REDIRECTS; hop++) {
			const why = refused(at, allows);
			if (why === 'site' && hop > 0)
				return { failed: { reason: 'moved', to: at } };
			if (why) return { failed: { reason: 'address' } };
			const response = await request(at, {
				redirect: 'manual',
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
				cache: 'no-store',
				signal,
				headers: {
					accept: 'application/schema+json, application/json',
					...(etag && { 'if-none-match': etag })
				}
			});
			const { status, headers } = response;
			const to = headers.get('location');
			if ([301, 302, 303, 307, 308].includes(status) && to) {
				await response.body?.cancel();
				if (!URL.canParse(to, at)) return { failed: { reason: 'address' } };
				at = new URL(to, at).href;
				continue;
			}
			if (status === 304 && etag) return { unchanged: true };
			if (status !== 200) {
				await response.body?.cancel();
				return { failed: { reason: 'status', status } };
			}
			const text = await textUpTo(response, SCHEMA_MAX_BYTES);
			if (text === undefined) return { failed: { reason: 'size' } };
			try {
				JSON.parse(text);
			} catch {
				return { failed: { reason: 'json' } };
			}
			return { text, from: at, etag: headers.get('etag') ?? undefined };
		}
		return { failed: { reason: 'redirects' } };
	} catch {
		return { failed: { reason: signal.aborted ? 'time' : 'network' } };
	}
}
