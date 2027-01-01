import { describe, expect, it } from 'vitest';
import { loadLanguage } from '../i18n/index';
import { t, useLanguage } from '../i18n/language.svelte';
import {
	auiFilesUsed,
	documentOptions,
	mergedAui,
	routedEdits
} from './sidecar-options';

describe('documentOptions', () => {
	const aui = '{ "status": { "label": { "en": "Status", "cs": "Stav" } } }';

	it('words the options in the reader’s language, the nearest there is', () => {
		expect(
			documentOptions({ aui, language: 'cs-CZ' }).auiOptions.status.label
		).toBe('Stav');
		expect(
			documentOptions({ aui, language: 'de' }).auiOptions.status.label
		).toBe('Status');
	});

	it('reads what the schema says, and nothing from one that doesn’t parse', () => {
		const schema = JSON.stringify({
			type: 'object',
			properties: { total: { type: 'number', title: 'Order total' } }
		});
		const read = documentOptions({ schema, language: 'en' });
		expect(Object.values(read.schemaOptions ?? {})).toContainEqual(
			expect.objectContaining({ label: 'Order total' })
		);
		expect(
			documentOptions({ schema: '{ nope', language: 'en' }).schemaOptions
		).toBeUndefined();
	});

	it('lays the data’s own file over its folder’s, option by option and culture by culture', () => {
		const read = documentOptions({
			aui: '{ "status": { "format": "chip", "label": { "en": "Order status" } } }',
			folders: [
				{
					path: 'aui.json',
					text: '{ "status": { "label": { "sk": "Stav", "en": "Status" }, "hidden": true }, "amount": { "currency": "EUR", "label": { "sk": "Suma" } } }'
				}
			],
			language: 'sk'
		});
		expect(read.auiOptions).toEqual({
			status: { format: 'chip', label: 'Stav', hidden: true },
			amount: { currency: 'EUR', label: 'Suma' }
		});
		expect(read.problems).toEqual([]);
	});

	it('lays the entries that match the data’s name over each file’s top level', () => {
		const folder = JSON.stringify({
			amount: { currency: 'EUR' },
			$: {
				heading: 'Any file',
				files: [
					{ $: { match: 'statement-*.csv', heading: 'Statement' } },
					{ $: { match: 'orders.json' }, amount: { currency: 'CZK' } }
				]
			}
		});
		const options = (data: string) =>
			documentOptions({
				aui: '{ "$": { "files": [{ "$": { "match": "statement-*.csv" }, "amount": { "label": "Paid" } }] } }',
				folders: [{ path: 'aui.json', text: folder }],
				language: 'en',
				names: { data }
			}).auiOptions;
		expect(options('statement-2026-12.csv')).toEqual({
			$: { heading: 'Statement' },
			amount: { currency: 'EUR', label: 'Paid' }
		});
		expect(options('orders.json')).toEqual({
			$: { heading: 'Any file' },
			amount: { currency: 'CZK' }
		});
	});

	it('says where each option that applies comes from: the file, and the entry that set it', () => {
		const { sources } = mergedAui(
			{
				folders: [
					{
						path: 'aui.json',
						text: JSON.stringify({
							amount: { format: 'money', label: 'Amount' },
							$: {
								files: [
									{ $: { match: 'other.csv' }, amount: { hidden: true } },
									{
										$: { match: 'statement-*.csv' },
										amount: { label: 'Paid' }
									}
								]
							}
						})
					}
				],
				dataNames: ['statement-1.csv'],
				aui: '{ "amount": { "decimals": 0 } }'
			},
			'statement-1.aui.json'
		);
		expect(sources).toEqual({
			amount: {
				format: { kind: 'folder', file: 'aui.json' },
				label: { kind: 'folder', file: 'aui.json', entry: 1 },
				decimals: { kind: 'own', file: 'statement-1.aui.json' }
			}
		});
	});

	/** Merges a folder file with an entry for every CSV over `statement.csv`'s own aui file `aui`. */
	const statementSources = (aui?: string) =>
		mergedAui(
			{
				folders: [
					{
						path: 'aui.json',
						text: JSON.stringify({
							amount: { format: 'money' },
							$: {
								files: [{ $: { match: '*.csv' }, amount: { label: 'Paid' } }]
							}
						})
					}
				],
				dataNames: ['statement.csv'],
				aui
			},
			'statement.aui.json'
		).sources;

	it('lists the aui files options come from, each once with how many it sets, the folders’ first', () => {
		const sources = statementSources(
			'{ "date": { "label": "Day" }, "amount": { "decimals": 0 } }'
		);
		expect(auiFilesUsed(sources)).toEqual([
			{ kind: 'folder', file: 'aui.json', options: 2 },
			{ kind: 'own', file: 'statement.aui.json', options: 2 }
		]);
		expect(auiFilesUsed({})).toEqual([]);
		// Every option from one entry: that entry is where to open the file.
		expect(
			auiFilesUsed({
				amount: { label: { kind: 'folder', file: 'aui.json', entry: 1 } },
				id: { hidden: { kind: 'folder', file: 'aui.json', entry: 1 } }
			})
		).toEqual([{ kind: 'folder', file: 'aui.json', options: 2, entry: 1 }]);
	});

	it('sends an edit back into the folder entry its option came from, and every other into the data’s own file', () => {
		const sources = statementSources();
		const label = { pattern: 'amount', option: 'label', value: 'Due' } as const;
		const format = {
			pattern: 'amount',
			option: 'format',
			value: 'number'
		} as const;
		const hidden = { pattern: 'id', option: 'hidden', value: true } as const;
		const routed = routedEdits([label, format, hidden], sources);
		expect(routed.own).toEqual([format, hidden]);
		expect([...routed.folders]).toEqual([
			['aui.json', [{ ...label, entry: 0 }]]
		]);
	});

	it('gives no source for an option two folders cancelled', () => {
		const { sources } = mergedAui({
			folders: [
				{ path: 'a/aui.json', text: '{ "id": { "hidden": true } }' },
				{ path: 'b/aui.json', text: '{ "id": { "hidden": false } }' }
			]
		});
		expect(sources.id).toEqual({});
	});

	it('leaves out an option two folders set differently, says so in each, and keeps what they agree on', () => {
		const read = documentOptions({
			folders: [
				{
					path: 'prod/aui.json',
					text: '{ "at": { "compare": false, "hidden": true }, "id": { "label": "No." } }'
				},
				{
					path: 'test/aui.json',
					text: '{ "at": { "compare": false, "hidden": false }, "by": { "hidden": true } }'
				}
			],
			dataNames: ['a.json', 'b.json'],
			language: 'en'
		});
		expect(read.auiOptions).toEqual({
			at: { compare: false },
			id: { label: 'No.' },
			by: { hidden: true }
		});
		const said = t('aui.errorFoldersDisagree', {
			pattern: 'at',
			option: 'hidden'
		});
		expect(read.problems).toEqual([
			{ name: 'prod/aui.json', error: said },
			{ name: 'test/aui.json', error: said }
		]);
	});

	it('names each file beside the data that says something wrong, the rest still read', () => {
		const read = documentOptions({
			aui: '{ "status": { "format": "nope" } }',
			folders: [
				{ path: 'aui.json', text: '{ "$.id": { "nope": "Kód" } }' },
				{ path: '../aui.json', text: '{ broken' }
			],
			schema: '{ "type": ',
			schemaFiles: { 'defs/money.json': '{ nope' },
			language: 'cs',
			names: { data: 'orders.json' }
		});
		expect(read.problems.map((p) => p.name)).toEqual([
			'aui.json',
			'../aui.json',
			'orders.aui.json',
			'orders.schema.json',
			'defs/money.json'
		]);
		expect(read.problems.at(-1)?.error).toMatch(
			/^isn't JSON, so it was left out: /
		);
	});

	it('says in the reader’s language that a schema isn’t JSON', async () => {
		await loadLanguage('sk');
		useLanguage('sk');
		try {
			const { problems } = documentOptions({
				schema: '{ "type": ',
				names: { data: 'orders.json' },
				language: 'sk'
			});
			expect(problems.map((p) => p.error.split(':')[0])).toEqual([
				'nie je JSON, preto bol vynechaný'
			]);
		} finally {
			useLanguage('en');
		}
	});

	it('says where a file stops reading as JSON, and no place for what is wrong inside', () => {
		const read = documentOptions({
			aui: '{\n  "a": { "label": "A" }\n  "b": 2\n}',
			folders: [{ path: 'aui.json', text: '{ "total": { "nope": 1 } }' }],
			schema: '{ "type": ',
			language: 'en',
			names: { data: 'orders.json' }
		});
		expect(read.problems.map(({ name, at }) => ({ name, at }))).toEqual([
			{ name: 'aui.json', at: undefined },
			{ name: 'orders.aui.json', at: 28 },
			{ name: 'orders.schema.json', at: 10 }
		]);
	});

	it('lays what the file states under its comments, and both under its schema', () => {
		const schema = JSON.stringify({
			type: 'object',
			properties: { total: { type: 'number', title: 'Order total' } }
		});
		const [key] = Object.keys(
			documentOptions({ schema, language: 'en' }).schemaOptions ?? {}
		);
		const read = documentOptions({
			schema,
			language: 'en',
			fileOptions: { [key]: { label: 'From the file' }, a: { format: 'text' } },
			comments: { [key]: { label: 'From a comment' }, b: { format: 'text' } }
		});
		expect(read.schemaOptions?.[key].label).toBe('Order total');
		const under = documentOptions({
			language: 'en',
			fileOptions: { total: { label: 'From the file' } },
			comments: { total: { label: 'From a comment' } }
		});
		expect(under.schemaOptions?.total.label).toBe('From a comment');
		expect(read.schemaOptions?.a).toEqual({ format: 'text' });
		expect(read.schemaOptions?.b).toEqual({ format: 'text' });
	});

	it('says nothing of files that read cleanly', () => {
		expect(
			documentOptions({ aui, language: 'cs', names: { data: 'orders.json' } })
				.problems
		).toEqual([]);
	});
});
