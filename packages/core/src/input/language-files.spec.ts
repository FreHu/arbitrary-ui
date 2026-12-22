import { describe, expect, it } from 'vitest';
import { t } from '../i18n/language.svelte';
import { translationsFound } from '../infer/placeholders';
import { detectShape } from '../infer/shape';
import { parseResponse } from '../infer/wire';
import { openTogether } from './open-together';

/** Opens files given by their paths, as a host that knows the folders does. */
const open = (
	files: Record<string, string>,
	folders?: { path: string; text: string }[]
) =>
	openTogether(
		Object.entries(files).map(([path, text]) => ({
			name: path.split('/').at(-1)!,
			path,
			text
		})),
		{ folders }
	);

const json = (value: unknown) => JSON.stringify(value);

/** Lists the languages, and the keys compared, where files compare as translations. */
function compared(text: string) {
	const shape = detectShape(parseResponse(text).value);
	return shape.kind === 'table' && shape.pivot === 'missing'
		? {
				languages: shape.columns.slice(1),
				keys: shape.rows.map((r) => r.key)
			}
		: undefined;
}

describe('Rails translations', () => {
	const files = {
		'config/en.yml': 'en:\n  # On the start page\n  title: Orders\n',
		'config/fr.yml': '---\nfr:\n  title: Commandes\n'
	};

	it('compare what is under each language’s key', () => {
		const c = open(files);
		expect(compared(c.text)).toEqual({
			languages: ['en', 'fr'],
			keys: ['title']
		});
		expect(c.statedIn('en')).toEqual({
			'$.en.title': { description: 'On the start page' }
		});
	});

	it('lead back to the text in its file, its language’s key included', () => {
		const c = open(files);
		const hit = c.sourceAt(['fr', 'title'])!;
		expect(hit).toMatchObject({
			index: 1,
			name: 'fr.yml',
			path: ['fr', 'title']
		});
		expect(
			files['config/fr.yml'].slice(hit.range!.start, hit.range!.end)
		).toContain('Commandes');
		expect(c.documentPath('fr.yml', ['fr', 'title'])).toEqual(['fr', 'title']);
	});

	it.each(['no', 'pt-BR', 'zh-TW'])(
		'take %s as the language it is',
		(language) => {
			const c = open({
				'en.yml': 'en:\n  hi: Hello\n',
				[`${language}.yml`]: `${language}:\n  hi: x\n`
			});
			expect(compared(c.text)).toEqual({
				languages: ['en', language],
				keys: ['hi']
			});
		}
	);

	it('take a language spelled in two ways as one', () => {
		const c = open({
			'en.yml': 'en:\n  hi: Hello\n',
			'pt_BR.yml': 'pt-BR:\n  hi: Olá\n'
		});
		expect(compared(c.text)?.keys).toEqual(['hi']);
	});

	it('make one tree of a language’s files, the names in front or in folders', () => {
		const c = open({
			'en.yml': 'en:\n  errors:\n    blank: Blank\n',
			'fr.yml': 'fr:\n  errors:\n    blank: Vide\n',
			'devise.en.yml': 'en:\n  errors:\n    expired: Expired\n',
			'devise.fr.yml': 'fr:\n  errors:\n    expired: Expiré\n',
			'models/user.en.yml': 'en:\n  user: User\n',
			'models/user.fr.yml': 'fr:\n  user: Utilisateur\n'
		});
		expect(compared(c.text)).toEqual({
			languages: ['en', 'fr'],
			keys: ['errors.blank', 'errors.expired', 'user']
		});
		expect(c.sourceAt(['fr', 'errors', 'expired'])?.name).toBe('devise.fr.yml');
		expect(c.sourceAt(['fr', 'errors', 'blank'])?.name).toBe('fr.yml');
		expect(c.sourceAt(['fr'])).toBeUndefined();
	});

	it('take options of a folder and of a file by paths with the language’s key, or any', () => {
		const c = open(
			{
				...files,
				'config/en.aui.json': json({
					'$.en.title': { compare: { trim: true }, description: 'Heading' }
				})
			},
			[
				{
					path: 'config/aui.json',
					text: json({ '$.*.title': { hidden: true } })
				}
			]
		);
		expect(c.optionsIn('en')).toMatchObject({
			'$.en.title': { hidden: true, description: 'Heading' },
			'$.fr.title': { hidden: true },
			'$[].title': { compare: { trim: true } }
		});
	});

	it('stay as they are where a file has more than its language’s key', () => {
		const c = open({
			'en.yml': 'en:\n  hi: Hello\nversion: "2"\n',
			'fr.yml': 'fr:\n  hi: Salut\nversion: "2"\n'
		});
		expect(compared(c.text)?.keys).toEqual(['en.hi', 'version', 'fr.hi']);
	});
});

