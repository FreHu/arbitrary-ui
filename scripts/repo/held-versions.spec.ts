import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');
const json = (file: string) =>
	JSON.parse(readFileSync(path.join(root, file), 'utf8')) as Record<
		string,
		unknown
	>;

/**
 * Lists the dependencies held below their latest release, by the package that uses them: the
 * version they stay at, and where it says why and when to lift it (docs/development.md, "Held-back
 * versions"). A sweep that bumps every dependency fails here instead of shipping the slowdown.
 */
const HELD = [
	{
		name: 'micromark',
		in: 'packages/core',
		version: '4.0.2',
		why: 'packages/core/AGENTS.md: 4.0.3 reads block quotes and nested lists in quadratic time'
	}
];

describe.each(HELD)('$name, held at $version', (held) => {
	it('is pinned exactly in its package', () => {
		const pkg = json(`${held.in}/package.json`);
		const deps = pkg.dependencies as Record<string, string>;
		expect(deps[held.name], held.why).toBe(held.version);
	});

	it('is the version the lockfile installs, wherever it does', () => {
		const lock = json('package-lock.json');
		const installed = Object.entries(
			lock.packages as Record<string, { version?: string }>
		)
			.filter(([at]) => at.endsWith(`node_modules/${held.name}`))
			.map(([, p]) => p.version);
		expect(installed.length).toBeGreaterThan(0);
		expect(new Set(installed), held.why).toEqual(new Set([held.version]));
	});

	it('is the version its package resolves', () => {
		// Its own package.json, found as Node looks for the package (its exports don't list the file).
		const from = createRequire(path.join(root, held.in, 'package.json'));
		const dirs = from.resolve.paths(held.name) ?? [];
		const at = dirs
			.map((d) => path.join(d, held.name, 'package.json'))
			.find(existsSync);
		expect(at).toBeDefined();
		const { version } = JSON.parse(readFileSync(at!, 'utf8')) as {
			version: string;
		};
		expect(version, held.why).toBe(held.version);
	});
});
