// The strip above the document that says its schema isn't applied.
import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import '../render/layout.css';
import { text } from '../render/table-testing';
import type { ViewerDoc } from '../types';
import Viewer from '../Viewer.svelte';
import { viewerDoc } from './doc-testing';

const WEB = 'https://example.com/orders.json';
const show = (data: object, more: Partial<ViewerDoc> = {}) =>
	render(Viewer, {
		doc: viewerDoc(JSON.stringify(data), { name: 'orders.json', ...more })
	});
const strip = () => document.querySelector('.au-schema-left');

beforeEach(() => page.viewport(1000, 800));

describe('a schema that is not applied', () => {
	it('is said above the document, its address a link', async () => {
		await show({ $schema: WEB, total: 5 }, { schemaFrom: {} });
		await expect.poll(() => strip()?.textContent).toContain('Not checked');
		expect(strip()!.querySelector('a')!.href).toBe(WEB);
	});

	it('is loaded by the host on the button, which goes once it is', async () => {
		const asked: string[] = [];
		const { rerender } = await show(
			{ $schema: WEB, total: 5 },
			{
				schemaFrom: {
					loads: { [WEB]: { why: 'ask' } },
					load: (url) => asked.push(url)
				}
			}
		);
		await page.getByRole('button', { name: 'Load schema' }).click();
		expect(asked).toEqual([WEB]);
		await rerender({
			doc: viewerDoc(JSON.stringify({ $schema: WEB, total: 5 }), {
				name: 'orders.json',
				schema: '{"properties":{"total":{"maximum":1}}}',
				schemaFrom: { path: WEB, loads: {} }
			})
		});
		await expect
			.poll(() => document.querySelector('.au-invalid')?.textContent)
			.toContain('5');
		expect(strip()).toBeNull();
	});

	it('is said of parts of the schema too', async () => {
		await show(
			{ total: 5 },
			{ schema: '{"$ref": "gone.json"}', schemaFrom: {} }
		);
		await expect
			.poll(() => strip()?.textContent)
			.toContain('Partly checked: the schema also uses gone.json');
	});

	it('is not said of a file that names none, or by a host that does not say where it read one', async () => {
		await show({ total: 5 }, { schemaFrom: {} });
		await expect.poll(text).toContain('5');
		expect(strip()).toBeNull();
		await show({ $schema: WEB, total: 7 });
		await expect.poll(text).toContain('7');
		expect(strip()).toBeNull();
	});
});
