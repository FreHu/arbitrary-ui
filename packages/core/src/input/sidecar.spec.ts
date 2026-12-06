import { describe, expect, it } from 'vitest';
import {
	asAuiName,
	auiOwner,
	catalogLanguage,
	comparisonAuiName,
	FOLDER_AUI,
	folderAuiPaths,
	folderAuiReadAbove,
	isAuiFile,
	isBinaryFile,
	isDataFile,
	isSchemaOfAnother,
	localSchemaPath,
	sidecarNames
} from './sidecar';

describe('files beside the data', () => {
	it('are named after it', () => {
		expect(sidecarNames('orders.json')).toEqual({
			aui: 'orders.aui.json',
			css: 'orders.css',
			schema: 'orders.schema.json'
		});
		expect(sidecarNames('api.v2.JSON').aui).toBe('api.v2.aui.json');
		expect(sidecarNames('settings.jsonc').aui).toBe('settings.aui.json');
	});
	it('an aui file, a data file’s own or a folder’s, is not data', () => {
		expect(isDataFile('orders.json')).toBe(true);
		expect(isDataFile('settings.jsonc')).toBe(true);
		expect(isDataFile('orders.aui.json')).toBe(false);
		expect(isDataFile(FOLDER_AUI)).toBe(false);
		expect(isAuiFile('orders.AUI.json')).toBe(true);
		expect(isAuiFile(FOLDER_AUI)).toBe(true);
		expect(isDataFile('orders.css')).toBe(false);
		expect(isDataFile('kauai.json')).toBe(true);
	});
	it('an aui file belongs to the data file it is named after', () => {
		const names = ['orders.json', 'report.en.json'];
		expect(auiOwner('orders.aui.json', names)).toBe('orders.json');
		expect(auiOwner('report.en.aui.json', names)).toBe('report.en.json');
		expect(auiOwner('shop.aui.json', names)).toBeUndefined();
		expect(auiOwner(FOLDER_AUI, names)).toBeUndefined();
	});
	it('a name picked for an aui file becomes one', () => {
		expect(asAuiName('rules.json')).toBe('rules.aui.json');
		expect(asAuiName('rules.JSON')).toBe('rules.aui.json');
		expect(asAuiName('rules')).toBe('rules.aui.json');
		expect(asAuiName('rules.yaml')).toBe('rules.yaml.aui.json');
		expect(asAuiName('rules.aui.json')).toBe('rules.aui.json');
		expect(asAuiName(FOLDER_AUI)).toBe(FOLDER_AUI);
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
	it('a folder’s aui file is looked for from the data’s folder up to the opened one, never above', () => {
		expect(folderAuiPaths('2026/q3/orders.json')).toEqual([
			'2026/q3/aui.json',
			'2026/aui.json',
			'aui.json'
		]);
		expect(folderAuiPaths('orders.json')).toEqual(['aui.json']);
	});
});

describe('comparisonAuiName', () => {
	it('names an aui file no data file opened with it owns, never a folder’s aui.json', () => {
		expect(
			comparisonAuiName(['a.json', 'b.json', 'a.aui.json', 'rules.aui.json'])
		).toBe('rules.aui.json');
		expect(comparisonAuiName(['a.json', 'b.json', 'aui.json'])).toBe(undefined);
		expect(comparisonAuiName(['a.json', 'b.json', 'AUI.json'])).toBe(undefined);
		expect(comparisonAuiName(['a.json', 'b.json', 'a.aui.json'])).toBe(
			undefined
		);
	});
});

describe('folderAuiReadAbove', () => {
	it('names the aui.json files above the data among the paths, not one beside no data file', () => {
		expect(
			folderAuiReadAbove([
				'q3/a.json',
				'q3/b.json',
				'q3/aui.json',
				'aui.json',
				'other/aui.json',
				'q3/rules.aui.json'
			])
		).toEqual(new Set(['q3/aui.json', 'aui.json']));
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
