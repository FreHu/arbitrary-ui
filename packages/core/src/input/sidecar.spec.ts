import { describe, expect, it } from 'vitest';
import {
	catalogLanguage,
	FOLDER_LABELS,
	folderLabelsPaths,
	isBinaryFile,
	isDataFile,
	isLabelsFile,
	isOwnLabels,
	isSchemaOfAnother,
	labelsLanguage,
	localSchemaPath,
	sidecarNames
} from './sidecar';

describe('files beside the data', () => {
	it('are named after it', () => {
		expect(sidecarNames('orders.json')).toMatchObject({
			hints: 'orders.hints.json',
			css: 'orders.css'
		});
		expect(sidecarNames('orders.yaml').labels('pt-BR')).toBe(
			'orders.pt-BR.labels.json'
		);
		expect(sidecarNames('api.v2.JSON').hints).toBe('api.v2.hints.json');
		expect(sidecarNames('settings.jsonc').hints).toBe('settings.hints.json');
	});
	it('a hints file is not data', () => {
		expect(isDataFile('orders.json')).toBe(true);
		expect(isDataFile('settings.jsonc')).toBe(true);
		expect(isDataFile('orders.cs.labels.json')).toBe(false);
	});
	it('a UI catalog, JSON or YAML, is not data', () => {
		expect(catalogLanguage('de.ui.json')).toBe('de');
		expect(catalogLanguage('pt-BR.ui.yaml')).toBe('pt-BR');
		expect(catalogLanguage('de.yaml')).toBeUndefined();
		expect(isDataFile('pt-BR.ui.yaml')).toBe(false);
	});
	it('a sound file is no data file without a plugin that opens it', () => {
		expect(isDataFile('intro.mp3')).toBe(false);
		expect(isDataFile('intro.lrc')).toBe(false);
	});
	it('a schema sits beside the data, or where its own $schema points within the folder', () => {
		expect(sidecarNames('orders.json').schema).toBe('orders.schema.json');
		expect(
			localSchemaPath('{ "$schema": "./schemas/orders.json", "a": 1 }')
		).toBe('schemas/orders.json');
		expect(
			localSchemaPath('{"$schema":"https://json.schemastore.org/package"}')
		).toBe(undefined);
		expect(localSchemaPath('{"$schema":"../secret.json"}')).toBe(undefined);
		expect(localSchemaPath('{"$schema":"/etc/x.json"}')).toBe(undefined);
	});
	it('labels files carry their language', () => {
		expect(labelsLanguage('orders.json', 'orders.cs.labels.json')).toBe('cs');
		expect(labelsLanguage('orders.yaml', 'orders.pt-BR.labels.json')).toBe(
			'pt-BR'
		);
		expect(labelsLanguage('orders.json', 'other.cs.labels.json')).toBe(
			undefined
		);
		expect(labelsLanguage('orders.json', 'orders.hints.json')).toBe(undefined);
		expect(isDataFile('orders.hints.json')).toBe(false);
		expect(isDataFile('orders.css')).toBe(false);
	});
	it('a data file’s own labels in every language, and a folder’s, are no data', () => {
		expect(sidecarNames('orders.yaml').ownLabels).toBe('orders.labels.json');
		expect(isOwnLabels('orders.json', 'orders.labels.json')).toBe(true);
		expect(isOwnLabels('orders.json', 'orders.cs.labels.json')).toBe(false);
		// The data's own, not report.json's English one.
		expect(isOwnLabels('report.en.json', 'report.en.labels.json')).toBe(true);
		expect(labelsLanguage('report.en.json', 'report.en.labels.json')).toBe(
			undefined
		);
		expect(isDataFile('orders.labels.json')).toBe(false);
		expect(isDataFile(FOLDER_LABELS)).toBe(false);
		expect(isLabelsFile(FOLDER_LABELS)).toBe(true);
		expect(isDataFile('shipping-labels.json')).toBe(true);
	});
	it('a folder’s labels are looked for from the data’s folder up to the opened one, never above', () => {
		expect(folderLabelsPaths('2026/q3/orders.json')).toEqual([
			'2026/q3/labels.json',
			'2026/labels.json',
			'labels.json'
		]);
		expect(folderLabelsPaths('orders.json')).toEqual(['labels.json']);
	});
});

describe('isSchemaOfAnother', () => {
	it('is a schema opened with the data it describes, not one alone', () => {
		const names = ['orders.json', 'orders.schema.json', 'users.schema.json'];
		expect(isSchemaOfAnother('orders.schema.json', names)).toBe(true);
		expect(isSchemaOfAnother('users.schema.json', names)).toBe(false);
		expect(isSchemaOfAnother('orders.json', names)).toBe(false);
	});
});

describe('a file the app can’t show', () => {
	it('is an archive, a program, a font, an office document or a video, by its name', () => {
		for (const name of [
			'a.zip',
			'setup.EXE',
			'Inter.woff2',
			'report.pdf',
			'b.xlsx',
			'The Night Manager - S02E05.mkv',
			'clip.MP4'
		])
			expect(isBinaryFile(name)).toBe(true);
	});
	it('isn’t data, code, text or a lock file', () => {
		for (const name of [
			'a.json',
			'app.js',
			'notes.txt',
			'LICENSE',
			'yarn.lock'
		])
			expect(isBinaryFile(name)).toBe(false);
	});
});
