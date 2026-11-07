import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
	argumentKinds,
	messageArgsModule
} from '@arbitrary-ui/core/i18n/arguments';
import { catalogFromYaml } from '@arbitrary-ui/core/i18n/source';
import { messages } from './index';

describe("music's catalogs", () => {
	const source = messages.en;
	for (const [locale, catalog] of Object.entries(messages)) {
		if (locale === 'en') continue;
		it(`${locale} has every message, no others, with the same arguments used the same way`, () => {
			expect(Object.keys(catalog).sort()).toEqual(Object.keys(source).sort());
			for (const [key, message] of Object.entries(catalog))
				expect([key, argumentKinds(message)]).toEqual([
					key,
					argumentKinds(source[key])
				]);
		});
	}
	it('every key is under music.', () => {
		for (const catalog of Object.values(messages))
			for (const key of Object.keys(catalog))
				expect(key.startsWith('music.'), key).toBe(true);
	});

	const dir = import.meta.dirname;
	for (const file of readdirSync(dir).filter((f) => f.endsWith('.yaml'))) {
		const locale = file.replace(/\.yaml$/, '');
		it(`${file} is what ${locale}.json says: run npm run i18n after editing it`, () => {
			const { messages: read, errors } = catalogFromYaml(
				readFileSync(join(dir, file), 'utf8')
			);
			expect(errors).toEqual([]);
			expect(read).toEqual(messages[locale]);
		});
	}
	it('message-args.ts is what en.yaml says: run npm run i18n after editing it', () => {
		expect(readFileSync(join(dir, 'message-args.ts'), 'utf8')).toBe(
			messageArgsModule(source)
		);
	});
});
