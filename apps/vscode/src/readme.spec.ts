// Checks the README's pictures as the Marketplace needs them. `npm run package` keeps relative paths
// (`--no-rewrite-relative-links`), which also turns off vsce's own check of them.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const pictures = [
	...readme.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g),
	...readme.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)
].map((m) => m[1]);

describe('the README', () => {
	it('has pictures to check', () => {
		expect(pictures.length).toBeGreaterThan(0);
	});

	it.each(pictures)('ships %s in media/, as PNG, JPEG or GIF', (src) => {
		expect(src).toMatch(/^media\/[^/]+\.(png|jpe?g|gif)$/i);
		expect(existsSync(new URL(`../${src}`, import.meta.url))).toBe(true);
	});

	it('draws no SVG of its own', () => {
		expect(readme).not.toMatch(/<svg\b/i);
	});
});
