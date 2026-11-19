import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { resolvedCatalog, type Catalog } from '@arbitrary-ui/core/i18n/index';
import enText from '@arbitrary-ui/core/i18n/en.json?raw';
import ValueViewer from '@arbitrary-ui/viewer/ValueViewer.svelte';
import '@arbitrary-ui/viewer/render/layout.css';

// Builds the page as vite.export.config.ts does: the bundled catalogs empty, the page's own language
// carried in the document.
vi.mock('@arbitrary-ui/core/i18n/en.json', () => ({ default: {} }));
vi.mock('@arbitrary-ui/core/i18n/cs.json', () => ({ default: {} }));
vi.mock('@arbitrary-ui/core/i18n/sk.json', () => ({ default: {} }));
vi.mock('@arbitrary-ui/core/i18n/uk.json', () => ({ default: {} }));

describe('an exported page', () => {
	it('shows its UI in the language it carries, without the bundled catalogs', async () => {
		const carried = JSON.parse(enText) as Catalog;
		// The bundled catalogs are empty here, as in the export bundle.
		expect(resolvedCatalog('en')).toEqual({});
		const rows = Array.from({ length: 30 }, (_, i) => ({
			id: i,
			name: `n${i}`
		}));
		await render(ValueViewer, {
			value: rows,
			settings: {
				hints: {},
				format: { locale: 'en' },
				theme: '',
				css: '',
				language: 'en',
				catalogs: { en: carried }
			}
		});
		await expect
			.poll(() => document.querySelector('.au-root')?.textContent)
			.toContain('1–25 of 30');
		expect(document.querySelector('.au-root')!.textContent).not.toMatch(
			/\b[a-z]+\.[a-z][A-Za-z]+\b/
		);
	});

	it('prints the line naming its file and date under the document', async () => {
		const screen = await render(ValueViewer, {
			value: [{ id: 1 }],
			printedName: 'orders.csv',
			settings: {
				hints: {},
				format: { locale: 'en', timeZone: 'UTC' },
				theme: '',
				css: '',
				language: 'en',
				catalogs: { en: JSON.parse(enText) as Catalog }
			}
		});
		const line = screen.getByText(/^orders\.csv · /);
		await expect.element(line).not.toBeInTheDocument();
		dispatchEvent(new Event('beforeprint'));
		try {
			await expect.element(line).toBeInTheDocument();
			const year = String(new Date().getUTCFullYear());
			expect(line.element().textContent).toContain(year);
		} finally {
			dispatchEvent(new Event('afterprint'));
		}
	});
});
