// Every package's specs from one place: `npm test` here, `--project <name>` for one.
// Pure TypeScript specs (`*.spec.ts`) run in node; specs that render (`*.svelte.spec.ts`) in
// headless Chromium. The web app's specs use the Svelte plugins alone, without SvelteKit, which
// wants to be started from the app's own folder.
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { playwright } from '@vitest/browser-playwright';
import Icons from 'unplugin-icons/vite';
import { defineConfig } from 'vitest/config';

const plugins = () => [
	// `import X from '~icons/lucide/<name>'`: one Svelte component per Lucide icon used.
	Icons({ compiler: 'svelte' }),
	tailwindcss(),
	svelte({ compilerOptions: { runes: true } })
];

const node = (name: string, root: string) => ({
	plugins: plugins(),
	root,
	test: {
		name,
		environment: 'node' as const,
		include: ['src/**/*.{test,spec}.{js,ts}'],
		exclude: ['src/**/*.svelte.{test,spec}.{js,ts}']
	}
});

const browser = (name: string, root: string) => ({
	plugins: plugins(),
	root,
	test: {
		name,
		browser: {
			enabled: true,
			provider: playwright(),
			instances: [{ browser: 'chromium' as const, headless: true }]
		},
		include: ['src/**/*.svelte.{test,spec}.{js,ts}']
	}
});

export default defineConfig({
	test: {
		expect: { requireAssertions: true },
		projects: [
			node('core', 'packages/core'),
			browser('core-browser', 'packages/core'),
			node('viewer', 'packages/viewer'),
			browser('viewer-browser', 'packages/viewer'),
			node('music', 'packages/music'),
			browser('music-browser', 'packages/music'),
			node('shipped', 'packages/shipped'),
			node('examples', 'packages/examples'),
			node('web', 'apps/web'),
			node('vscode', 'apps/vscode'),
			browser('vscode-browser', 'apps/vscode'),
			node('chrome', 'apps/chrome'),
			node('cli', 'apps/cli'),
			browser('chrome-browser', 'apps/chrome'),
			browser('web-browser', 'apps/web')
		]
	}
});
