import { describe, expect, it } from 'vitest';
import { catalogSpecs } from '@arbitrary-ui/core/i18n/catalog-testing';
import { messages } from './index';

catalogSpecs(import.meta.dirname);

describe("music's catalogs", () => {
	it('every key is under music.', () => {
		for (const catalog of Object.values(messages))
			for (const key of Object.keys(catalog))
				expect(key.startsWith('music.'), key).toBe(true);
	});
});
