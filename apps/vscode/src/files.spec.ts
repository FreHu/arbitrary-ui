import { expect, it, vi } from 'vitest';
import type { Uri } from 'vscode';
import { fileText } from './files';

const files = vi.hoisted(() => new Map<string, Uint8Array>());
vi.mock('vscode', () => ({
	workspace: {
		fs: {
			readFile: (uri: { path: string }) => {
				const bytes = files.get(uri.path);
				return bytes ? Promise.resolve(bytes) : Promise.reject(new Error());
			}
		}
	}
}));

it.each(['utf8', 'utf16le'] as const)(
	'reads a file that starts with a byte-order mark in its encoding: %s',
	async (encoding) => {
		files.set('/a.aui.json', Buffer.from('\uFEFF{ "a": "Částka" }', encoding));
		expect(await fileText({ path: '/a.aui.json' } as Uri)).toBe(
			'{ "a": "Částka" }'
		);
	}
);
