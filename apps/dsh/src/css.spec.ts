import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./dsh.css', import.meta.url), 'utf8');

describe('the plugin stylesheet', () => {
	it('contains a data file’s CSS to the shadow host', () => {
		const host = /:host\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
		expect(host).toContain('contain: layout paint');
	});
});
