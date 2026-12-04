// Checks the README's images are files in media/: the VSIX carries them, and the site serves them
// at /vscode/media/ for the Marketplace, which the packaged README links to (scripts/package-vscode.ts).
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const images = [
	...readme.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>]+)/g),
	...readme.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)
].map((m) => m[1]);

describe('the README', () => {
	it('has images to check', () => {
		expect(images.length).toBeGreaterThan(0);
	});

	it.each(images)('ships %s in media/, as PNG, JPEG or GIF', (src) => {
		expect(src).toMatch(/^media\/[^/]+\.(png|jpe?g|gif)$/i);
		expect(existsSync(new URL(`../${src}`, import.meta.url))).toBe(true);
	});

	it('draws no SVG of its own', () => {
		expect(readme).not.toMatch(/<svg\b/i);
	});
});
