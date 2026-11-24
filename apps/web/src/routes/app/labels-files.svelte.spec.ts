import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { flushSync } from 'svelte';
import type { Sidecar } from '#web/workspace/workspace.svelte.ts';
import { editedLanguage, LabelsFiles } from './labels-files.svelte.ts';

describe('editedLanguage', () => {
	it('takes the file in the language, regional or not, whatever its case', () => {
		expect(editedLanguage('cs-CZ', ['en', 'cs'])).toBe('cs');
		expect(editedLanguage('pt-BR', ['pt-br', 'pt'])).toBe('pt-br');
	});
	it('else names a new file for the language without its region', () => {
		expect(editedLanguage('de-AT', ['en'])).toBe('de');
	});
});

describe('LabelsFiles', () => {
	let stop: (() => void) | undefined;
	beforeEach(() => localStorage.clear());
	afterEach(() => stop?.());

	/** Starts the files in `language`, over a document whose fields are `fields`. */
	function start(language: string, fields: string[] = []) {
		const saved: [Sidecar, string][] = [];
		let labels!: LabelsFiles;
		stop = $effect.root(() => {
			labels = new LabelsFiles(
				() => language,
				() => fields,
				(sidecar, text) => saved.push([sidecar, text])
			);
		});
		return { labels, saved };
	}

	it("edits the reader's language's file, and writes into it", () => {
		const { labels } = start('cs');
		labels.show({ labels: { en: '{"a":"A"}', cs: '{"a":"Á"}' } });
		expect(labels.sidecar).toBe('labels:cs');
		expect(labels.text).toBe('{"a":"Á"}');
		labels.edit('{"a":"B"}');
		expect(labels.byLanguage).toEqual({ en: '{"a":"A"}', cs: '{"a":"B"}' });
	});

	it("edits the data's own file in every language when it has one", () => {
		const { labels } = start('cs');
		labels.show({ labels: { cs: '{}' }, ownLabels: '{"cs":{"a":"Á"}}' });
		expect(labels.editsOwn).toBe(true);
		expect(labels.sidecar).toBe('ownLabels');
		labels.edit('{}');
		expect(labels.ownText).toBe('{}');
		expect(labels.byLanguage).toEqual({ cs: '{}' });
	});

	it('leaves nothing from the document before', () => {
		const { labels } = start('en');
		labels.show({
			labels: { en: '{}' },
			ownLabels: '{}',
			folderLabels: ['{}'],
			folderLabelNames: ['labels.json']
		});
		labels.show({});
		expect(labels.byLanguage).toEqual({});
		expect(labels.ownText).toBeUndefined();
		expect(labels.folderTexts).toEqual([]);
		expect(labels.folderNames).toEqual([]);
	});

	it("lists what a folder's labels word for the data's fields", () => {
		const { labels } = start('en', ['amount']);
		labels.show({
			folderLabels: ['{"amount":{"en":"Amount"}}'],
			folderLabelNames: ['labels.json']
		});
		expect(labels.shared.map((s) => s.field)).toEqual(['amount']);
	});

	it('keeps the folder labels for the next visit', () => {
		const { labels } = start('en');
		labels.show({
			folderLabels: ['{}'],
			folderLabelNames: ['a/labels.json']
		});
		flushSync();
		expect(start('en').labels.folderNames).toEqual(['a/labels.json']);
	});
});