describe('translations in language folders', () => {
	const files = {
		'locales/en/common.json': json({ save: 'Save' }),
		'locales/cs/common.json': json({ save: 'Uložit' })
	};

	it('compare by their folders’ languages', () => {
		expect(compared(open(files).text)).toEqual({
			languages: ['en', 'cs'],
			keys: ['save']
		});
	});

	it('keep each language’s files apart by their names', () => {
		const c = open(
			{
				...files,
				'locales/en/checkout.json': json({ save: 'Pay' }),
				'locales/cs/checkout.json': json({ save: 'Zaplatit' })
			},
			[
				{
					path: 'locales/en/aui.json',
					text: json({ '$.save': { hidden: true } })
				}
			]
		);
		expect(compared(c.text)).toEqual({
			languages: ['en', 'cs'],
			keys: ['common.save', 'checkout.save']
		});
		expect(c.sourceAt(['cs', 'checkout', 'save'])).toMatchObject({
			index: 3,
			path: ['save']
		});
		expect(c.sourceAt(['cs', 'checkout'])).toMatchObject({
			index: 3,
			path: []
		});
		expect(c.optionsIn('en')['$.cs.checkout.save']).toEqual({ hidden: true });
	});

	it('take each file’s own aui file, though they share a name', () => {
		const c = open({
			...files,
			'locales/cs/common.aui.json': json({
				'$.save': { description: 'Tlačítko' }
			})
		});
		expect(c.auiName).toBeUndefined();
		expect(c.optionsIn('cs')).toMatchObject({
			'$.cs.save': { description: 'Tlačítko' }
		});
		expect(c.optionsIn('cs')).not.toHaveProperty(['$.en.save']);
	});

	it('are told apart by a Windows path too', () => {
		const c = openTogether(
			Object.entries(files).map(([path, text]) => ({
				name: 'common.json',
				path: `D:\\app\\${path.replaceAll('/', '\\')}`,
				text
			}))
		);
		expect(compared(c.text)?.languages).toEqual(['en', 'cs']);
	});

	it('aren’t guessed where only the names are known, or a folder names no language', () => {
		const text = json({ save: 'Save' });
		const named = openTogether([
			{ name: 'common.json', text },
			{ name: 'common.json', text }
		]);
		expect(compared(named.text)).toBeUndefined();
		const other = open({ 'web/common.json': text, 'en/common.json': text });
		expect(compared(other.text)).toBeUndefined();
	});

	it('aren’t read out of names that share no file', () => {
		const c = open({
			'user.en.json': json({ a: 'A' }),
			'post.id.json': json({ b: 'B' })
		});
		expect(compared(c.text)).toBeUndefined();
	});
});

describe('a list of texts in every language', () => {
	const words = { a: 'a', b: 'b', c: 'c', d: 'd', e: 'e' };
	/** Reports on catalogs of a few texts and a list `steps`, as the page and the command line do. */
	const reported = (steps: Record<string, object[]>) => {
		const c = open(
			Object.fromEntries(
				Object.entries(steps).map(([language, list]) => [
					`${language}.json`,
					json({ ...words, steps: list })
				])
			)
		);
		const { languages, wrong } = translationsFound(
			parseResponse(c.text).value
		)!;
		return { languages, wrong: wrong.map((w) => [w.key, w.language]) };
	};

	it('compares by position in the third language as in the second', () => {
		expect(
			reported({
				en: [
					{ title: 'Mail', text: 'Send it' },
					{ title: 'Done', text: 'Sent {count}' }
				],
				cs: [
					{ title: 'Pošta', text: 'Poslat' },
					{ title: 'Hotovo', text: 'Odesláno {count}' }
				],
				de: [
					{ title: 'Post', text: 'Senden' },
					{ title: 'Fertig', text: 'Gesendet {anzahl}' }
				]
			})
		).toEqual({
			languages: [
				{ language: 'en', missing: 0, wrong: 0 },
				{ language: 'cs', missing: 0, wrong: 0 },
				{ language: 'de', missing: 0, wrong: 1 }
			],
			wrong: [['steps.Done.text', 'de']]
		});
	});

	it('is matched by no title, though two languages share one', () => {
		expect(
			reported({
				en: [
					{ title: 'Email', text: 'Send to {address}' },
					{ title: 'Done', text: 'Sent {count} mails' }
				],
				cs: [
					{ title: 'Email', text: 'Poslat na {address}' },
					{ title: 'Hotovo', text: 'Odesláno {pocet} mailů' }
				]
			})
		).toEqual({
			languages: [
				{ language: 'en', missing: 0, wrong: 0 },
				{ language: 'cs', missing: 0, wrong: 1 }
			],
			wrong: [['steps.Done.text', 'cs']]
		});
	});
});

