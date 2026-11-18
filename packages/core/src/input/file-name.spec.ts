import { describe, expect, it } from 'vitest';
import { baseName, fileStem } from './file-name';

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
