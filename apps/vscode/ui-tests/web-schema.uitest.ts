// Schemas a file names on the web: which load without asking, which ask first, and what the note says while
// one isn't applied. Every site is a server on this machine: localhost as itself, the others through
// ARBITRARY_UI_WEB_STAND_IN, which a development run sends each request to in place of the site.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import type { FrameLocator, Page } from 'playwright';
import { explorerMenu, preview, session } from './harness.ts';
import { screenshotDir } from '../../../scripts/lib/screenshot-dir.ts';

const shots = screenshotDir('vscode-web-schema');
mkdirSync(shots, { recursive: true });

/** Holds what each site answers, by host and path: a schema, a redirect's address, or none for a 404. */
const site: Record<string, object | string> = {
	'schemas.example.com/orders.json': {
		properties: { total: { $ref: 'defs.json#/amount' } }
	},
	'schemas.example.com/defs.json': { amount: { maximum: 100 } },
	'moved.example.com/s.json': 'https://other.example.org/s.json'
};
const LOCAL = { properties: { total: { type: 'number' } } };
const asked: { address: string; agent: string }[] = [];
const server = createServer((req, res) => {
	const url = req.url!;
	const standIn = url.startsWith('/web/');
	const address = standIn ? url.slice('/web/'.length) : `localhost${url}`;
	asked.push({ address, agent: req.headers['user-agent'] ?? '' });
	const answer = standIn ? site[address] : LOCAL;
	if (typeof answer === 'string')
		res.writeHead(302, { location: answer }).end();
	else if (answer) res.end(JSON.stringify(answer));
	else res.writeHead(404).end();
});
await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
const { port } = server.address() as AddressInfo;
const local = `http://localhost:${port}`;
const env = { ARBITRARY_UI_WEB_STAND_IN: `http://127.0.0.1:${port}/web/` };
after(() => server.close());

const naming = (schema: string, total: unknown = 500) =>
	JSON.stringify({ $schema: schema, total }, null, 2);

const open = async (page: Page, name: string) => {
	await explorerMenu(page, name, 'Open Arbitrary UI to the Side');
	return preview(page);
};
const note = (view: FrameLocator) => view.locator('.au-schema-left');
const noteSays = (view: FrameLocator, text: string) =>
	note(view).filter({ hasText: text }).waitFor({ timeout: 20_000 });
const flagged = (view: FrameLocator) =>
	view.locator('.au-invalid').first().waitFor({ timeout: 20_000 });
/** Lists what the extension itself asked of `host`: VS Code's JSON support names VS Code as its browser. */
const askedOf = (host: string) =>
	asked
		.filter((a) => a.address.startsWith(host) && !/Code/.test(a.agent))
		.map((a) => a.address);
const shot = async (page: Page, name: string) => {
	// The harness's bar over the window is no part of the picture.
	await page.evaluate(() => document.getElementById('ui-test-step')?.remove());
	await page.screenshot({ path: join(shots, `${name}.png`) });
};

