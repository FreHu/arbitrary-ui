import { describe, expect, it } from 'vitest';
import { baseName, extensionOf, extensionStart, fileStem } from './file-name';

describe('baseName', () => {
	it('is the part after the last slash, or the whole name', () => {
		expect(baseName('data/2024/orders.json')).toBe('orders.json');
		expect(baseName('orders.json')).toBe('orders.json');
		expect(baseName('data/')).toBe('');
	});
});

describe('fileStem', () => {
	it('drops the last extension only', () => {
		expect(fileStem('orders.json')).toBe('orders');
		expect(fileStem('orders.hints.json')).toBe('orders.hints');
		expect(fileStem('LICENSE')).toBe('LICENSE');
		expect(fileStem('orders.')).toBe('orders.');
	});
});

describe('extensionOf', () => {
	it('is the last extension in lower case, without the dot', () => {
		expect(extensionOf('Orders.JSON')).toBe('json');
		expect(extensionOf('orders.hints.json')).toBe('json');
		expect(extensionOf('data/2024/orders.csv')).toBe('csv');
	});

	it('is empty for no extension, a dotfile, a trailing dot and a dot in a folder name', () => {
		expect(extensionOf('LICENSE')).toBe('');
		expect(extensionOf('.gitignore')).toBe('');
		expect(extensionOf('data/.gitignore')).toBe('');
		expect(extensionOf('orders.')).toBe('');
		expect(extensionOf('v1.2/README')).toBe('');
		expect(extensionOf('v1.2\\README')).toBe('');
	});
});

describe('extensionStart', () => {
	it('is where the extension begins, or the name length when there is none', () => {
		expect(extensionStart('orders.json')).toBe(6);
		expect(extensionStart('a.b.c')).toBe(3);
		expect(extensionStart('LICENSE')).toBe(7);
		expect(extensionStart('.gitignore')).toBe(10);
		expect(extensionStart('v1.2/README')).toBe(11);
	});
});
