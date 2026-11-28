/**
 * Publishes the browser extension's zip to Microsoft Edge Add-ons, through its REST API (v1.1):
 * uploads the zip as the draft's package, waits until Edge has checked it, then submits the draft
 * for review. The release workflow runs it; see "Releasing" in docs/development.md.
 *
 *   node scripts/publish-edge.ts release/arbitrary-ui-chrome-0.2.0.zip "Release notes for reviewers"
 *
 * Reads EDGE_PRODUCT_ID, EDGE_CLIENT_ID and EDGE_API_KEY from the environment (Partner Center →
 * Microsoft Edge → Publish API). The product must exist already: the first submission, with its
 * listing, is made by hand in Partner Center.
 *
 * Four HTTP calls, so no dependency: the API key goes to Microsoft and nowhere else.
 */
import { readFileSync } from 'node:fs';

const API = 'https://api.addons.microsoftedge.microsoft.com/v1/products';

/** Gives an environment variable's value, or exits naming the one missing. */
function env(name: string): string {
	const value = process.env[name];
	if (!value) {
		console.error(`${name} is not set.`);
		process.exit(1);
	}
	return value;
}

interface Operation {
	status: 'InProgress' | 'Succeeded' | 'Failed';
	message?: string | null;
	errorCode?: string | null;
	errors?: { message?: string }[] | null;
}

/** Sends a request that starts an operation, and returns the operation's ID from `Location`. */
async function start(url: string, init: RequestInit): Promise<string> {
	const res = await fetch(url, init);
	if (res.status !== 202)
		throw new Error(`${init.method} ${url}: ${res.status} ${await res.text()}`);
	const location = res.headers.get('location');
	if (!location) throw new Error(`${init.method} ${url}: no Location header`);
	// The API documents a bare ID; take the last segment in case it ever sends an address.
	return location.split('/').pop()!;
}

/** Asks for an operation's state every few seconds until it is no longer in progress. */
async function settle(url: string, headers: HeadersInit): Promise<Operation> {
	for (let i = 0; i < 60; i++) {
		const res = await fetch(url, { headers });
		if (!res.ok)
			throw new Error(`GET ${url}: ${res.status} ${await res.text()}`);
		const op = (await res.json()) as Operation;
		if (op.status !== 'InProgress') return op;
		await new Promise((r) => setTimeout(r, 5000));
	}
	throw new Error(`${url}: still in progress after five minutes`);
}

/** Throws with Edge's own words when an operation failed. */
function check(what: string, op: Operation) {
	if (op.status === 'Succeeded') return;
	const details = (op.errors ?? []).map((e) => e.message).filter(Boolean);
	throw new Error(
		[
			`${what} failed: ${op.errorCode ?? ''} ${op.message ?? ''}`.trim(),
			...details
		].join('\n')
	);
}

const [zip, notes = ''] = process.argv.slice(2);
if (!zip) {
	console.error('Usage: node scripts/publish-edge.ts <zip> [notes]');
	process.exit(1);
}
const product = `${API}/${env('EDGE_PRODUCT_ID')}`;
const headers = {
	Authorization: `ApiKey ${env('EDGE_API_KEY')}`,
	'X-ClientID': env('EDGE_CLIENT_ID')
};

const upload = await start(`${product}/submissions/draft/package`, {
	method: 'POST',
	headers: { ...headers, 'Content-Type': 'application/zip' },
	body: readFileSync(zip)
});
check(
	'Uploading the package',
	await settle(
		`${product}/submissions/draft/package/operations/${upload}`,
		headers
	)
);
console.log(`Uploaded ${zip}.`);

const submit = await start(`${product}/submissions`, {
	method: 'POST',
	headers: { ...headers, 'Content-Type': 'application/json' },
	body: JSON.stringify({ notes })
});
check(
	'Submitting for review',
	await settle(`${product}/submissions/operations/${submit}`, headers)
);
console.log('Submitted for review. Edge publishes it once the review passes.');