describe('a schema on the web', () => {
	const vs = session('web-schema', {
		env,
		files: {
			'local.json': naming(`${local}/orders.json`, 'text'),
			'ask.json': naming('https://schemas.example.com/orders.json'),
			'again.json': naming('https://schemas.example.com/orders.json'),
			'moved.json': naming('https://moved.example.com/s.json'),
			'gone.json': naming('https://schemas.example.com/gone.json'),
			'refused.json': naming('https://192.168.0.1/s.json'),
			'beside.json': naming('https://ask.example.net/s.json'),
			'beside.schema.json': '{ "properties": { "total": { "maximum": 5 } } }',
			'off.json': naming('https://schemas.example.com/orders.json')
		}
	});

	test('loads without asking where VS Code does itself', () =>
		vs.run('web-schema-trusted', async ({ page, step }) => {
			await step('open the preview of local.json: its schema is on localhost');
			const view = await open(page, 'local.json');
			await flagged(view);
			assert.equal(await note(view).count(), 0);
			assert.equal(askedOf('localhost').length, 1);
		}));

	test('asks before any other site, on Load schema alone, and keeps “Always”', () =>
		vs.run('web-schema-ask', async ({ page, step, userDataDir }) => {
			await step('open ask.json: nothing is asked of its schema’s site');
			const view = await open(page, 'ask.json');
			await noteSays(view, 'Not checked: the schema is at');
			await page.waitForTimeout(1000);
			assert.deepEqual(askedOf('schemas.example.com'), []);
			assert.equal(await page.locator('.monaco-dialog-box').count(), 0);
			await shot(page, '1-ask');

			await step('Load schema: VS Code asks, with the whole address');
			const load = view.getByRole('button', { name: 'Load schema' });
			await load.click();
			const dialog = page.locator('.monaco-dialog-box');
			await dialog
				.filter({ hasText: 'https://schemas.example.com/orders.json' })
				.waitFor();
			await shot(page, '2-question');
			await dialog.getByRole('button', { name: 'Cancel' }).click();
			assert.deepEqual(askedOf('schemas.example.com'), []);

			await step('Always from its site: 500 is over the maximum');
			await load.click();
			await dialog
				.getByRole('button', { name: 'Always from schemas.example.com' })
				.click();
			await flagged(view);
			assert.equal(await note(view).count(), 0);
			assert.deepEqual(askedOf('schemas.example.com'), [
				'schemas.example.com/orders.json',
				'schemas.example.com/defs.json'
			]);
			await shot(page, '3-loaded');
			const settings = readFileSync(
				join(userDataDir, 'User', 'settings.json'),
				'utf8'
			);
			assert.match(settings, /webMediaSites":\s*\[\s*"schemas\.example\.com"/);
			assert.doesNotMatch(settings, /schemaDownload/);

			await step('again.json names the same: flagged, nothing asked');
			await flagged(await open(page, 'again.json'));
			assert.equal(askedOf('schemas.example.com').length, 2);
		}));

	test('says why one doesn’t load, and stops at a redirect to a site not allowed', () =>
		vs.run('web-schema-fails', async ({ page, step }) => {
			await step('gone.json: its site is allowed now, but answers 404');
			await noteSays(
				await open(page, 'gone.json'),
				'schemas.example.com answered with the error 404.'
			);
			await shot(page, '4-failed');

			await step('moved.json: allowed once, it moved to a site that isn’t');
			const view = await open(page, 'moved.json');
			await view.getByRole('button', { name: 'Load schema' }).click();
			await page
				.locator('.monaco-dialog-box')
				.getByRole('button', { name: 'Load this one' })
				.click();
			await noteSays(view, 'It moved to other.example.org.');
			assert.deepEqual(askedOf('other.example.org'), []);
			await shot(page, '5-moved');

			await step('refused.json: a private address offers no button');
			const refused = await open(page, 'refused.json');
			await noteSays(refused, 'only from public https addresses');
			assert.equal(await note(refused).getByRole('button').count(), 0);
			await shot(page, '6-refused');

			await step('beside.json: the schema beside it applies meanwhile');
			const beside = await open(page, 'beside.json');
			await noteSays(beside, 'Checked against beside.schema.json');
			await flagged(beside);
			await shot(page, '7-beside');
		}));

	test('loads nothing with VS Code’s downloads off', () =>
		vs.run('web-schema-off', async ({ page, step, userDataDir }) => {
			await step('turn off json.schemaDownload.enable');
			const file = join(userDataDir, 'User', 'settings.json');
			const settings = JSON.parse(readFileSync(file, 'utf8')) as object;
			writeFileSync(
				file,
				JSON.stringify({ ...settings, 'json.schemaDownload.enable': false })
			);
			await page.waitForTimeout(1000);
			const before = asked.length;
			const view = await open(page, 'off.json');
			await noteSays(view, 'json.schemaDownload.enable');
			assert.equal(await note(view).getByRole('button').count(), 0);
			assert.equal(await view.locator('.au-invalid').count(), 0);
			assert.equal(asked.length, before);
			await shot(page, '8-off');
		}));
});

describe('a schema on the web, in a workspace not trusted', () => {
	const vs = session('web-schema-untrusted', {
		env,
		untrusted: true,
		files: { 'local.json': naming(`${local}/untrusted.json`, 'text') }
	});

	test('isn’t loaded, and the note says why', () =>
		vs.run('web-schema-untrusted', async ({ page, step }) => {
			await step('open the preview of local.json');
			const view = await open(page, 'local.json');
			await noteSays(view, 'until you trust this workspace');
			assert.deepEqual(askedOf('localhost/untrusted.json'), []);
			await shot(page, '9-untrusted');
		}));
});