describe('Android translations', () => {
	const strings = (inside: string) => `<resources>${inside}</resources>`;
	const files = {
		'res/values-cs/strings.xml': strings(
			'<string name="hi">Ahoj %1$s</string><plurals name="items"><item quantity="one">%d položka</item><item quantity="few">%d položky</item><item quantity="other">%d položek</item></plurals>'
		),
		'res/values/strings.xml': strings(
			'<!-- On the start page --><string name="hi">Hi %1$s</string><string name="url" translatable="false">https://example.com</string><string name="bye">Bye</string><plurals name="items"><item quantity="one">%d item</item><item quantity="other">%d items</item></plurals>'
		)
	};

	it('compare by name, the source first and untranslatable texts left out', () => {
		const c = open(files);
		expect(compared(c.text)).toEqual({
			languages: ['values', 'cs'],
			keys: [
				'string.hi',
				'string.bye',
				'plurals.items.one',
				'plurals.items.other',
				'plurals.items.few'
			]
		});
		expect(translationsFound(parseResponse(c.text).value)).toEqual({
			source: 'values',
			languages: [
				{ language: 'values', missing: 0, wrong: 0 },
				{ language: 'cs', missing: 1, wrong: 0 }
			],
			wrong: []
		});
		expect(c.statedIn('en')).toMatchObject({
			'$.values.string.hi': { description: 'On the start page' }
		});
	});

	it('lead back to the element in its file', () => {
		const c = open(files);
		const hit = c.sourceAt(['cs', 'plurals', 'items', 'few'])!;
		const text = files['res/values-cs/strings.xml'];
		expect(text.slice(hit.range!.start, hit.range!.end)).toBe(
			'<item quantity="few">%d položky</item>'
		);
		expect(
			openTogether([
				{ name: 'values-cs/strings.xml', text },
				{ name: 'values/strings.xml', text: files['res/values/strings.xml'] }
			]).documentPath('values-cs/strings.xml', hit.path)
		).toEqual(['cs', 'plurals', 'items', 'few']);
	});

	it('make one tree of a folder’s files', () => {
		const c = open({
			...files,
			'res/values/arrays.xml': strings(
				'<string-array name="days"><item>Mon</item></string-array>'
			)
		});
		expect(compared(c.text)?.keys).toContain('string-array.days.0');
		expect(c.sourceAt(['values', 'string', 'bye'])).toMatchObject({ index: 1 });
	});

	it('leave out a file named donottranslate.xml, as Android’s lint does', () => {
		const c = open({
			...files,
			'res/values/donottranslate.xml': strings('<string name="id">md5</string>')
		});
		expect(compared(c.text)?.keys).not.toContain('string.id');
	});

	it('compare as plain XML where none holds a text', () => {
		const c = open({
			'res/values/bools.xml': strings('<bool name="rtl">false</bool>'),
			'res/values-ar/bools.xml': strings('<bool name="rtl">true</bool>')
		});
		expect(compared(c.text)).toBeUndefined();
		expect(c.text).toContain('true');
		expect(c.rules?.leftOut).toBeUndefined();
	});

	it('say what they hold that isn’t compared', () => {
		const c = open({
			'res/values/strings.xml': strings(
				'<string name="hi">Hi</string><integer name="max">5</integer><item type="dimen" name="gap">1dp</item><eat-comment/><string name="url" translatable="false">x</string>'
			),
			'res/values-cs/strings.xml': strings(
				'<string name="hi">Ahoj</string><integer name="max">6</integer>'
			),
			'res/values-cs/more.xml': strings('<string name="hi">Nazdar</string>')
		});
		expect(c.rules).toMatchObject({
			names: [],
			count: 0,
			leftOut: [
				t('compare.leftOutOthers', { names: 'integer.max and dimen.gap' }),
				t('compare.leftOutLone', { names: 'string.url' }),
				t('compare.leftOutRepeated', { names: 'cs.string.hi' })
			]
		});
	});

	it('name a few of many things left out, and count the rest', () => {
		const many = Array.from(
			{ length: 11 },
			(_, i) => `<color name="c${i}">#fff</color>`
		).join('');
		const c = open({
			'res/values/strings.xml': strings(`<string name="hi">Hi</string>${many}`),
			'res/values-cs/strings.xml': strings('<string name="hi">Ahoj</string>')
		});
		expect(c.rules?.leftOut).toHaveLength(1);
		expect(c.rules?.leftOut?.[0]).toContain('color.c7');
		expect(c.rules?.leftOut?.[0]).not.toContain('color.c8');
		expect(c.rules?.leftOut?.[0]).toContain('3 more');
	});

	it('compare as two data files where a folder is for something other than a language', () => {
		const c = open({
			'res/values/strings.xml': files['res/values/strings.xml'],
			'res/values-night/strings.xml': files['res/values-cs/strings.xml']
		});
		expect(compared(c.text)).toBeUndefined();
	});
});

it('files of one name keep the folders that tell them apart', () => {
	const c = open({
		'v1/config.json': json({ port: 1 }),
		'v2/config.json': json({ port: 2 })
	});
	expect(c.sources.map((s) => s.key)).toEqual(['v1', 'v2']);
});
