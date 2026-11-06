import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EACH, resolveHint } from './hints';
import { yamlComments } from './yaml';

describe('yamlComments', () => {
	it('a comment above a key, or after its value, describes that key', () => {
		const hints = yamlComments(`services:
  web:
    image: nginx:1.27 # pinned: 1.28 breaks the proxy headers
    ports:
      # host:container
      - "8080:80"
  # Background jobs
  worker:
    image: app:latest
`);
		expect(hints).toEqual({
			'$.services.web.image': {
				description: 'pinned: 1.28 breaks the proxy headers'
			},
			'$.services.web.ports[0]': { description: 'host:container' },
			'$.services.worker': { description: 'Background jobs' }
		});
		expect(resolveHint(hints, ['services', 'worker'])?.description).toBe(
			'Background jobs'
		);
	});

	it('keeps a comment of several lines, and reaches keys with dots', () => {
		const hints = yamlComments(`metadata:
  labels:
    # Who runs it.
    # Ask them before scaling.
    app.kubernetes.io/name: shop
`);
		expect(
			resolveHint(hints, ['metadata', 'labels', 'app.kubernetes.io/name'])
		).toEqual({ description: 'Who runs it.\nAsk them before scaling.' });
	});

	it('reads the UI catalog’s comments: a section’s, and a message’s', () => {
		const hints = yamlComments(
			readFileSync(join(import.meta.dirname, '../i18n/en.yaml'), 'utf8')
		);
		expect(resolveHint(hints, ['app'])?.description).toMatch(/^Main page/);
		// The file's header, a blank line above, isn't the first section's.
		expect(resolveHint(hints, ['aggregate'])?.description).toMatch(
			/^Names of the calculations/
		);
		expect(resolveHint(hints, ['app', 'saveTitle'])?.description).toMatch(
			/Ctrl\+S/
		);
		expect(
			resolveHint(hints, ['diff', 'count.added'])?.description
		).toBeTruthy();
	});

	it('a key in list items describes that field in every item: the table column', () => {
		const hints = yamlComments(`orders:
  # The first order, a test
  - id: 1
    # Gross, with VAT
    amount: 12.5
  - id: 2
    amount: 7
`);
		expect(hints).toEqual({
			'$.orders[0]': { description: 'The first order, a test' },
			'$.orders[*].amount': { description: 'Gross, with VAT' }
		});
		expect(resolveHint(hints, ['orders', EACH, 'amount'])?.description).toBe(
			'Gross, with VAT'
		);
	});

	it('files of several documents key each by its index', () => {
		expect(yamlComments('# first\na: 1\n---\n# second\nb: 2\n')).toEqual({
			'$[0].a': { description: 'first' },
			'$[1].b': { description: 'second' }
		});
	});
});
