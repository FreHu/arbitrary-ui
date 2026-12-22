import { build, type Plugin } from 'vite';
import { describe, expect, it } from 'vitest';
import { leftOut } from '../left-out';

/** Holds a page that loads `heavy.js` on a click, which loads `only-heavy.js`. */
const FILES: Record<string, string> = {
	'/src/main.js': `onclick = () => import('/src/heavy.js'); console.log('page');`,
	'/src/heavy.js': `import '/src/only-heavy.js'; console.log('heavy');`,
	'/src/only-heavy.js': `console.log('brought in');`
};
const files: Plugin = {
	name: 'files',
	resolveId: (id) => (id in FILES ? id : undefined),
	load: (id) => FILES[id]
};

/** Builds the page into one script without the module `file` matches. */
async function built(file: RegExp) {
	const out = await build({
		configFile: false,
		logLevel: 'silent',
		plugins: [leftOut([{ file, why: 'a test' }]), files],
		build: {
			write: false,
			rollupOptions: { input: '/src/main.js', output: { format: 'iife' } }
		}
	});
	const { output } = out as { output: { code: string }[] };
	return output[0].code;
}

describe('leftOut', () => {
	it('leaves out a module and what only it brings in, and says so where one is reached', async () => {
		const code = await built(/\/heavy\.js$/);
		expect(code).toContain('page');
		expect(code).toContain('heavy.js is left out of this build');
		expect(code).not.toContain('brought in');
	});

	it('fails the build when nothing imports an entry any more', async () => {
		await expect(built(/\/moved\.js$/)).rejects.toThrow(
			/Nothing imports what this build leaves out: .*moved/
		);
	});
});
