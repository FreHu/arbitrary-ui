/**
 * Publishes the browser extension's zip to the Chrome Web Store, through its API (v2): uploads the
 * zip as the item's new package, waits until the store has checked it, then submits it for review.
 * The release workflow runs it; see "The stores" in docs/development.md.
 *
 *   node scripts/publish-chrome.ts release/arbitrary-ui-chrome-0.2.0.zip
 *
 * Signs in without a stored key: the job's GitHub OIDC token is traded at Google's Security Token
 * Service for one of the Workload Identity pool's, which then asks for the service account's own
 * access token. Only a job the pool's provider accepts (this repository, the `release` environment)
 * gets one. Reads from the environment:
 *
 * - CHROME_PUBLISHER_ID, CHROME_ITEM_ID: the Developer Dashboard's publisher and item.
 * - CHROME_SERVICE_ACCOUNT: the service account's email, added to the publisher in the Dashboard.
 * - CHROME_WORKLOAD_PROVIDER: the provider's resource name,
 *   `projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>`.
 * - ACTIONS_ID_TOKEN_REQUEST_URL and _TOKEN, which GitHub sets for a job with `id-token: write`.
 *
 * A version the store already has, published or in review, is skipped, so a re-run of a tag passes.
 * While an earlier version is in review the store takes no other: it warns, saying how to submit this
 * one later, and passes. Anything else that goes wrong fails.
 * The item must exist: the first version, with its listing and privacy answers, is uploaded by hand.
 */
import { appendFileSync, readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { waitsForReview } from './lib/chrome-store.ts';

const STORE = 'https://chromewebstore.googleapis.com';
const SCOPE = 'https://www.googleapis.com/auth/chromewebstore';

/** Gives an environment variable's value, or exits naming the one missing. */
function env(name: string): string {
	const value = process.env[name];
	if (!value) {
		console.error(`${name} is not set.`);
		process.exit(1);
	}
	return value;
}

/** Holds a service's refusal: `answer` is its body as sent. */
class RefusedError extends Error {
	readonly answer: string;
	constructor(message: string, answer: string) {
		super(`${message} ${answer}`);
		this.answer = answer;
	}
}

/** Sends a request and returns its JSON body, or throws with the service's own answer. */
async function call<T>(url: string, init: RequestInit = {}): Promise<T> {
	const res = await fetch(url, init);
	const text = await res.text();
	if (!res.ok)
		throw new RefusedError(
			`${init.method ?? 'GET'} ${url}: ${res.status}`,
			text
		);
	return (text ? JSON.parse(text) : {}) as T;
}

/** Trades the job's GitHub OIDC token for the service account's access token to the store. */
async function accessToken(): Promise<string> {
	const provider = env('CHROME_WORKLOAD_PROVIDER');
	const audience = `//iam.googleapis.com/${provider}`;
	const github = await call<{ value: string }>(
		`${env('ACTIONS_ID_TOKEN_REQUEST_URL')}&audience=${encodeURIComponent(audience)}`,
		{
			headers: {
				Authorization: `Bearer ${env('ACTIONS_ID_TOKEN_REQUEST_TOKEN')}`
			}
		}
	);
	const federated = await call<{ access_token: string }>(
		'https://sts.googleapis.com/v1/token',
		{
			method: 'POST',
			headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
			body: new URLSearchParams({
				grant_type: 'urn:ietf:params:oauth:grant-type:token-exchange',
				audience,
				scope: 'https://www.googleapis.com/auth/cloud-platform',
				requested_token_type: 'urn:ietf:params:oauth:token-type:access_token',
				subject_token_type: 'urn:ietf:params:oauth:token-type:jwt',
				subject_token: github.value
			})
		}
	);
	const account = env('CHROME_SERVICE_ACCOUNT');
	const own = await call<{ accessToken: string }>(
		`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${account}:generateAccessToken`,
		{
			method: 'POST',
			headers: {
				Authorization: `Bearer ${federated.access_token}`,
				'Content-Type': 'application/json'
			},
			body: JSON.stringify({ scope: [SCOPE] })
		}
	);
	return own.accessToken;
}

type UploadState = 'SUCCEEDED' | 'IN_PROGRESS' | 'FAILED' | 'NOT_FOUND';

interface Revision {
	state?: string;
	distributionChannels?: { crxVersion?: string }[];
}

interface Status {
	publishedItemRevisionStatus?: Revision;
	submittedItemRevisionStatus?: Revision;
	lastAsyncUploadState?: UploadState;
}

/** Tells whether a revision carries `version`. */
const carries = (revision: Revision | undefined, version: string) =>
	revision?.distributionChannels?.some((c) => c.crxVersion === version)
	?? false;

const [zip] = process.argv.slice(2);
if (!zip) {
	console.error('Usage: node scripts/publish-chrome.ts <zip>');
	process.exit(1);
}
const version = /-(\d+\.\d+\.\d+)\.zip$/.exec(zip)?.[1];
if (!version) {
	console.error(`${zip}: no version in its name`);
	process.exit(1);
}

const item = `publishers/${env('CHROME_PUBLISHER_ID')}/items/${env('CHROME_ITEM_ID')}`;
const auth = { Authorization: `Bearer ${await accessToken()}` };
const status = () =>
	call<Status>(`${STORE}/v2/${item}:fetchStatus`, { headers: auth });

const before = await status();
if (
	carries(before.publishedItemRevisionStatus, version)
	|| carries(before.submittedItemRevisionStatus, version)
) {
	console.log(`The Chrome Web Store already has ${version}.`);
	process.exit(0);
}

/** Ends the run as passed where the store refused because an earlier version is in review; throws on anything else. */
function endIfInReview(e: unknown): never {
	if (!(e instanceof RefusedError) || !waitsForReview(e.answer)) throw e;
	const text = `${version} was not submitted: an earlier version is still in review. Once that review ends, run this job again.`;
	// GitHub shows it on the run's page.
	console.log(`::warning title=Chrome Web Store::${text}`);
	const summary = process.env.GITHUB_STEP_SUMMARY;
	if (summary) appendFileSync(summary, `${text}\n`);
	process.exit(0);
}

const upload = await call<{ uploadState?: UploadState }>(
	`${STORE}/upload/v2/${item}:upload`,
	{ method: 'POST', headers: auth, body: readFileSync(zip) }
).catch(endIfInReview);
let state = upload.uploadState;
for (let i = 0; state === 'IN_PROGRESS' && i < 60; i++) {
	await sleep(5000);
	state = (await status()).lastAsyncUploadState;
}
if (state !== 'SUCCEEDED')
	throw new Error(`Uploading ${zip} ended as ${state ?? 'no state'}.`);
console.log(`Uploaded ${zip}.`);

const published = await call<{ state?: string }>(
	`${STORE}/v2/${item}:publish`,
	{
		method: 'POST',
		headers: { ...auth, 'Content-Type': 'application/json' },
		body: '{}'
	}
).catch(endIfInReview);
console.log(
	`Submitted ${version} for review (${published.state ?? 'no state given'}). The store publishes it once the review passes.`
);
