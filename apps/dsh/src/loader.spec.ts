import { describe, expect, it } from 'vitest';
import { readWholeText } from './loader';
import type { DshContext, WorkspaceFileBytes, WorkspaceFiles } from './types';

/** A Harness file Remote with complete byte reads, for the text reader's specs. */
function ctxWith(
	readBytes: WorkspaceFiles['readBytes'],
	read?: WorkspaceFiles['read']
): DshContext {
	return {
		remote: {
			workspaceFiles: {
				readBytes,
				...(read && { read })
			}
		}
	} as unknown as DshContext;
}

const bytes = (text: string | Uint8Array, version = 'v1') => {
	const data =
		typeof text === 'string'
			? new TextEncoder().encode(text)
			: new Uint8Array(text);
	return {
		ok: true,
		value: {
			version,
			offset: 0,
			data,
			eof: true
		} satisfies WorkspaceFileBytes
	};
};

const signal = new AbortController().signal;

describe('reading a whole text file', () => {
	it('keeps the exact line ends and takes a byte order mark off the text', async () => {
		const ctx = ctxWith(async () =>
			bytes(
				new Uint8Array([
					0xef,
					0xbb,
					0xbf,
					...new TextEncoder().encode('id,n\r\n1,a\r\n')
				])
			)
		);
		const r = await readWholeText(ctx, 's', 'orders.csv', signal);
		expect(r.text).toBe('id,n\r\n1,a\r\n');
		expect(r.bom).toBe(true);
		expect(r.version).toBe('v1');
	});

	it('does not read a large file in pages, so a 400,000-line file stays whole', async () => {
		const rows = Array.from({ length: 400_000 }, (_, i) => `${i},x${i}`);
		const whole = `id,n\n${rows.join('\n')}\n`;
		let readCalls = 0;
		const paged: WorkspaceFiles['read'] = async (_session, _path, range) => {
			readCalls += 1;
			const offset = range?.offset ?? 1;
			const lines = whole.split('\n');
			const page = lines.slice(offset - 1, offset - 1 + 5000);
			return {
				ok: true,
				value: {
					version: 'v1',
					offset,
					text: page.join('\n'),
					lines: page.length,
					eof: offset + page.length - 1 >= lines.length
				}
			};
		};
		const ctx = ctxWith(async () => bytes(whole), paged);
		const r = await readWholeText(ctx, 's', 'big.csv', signal);
		expect(r.text).toBe(whole);
		expect(readCalls).toBe(0);
	});

	it('refuses text that is not UTF-8 instead of decoding it wrongly', async () => {
		const latin1 = ctxWith(async () =>
			bytes(
				new Uint8Array([...new TextEncoder().encode('id,n\n1,caf'), 0xe9, 0x0a])
			)
		);
		await expect(
			readWholeText(latin1, 's', 'latin1.csv', signal)
		).rejects.toThrow(/not UTF-8 text/);
		const utf16 = ctxWith(async () =>
			bytes(new Uint8Array([0xff, 0xfe, 0x69, 0x00, 0x64, 0x00]))
		);
		await expect(
			readWholeText(utf16, 's', 'utf16.csv', signal)
		).rejects.toThrow(/not UTF-8 text/);
	});

	it('keeps a second byte order mark in the text', async () => {
		const data = new Uint8Array([
			0xef,
			0xbb,
			0xbf,
			0xef,
			0xbb,
			0xbf,
			...new TextEncoder().encode('id,n\n1,a\n')
		]);
		const r = await readWholeText(
			ctxWith(async () => bytes(data)),
			's',
			'double.csv',
			signal
		);
		expect(r.bom).toBe(true);
		expect(r.text).toBe('\ufeffid,n\n1,a\n');
	});

	it('refuses a file over the Host limit with a message, never cut', async () => {
		const ctx = ctxWith(async () => ({
			ok: false,
			error: {
				code: 'workspace-file/too-large',
				message: '"big.json" exceeds the 33554432 byte full-file cap'
			}
		}));
		await expect(readWholeText(ctx, 's', 'big.json', signal)).rejects.toThrow(
			/too large.*32 MiB/i
		);
	});
});
