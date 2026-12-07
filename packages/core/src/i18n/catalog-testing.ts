// Holds the checks every package's catalogs are held to, for its i18n spec to run on its own files:
// what npm run i18n writes stays what the YAML says, and each language has English's messages.
import { describe, expect, it } from 'vitest';
import { argumentKinds, messageArgsModule } from './arguments';
import { catalogFromYaml } from './catalog-yaml';
import { SOURCE } from './index';
import type { PluginMessages } from './messages';

const CHECK_TRANSLATIONS = import.meta.env.VITE_CHECK_TRANSLATIONS === '1';

/**
 * Defines specs for a package's catalogs: each `xx.yaml` with its `xx.json`, and `message-args.ts`.
 * `files`: their text by path (`./cs.yaml`), as the package's spec globs them.
 */
export function catalogSpecs(files: Record<string, string>) {
	const languages = Object.keys(files)
		.filter((f) => f.endsWith('.yaml'))
		.map((f) => f.replace(/^\.\/|\.yaml$/g, ''));
	const json = (lang: string): Record<string, string> =>
		JSON.parse(files[`./${lang}.json`]);
	const source = json(SOURCE);

	if (CHECK_TRANSLATIONS)
		describe('catalogs', () => {
			for (const lang of languages) {
				if (lang === SOURCE) continue;
				it(`${lang} has every message, no others, with the same arguments used the same way`, () => {
					const catalog = json(lang);
					expect(Object.keys(catalog).sort()).toEqual(
						Object.keys(source).sort()
					);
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
				const { messages, errors } = catalogFromYaml(files[`./${lang}.yaml`]);
				expect(errors).toEqual([]);
				expect(messages).toEqual(json(lang));
			});

		it('message-args.ts is what en.yaml says: run npm run i18n after editing it', () => {
			expect(files['./message-args.ts']).toBe(messageArgsModule(source));
		});
	});
}

/**
 * Holds a plugin's catalogs to catalogSpecs, and every key under its name (`music.play`), as
 * installing it joins them to the app's.
 */
export function pluginCatalogSpecs(
	name: string,
	files: Record<string, string>,
	messages: PluginMessages
) {
	catalogSpecs(files);
	describe(`${name}'s catalogs`, () => {
		it(`every key is under ${name}., in every language, loaded or not`, async () => {
			expect(Object.keys(messages)).toContain(SOURCE);
			for (const m of Object.values(messages)) {
				const catalog = typeof m === 'function' ? await m() : m;
				expect(Object.keys(catalog).length).toBeGreaterThan(0);
				for (const key of Object.keys(catalog))
					expect(key.startsWith(`${name}.`), key).toBe(true);
			}
		});
	});
}
