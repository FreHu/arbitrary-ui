// The checks every package's catalogs are held to, for its i18n spec to run on its own folder:
// what npm run i18n writes stays what the YAML says, and each language has English's messages.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { argumentKinds, messageArgsModule } from './arguments';
import { catalogFromYaml } from './source';
import { SOURCE } from './index';

/** Specs for the catalogs in `dir`: each `xx.yaml` with its `xx.json`, and `message-args.ts`. */
export function catalogSpecs(dir: string) {
	const languages = readdirSync(dir)
		.filter((f) => f.endsWith('.yaml'))
		.map((f) => f.replace(/\.yaml$/, ''));
	const json = (lang: string): Record<string, string> =>
		JSON.parse(readFileSync(join(dir, `${lang}.json`), 'utf8'));
	const source = json(SOURCE);

	describe('catalogs', () => {
		for (const lang of languages) {
			if (lang === SOURCE) continue;
			it(`${lang} has every message, no others, with the same arguments used the same way`, () => {
				const catalog = json(lang);
				expect(Object.keys(catalog).sort()).toEqual(Object.keys(source).sort());
				// Names, what each is used as (counted, chosen by, shown), and a select's options.
				for (const [key, message] of Object.entries(catalog))
					expect([key, argumentKinds(message)]).toEqual([
						key,
						argumentKinds(source[key])
					]);
			});
		}
	});

	describe('catalog sources', () => {
		for (const lang of languages)
			it(`${lang}.yaml is what ${lang}.json says: run npm run i18n after editing it`, () => {
				const { messages, errors } = catalogFromYaml(
					readFileSync(join(dir, `${lang}.yaml`), 'utf8')
				);
				expect(errors).toEqual([]);
				expect(messages).toEqual(json(lang));
			});

		it('message-args.ts is what en.yaml says: run npm run i18n after editing it', () => {
			expect(readFileSync(join(dir, 'message-args.ts'), 'utf8')).toBe(
				messageArgsModule(source)
			);
		});
	});
}
