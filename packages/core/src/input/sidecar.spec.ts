import { afterAll, describe, expect, it } from 'vitest';
import {
	catalogLanguage,
	isDataFile,
	labelsLanguage,
	localSchemaPath,
	sidecarNames
} from './sidecar';
import { install, uninstall } from '../plugins';
import { musicCore } from '../infer/music';

// Songs and lyrics among the files: music's file types.
install(musicCore);
afterAll(() => uninstall('music'));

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
	it('a sound file opens like data, its hints named after it', () => {
		expect(isDataFile('intro.mp3')).toBe(true);
		expect(isDataFile('take-2.WAV')).toBe(true);
		expect(sidecarNames('intro.mp3').hints).toBe('intro.hints.json');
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
});
