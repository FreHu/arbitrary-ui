import { describe, expect, it } from 'vitest';
import packageText from '../package.json?raw';
import patch from '../cordis.patch.yml?raw';
import locale from '../locale/en.json?raw';
import icon from '../icon.svg?raw';
import detail from '../docs/DETAIL.md?raw';

const manifest = JSON.parse(packageText) as {
	name: string;
	version: string;
	description: string;
	license: string;
	repository?: { url?: string };
	exports?: Record<string, string>;
	files?: string[];
	engines?: { dsh?: string };
	dsh?: {
		manifestVersion?: number;
		bundle?: { patch?: string };
		client?: { platform?: string; inject?: string[] };
	};
};

describe('the DeepSeek Harness package manifest', () => {
	it('names the package and its entry points as the client loader expects', () => {
		expect(manifest.name).toBe('dsh-arbitrary-ui');
		expect(manifest.exports?.['.']).toBe('./build/index.js');
		expect(manifest.exports?.['./client']).toBe('./build/client.js');
		expect(manifest.exports?.['./locale/*.json']).toBe('./locale/*.json');
		expect(manifest.exports?.['./icon']).toBe('./icon.svg');
	});

	it('declares the bundle patch whose row names this package', () => {
		expect(manifest.dsh?.manifestVersion).toBe(1);
		expect(manifest.dsh?.bundle?.patch).toBe('./cordis.patch.yml');
		expect(manifest.dsh?.client?.platform).toBe('web');
		expect(manifest.dsh?.client?.inject).toContain(
			'@deepseek-ai/dsh-client-ui-sidebar-documentpreview'
		);
		expect(manifest.dsh?.client?.inject).toContain(
			'@deepseek-ai/dsh-client-connection'
		);
		expect(patch).toContain(`name: ${manifest.name}`);
	});

	it('takes the DSH release range it was tested on', () => {
		expect(manifest.engines?.dsh).toBe('^0.3.0-rc.4');
	});

	it('ships every file its exports and display metadata name', () => {
		expect(manifest.files).toContain('cordis.patch.yml');
		expect(manifest.files).toContain('locale/*.json');
		expect(manifest.files).toContain('docs');
		expect(manifest.files).toContain('icon.svg');
		expect(manifest.files).toContain('README.md');
		expect(manifest.files).toContain('build/index.js');
		expect(manifest.files).toContain('build/client.js');
		const meta = JSON.parse(locale) as {
			meta?: { title?: string; description?: string; detail?: string };
		};
		expect(meta.meta?.title).toBeTruthy();
		expect(meta.meta?.description).toBeTruthy();
		expect(meta.meta?.detail).toBe('docs/DETAIL.md');
		expect(detail.length).toBeGreaterThan(0);
		expect(icon).toContain('<svg');
	});

	it('names this repository for npm provenance', () => {
		expect(manifest.repository?.url).toBe(
			'git+https://github.com/FreHu/arbitrary-ui.git'
		);
		expect(manifest.license).toBe('SEE LICENSE IN LICENSE.md');
	});
});
