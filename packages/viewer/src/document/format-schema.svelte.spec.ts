// A schema that comes with the text's format (Parsed.schema) is a schema like the reader's own. A token's is
// the example.
import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { render } from 'vitest-browser-svelte';
import { madeUpToken } from '@arbitrary-ui/core/infer/token-testing';
import { schemaOptionsOf } from '@arbitrary-ui/core/infer/schema/schema';
import '../render/layout.css';
import { text, tooltipOf } from '../render/table-testing';
import type { ViewerDoc } from '../types';
import Viewer from '../Viewer.svelte';
import { viewerDoc } from './doc-testing';

const show = (claims: unknown, more: Partial<ViewerDoc> = {}) =>
	render(Viewer, { doc: viewerDoc(madeUpToken(claims), more) });

beforeEach(() => page.viewport(1000, 800));

describe('a schema that comes with the format', () => {
	it('names the fields and explains them on hover', async () => {
		await show({ exp: 1_700_003_600, tenant_id: 'a' });
		await expect.poll(text).toContain('Expiration Time Nov 14, 2023');
		expect(text()).toContain('Tenant ID');
		expect(tooltipOf('Expiration Time')).toContain('must be rejected');
	});

	it('leaves the names as written to a reader who asks for them', async () => {
		await show(
			{ exp: 1_700_003_600 },
			{ format: { locale: 'en-US', timeZone: 'UTC', keys: 'names' } }
		);
		await expect.poll(text).toContain('exp Nov 14, 2023');
		expect(text()).toContain('kid made-up-key');
		expect(text()).not.toContain('Expiration Time');
	});

	it('has values that break it flagged', async () => {
		await show({ aud: 5, iss: 'https://login.example.com' });
		await expect
			.poll(() =>
				[...document.querySelectorAll('.au-invalid')].map((e) =>
					e.textContent.trim()
				)
			)
			.toEqual(['5']);
	});

	it('lies under the reader’s options', async () => {
		await show(
			{ exp: 1_700_003_600 },
			{ auiOptions: { '$.payload.exp': { label: 'Ends' } } }
		);
		await expect.poll(text).toContain('Ends Nov 14, 2023');
	});

	it('gives way to the reader’s schema', async () => {
		const schema = JSON.stringify({
			properties: { payload: { properties: { sub: { title: 'Person' } } } }
		});
		await show(
			{ sub: 'ann', exp: 1_700_003_600 },
			{ schema, schemaOptions: schemaOptionsOf(schema) }
		);
		await expect.poll(text).toContain('Person ann');
		expect(text()).not.toContain('Expiration Time');
	});
});
