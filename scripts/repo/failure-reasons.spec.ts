// A message that takes `{reason}` closes the sentence with its own period, and a browser's error
// message ends with one too. Every call that fills `reason` passes it through core's `reasonOf`, which
// takes that period off.
import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

const sources = globSync('{packages,apps}/*/src/**/*.{ts,svelte}', {
	cwd: root
})
	.map((f) => f.replaceAll('\\', '/'))
	.filter((f) => !/\.spec\.ts$|\/i18n\/message-args\.ts$/.test(f));

/** Lists the keys of the catalog messages that take a reason. */
const keys = globSync('packages/*/src/i18n/en.json', { cwd: root }).flatMap(
	(file) =>
		Object.entries(JSON.parse(read(file)) as Record<string, string>)
			.filter(([, message]) => message.includes('{reason}'))
			.map(([key]) => key)
);

/** Matches a call of VS Code's own strings that takes a reason, and what fills it. */
const L10N =
	/l10n\.t\(\s*(["'])(?:(?!\1).)*\{reason\}(?:(?!\1).)*\1\s*,\s*\{([^}]*)\}/g;

/** Lists each call that fills a reason: where it is, its message and what fills it. */
const calls = sources.flatMap((file) => {
	const text = read(file);
	const catalog = keys.flatMap((key) =>
		[
			...text.matchAll(
				new RegExp(`'${key.replaceAll('.', '\\.')}',\\s*\\{([^}]*)\\}`, 'g')
			)
		].map((m) => ({ file, key, values: m[1] }))
	);
	const vscode = [...text.matchAll(L10N)].map((m) => ({
		file,
		key: 'l10n',
		values: m[2]
	}));
	return [...catalog, ...vscode];
});

describe('a message that takes a reason', () => {
	it('is found being filled, each one', () => {
		const filled = new Set(calls.map((c) => c.key));
		expect([...keys, 'l10n'].filter((k) => !filled.has(k))).toEqual([]);
	});

	it('gets it from reasonOf', () => {
		expect(
			calls
				.filter((c) => !/\breason: reasonOf\(/.test(c.values))
				.map((c) => `${c.file}: ${c.key}`)
		).toEqual([]);
	});
});
