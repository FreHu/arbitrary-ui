import { describe, expect, it } from 'vitest';
import enCatalog from '../../i18n/en.yaml?raw';
import { EACH, resolveOptions } from '../aui';
import { stringify } from '../json';
import { readYaml, yamlComments } from './yaml';

describe('readYaml', () => {
	it('applies merge keys, own keys and the first source listed winning', () => {
		const { value, duplicates } = readYaml(
			'base: &b {x: 1, y: 2}\nmore: &m {x: 5, w: 0}\nchild: {<<: *b, z: 2}\nboth:\n  <<: [*b, *m]\n  y: 9\n'
		);
		expect(value).toEqual({
			base: { x: 1, y: 2 },
			more: { x: 5, w: 0 },
			child: { x: 1, y: 2, z: 2 },
			both: { x: 1, y: 9, w: 0 }
		});
		expect(duplicates).toEqual([]);
	});

	it('keeps the written digits of a decimal a merge key brings in, an own one winning', () => {
		const { value } = readYaml(
			'base: &b {long: 0.1234567890123456789012, own: 0.1111111111111111111111}\nitem:\n  <<: *b\n  own: 0.2222222222222222222222\n'
		);
		expect(stringify(value)).toBe(
			'{"base":{"long":0.1234567890123456789012,"own":0.1111111111111111111111},"item":{"long":0.1234567890123456789012,"own":0.2222222222222222222222}}'
		);
	});
});

describe('yamlComments', () => {
	it('a comment above a key, or after its value, describes that key', () => {
		const auiOptions = yamlComments(`services:
  web:
    image: nginx:1.27 # pinned: 1.28 breaks the proxy headers
    ports:
      # host:container
      - "8080:80"
  # Background jobs
  worker:
    image: app:latest
`);
		expect(auiOptions).toEqual({
			'$.services.web.image': {
				description: 'pinned: 1.28 breaks the proxy headers'
			},
			'$.services.web.ports[0]': { description: 'host:container' },
			'$.services.worker': { description: 'Background jobs' }
		});
		expect(
			resolveOptions(auiOptions, ['services', 'worker'])?.description
		).toBe('Background jobs');
	});

	it('keeps a comment of several lines, and reaches keys with dots', () => {
		const auiOptions = yamlComments(`metadata:
  labels:
    # Who runs it.
    # Ask them before scaling.
    app.kubernetes.io/name: shop
`);
		expect(
			resolveOptions(auiOptions, [
				'metadata',
				'labels',
				'app.kubernetes.io/name'
			])
		).toEqual({ description: 'Who runs it.\nAsk them before scaling.' });
	});

	it('reads the UI catalog’s comments: a section’s, and a message’s', () => {
		const auiOptions = yamlComments(enCatalog);
		expect(resolveOptions(auiOptions, ['app'])?.description).toMatch(
			/^Main page/
		);
		// The file's header, a blank line above, isn't the first section's.
		expect(resolveOptions(auiOptions, ['aggregate'])?.description).toMatch(
			/^Names of the calculations/
		);
		expect(
			resolveOptions(auiOptions, ['app', 'saveTitle'])?.description
		).toMatch(/Ctrl\+S/);
		expect(
			resolveOptions(auiOptions, ['diff', 'count.added'])?.description
		).toBeTruthy();
	});

	it('a key in list items describes that field in every item: the table column', () => {
		const auiOptions = yamlComments(`orders:
  # The first order, a test
  - id: 1
    # Gross, with VAT
    amount: 12.5
  - id: 2
    amount: 7
`);
		expect(auiOptions).toEqual({
			'$.orders[0]': { description: 'The first order, a test' },
			'$.orders[*].amount': { description: 'Gross, with VAT' }
		});
		expect(
			resolveOptions(auiOptions, ['orders', EACH, 'amount'])?.description
		).toBe('Gross, with VAT');
	});

	it('files of several documents key each by its index', () => {
		expect(yamlComments('# first\na: 1\n---\n# second\nb: 2\n')).toEqual({
			'$[0].a': { description: 'first' },
			'$[1].b': { description: 'second' }
		});
	});
});
