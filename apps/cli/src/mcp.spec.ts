import { join } from 'node:path';
import { InMemoryTransport } from '@modelcontextprotocol/server';
import { PAGE_URI, WITH_ANSWER } from '@arbitrary-ui/chat/protocol';
import { expect, it } from 'vitest';
import { TempFolder } from './files-testing';
import { mcpServer } from './mcp';
import { ShownFiles } from './shown-files';

const folder = new TempFolder();

interface Answer {
	id?: number;
	result: {
		tools: { name: string; _meta: { ui: { visibility?: string[] } } }[];
		contents: { text: string }[];
		content: { text: string }[];
		isError?: boolean;
		_meta?: Record<string, unknown>;
	};
}

/** Speaks to the server as a chat app does. */
async function connected(shows = true, env: NodeJS.ProcessEnv = {}) {
	const [app, server] = InMemoryTransport.createLinkedPair();
	const waiting = new Map<number, (a: Answer['result']) => void>();
	app.onmessage = (m) => {
		const { id, result } = m as unknown as Answer;
		if (id !== undefined) waiting.get(id)?.(result);
	};
	await app.start();
	const files = new ShownFiles(join(folder.dir, 'views'));
	await mcpServer('1.2.3', () => '<p>page', files, env).connect(server);
	let next = 1;
	const ask = (method: string, params: object) =>
		new Promise<Answer['result']>((resolve, reject) => {
			const id = next++;
			waiting.set(id, resolve);
			app.send({ jsonrpc: '2.0', id, method, params } as never).catch(reject);
		});
	await ask('initialize', {
		protocolVersion: '2025-06-18',
		capabilities: shows
			? { extensions: { 'io.modelcontextprotocol/ui': {} } }
			: {},
		clientInfo: { name: 'spec', version: '1' }
	});
	await app.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
	return ask;
}

it('offers the agent one tool, and the page the others', async () => {
	const ask = await connected();
	const { tools } = await ask('tools/list', {});
	expect(tools.map((t) => [t.name, t._meta.ui.visibility ?? 'model'])).toEqual([
		['show_file', 'model'],
		['read_shown_file', ['app']],
		['save_shown_file', ['app']]
	]);
	const { contents } = await ask('resources/read', { uri: PAGE_URI });
	expect(contents[0].text).toBe('<p>page');
});

it('tells the agent that a file went to the app, which may not draw it, and not what is in it', async () => {
	const file = folder.write({ 'a.json': '["secret"]' });
	const ask = await connected();
	const shown = await ask('tools/call', {
		name: 'show_file',
		arguments: { path: file }
	});
	expect(shown.content[0].text).toMatch(
		/^a\.json was handed to the chat app to show\..*shows nothing.*\(view /
	);
	expect(shown._meta?.[WITH_ANSWER]).toMatchObject({ name: 'a.json' });
	const view = /view ([\w-]+)/.exec(shown.content[0].text)![1];
	const { contents } = await ask('resources/read', {
		uri: `ui://arbitrary-ui/view/${view}/0/-/-`
	});
	expect(JSON.parse(contents[0].text)).toMatchObject({ name: 'a.json' });
});

it('answers a file that isn’t there as an error', async () => {
	const ask = await connected();
	const shown = await ask('tools/call', {
		name: 'show_file',
		arguments: { path: join(folder.dir, 'no.json') }
	});
	expect(shown.isError).toBe(true);
});

it('sends the agent to a page in the browser where the app shows none', async () => {
	const file = folder.write({ 'a.json': '[1]' });
	const call = { name: 'show_file', arguments: { path: file } };
	const terminal = await (await connected(false))('tools/call', call);
	expect(terminal.content[0].text).toMatch(/export ".*a\.json" --open/);
	// Claude Code says nothing of it in a chat of Orca's, which shows them.
	const orca = await connected(false, { ORCA_CHAT_SCRATCH_DIR: '/x' });
	expect((await orca('tools/call', call)).content[0].text).toMatch(
		/^a\.json was handed to the chat app/
	);
});
