import { describe, expect, it } from 'vitest';
import {
	catalogStyle,
	sourceOf,
	translationsFound,
	wrongPlaceholders,
	wrongPlaceholdersText
} from './placeholders';
import { columnKey, pivotShape } from './shape';

const EN = columnKey('en');

/** Finds what is wrong in catalogs, as `key language: problem`, English the source. */
function found(catalogs: Record<string, Record<string, unknown>>, source = EN) {
	const shape = pivotShape(catalogs, 'missing');
	if (shape.kind !== 'table') throw new Error('not a table');
	const wrong = wrongPlaceholders(
		shape.rows,
		shape.columns.slice(1),
		source,
		(key) => shape.segments!.get(String(key))!
	);
	return [...wrong].flatMap(([key, cells]) =>
		[...cells].map(
			([c, w]) =>
				`${key} ${c}: ${wrongPlaceholdersText(w, 'English').replaceAll('\n', ' | ')}`
		)
	);
}
/** Finds what is wrong with one translation of one ICU message, among others that make the catalog ICU. */
const problems = (en: string, cs: string) =>
	found({
		en: { it: en, icu: '{n, plural, other {#}}' },
		cs: { it: cs, icu: '{n, plural, other {#}}' }
	}).map((s) => s.replace('it cs: ', ''));

describe('a translation’s placeholders', () => {
	it('are wrong where one is unknown, missing or misspelled', () => {
		expect(problems('{count} orders', '{cout} objednávek')).toEqual([
			'English has no {cout}. Did you mean {count}?'
		]);
		expect(problems('Hi {name}', 'Ahoj')).toEqual([
			'{name} is missing, English has it.'
		]);
		expect(problems('Hi', 'Ahoj {customer}')).toEqual([
			'English has no {customer}.'
		]);
		expect(problems('{a} {total}', '{total} {elsewhere}')).toEqual([
			'English has no {elsewhere}. | {a} is missing, English has it.'
		]);
	});

	it('are wrong where one is used as another kind of value', () => {
		expect(
			problems(
				'{n, plural, one {a} other {b}}',
				'{n, select, one {a} other {b}}'
			)
		).toEqual(['Written as {n, select}, English has {n, plural}.']);
		expect(problems('{n}', '{n, number}')).toEqual([
			'Written as {n, number}, English has {n}.'
		]);
		expect(problems('{d, date, short}', '{d, time, short}')).toEqual([
			'Written as {d, time}, English has {d, date}.'
		]);
	});

	it('are wrong where a select leaves the source’s values', () => {
		expect(
			problems(
				'{who, select, her {a} him {b} other {c}}',
				'{who, select, her {a} jeho {b} other {c}}'
			)
		).toEqual([
			"{who} has no branch for him, English does. {who} has a branch for jeho, English doesn't."
		]);
	});

	it('are wrong where a tag is missing or unknown', () => {
		expect(problems('See <docs>this</docs>', 'Viz <doc>tohle</doc>')).toEqual([
			'English has no <doc>. Did you mean <docs>?'
		]);
		expect(problems('See <link>this</link><br>', 'Viz tohle<br/>')).toEqual([
			'<link> is missing, English has it.'
		]);
		expect(problems('I <3 you, 1 < 2', 'Miluju tě')).toEqual([]);
	});

	it('are no matter where a tag only dresses the text, or is words in angle brackets', () => {
		const catalog = (en: string, cs: string) =>
			found({ en: { a: en, b: '{n}' }, cs: { a: cs, b: '{n}' } });
		expect(catalog('Now', '<strong>Teď</strong><br>')).toEqual([]);
		expect(catalog('<b>Tip:</b> wait', 'Tip: čekejte')).toEqual([]);
		expect(catalog('<empty text>', '<prázdný text>')).toEqual([]);
		expect(catalog('<space>', '<leer>')).toEqual([]);
		// A link is more than looks.
		expect(catalog('Text. <a>More</a>', 'Text.')).toEqual([
			'a cs: <a> is missing, English has it.'
		]);
		// An ICU library asks the code what `<b>` is, and has no answer.
		expect(problems('Now', '<b>Teď</b>')).toEqual(['English has no <b>.']);
	});

	it('are wrong where the message can’t be read', () => {
		expect(problems('{count} orders', '{count objednávek')).toEqual([
			"Can't be read as a message past “{count”."
		]);
		expect(
			problems('{n, plural, one {a} other {b}}', '{n, plural, one {a}}')
		).toEqual([
			"Can't be read as a message: a plural or select has no “other” branch."
		]);
	});

	it('may come in another order, in other plural forms and other words', () => {
		expect(problems('{a} of {b}', '{b}: {a}')).toEqual([]);
		expect(
			problems(
				'{n, plural, one {# order} other {# orders}}',
				'{n, plural, one {# objednávka} few {# objednávky} many {# objednávky} other {# objednávek}}'
			)
		).toEqual([]);
		// A plural of a number the source shows as it is, and the number alone in a language without plurals.
		expect(problems('Orders: {n}', '{n, plural, other {#}}')).toEqual([]);
		expect(problems('Orders: {n, number}', '{n, plural, other {#}}')).toEqual(
			[]
		);
		expect(
			problems('{n, plural, one {# order} other {# orders}}', '注文 {n} 件')
		).toEqual([]);
	});

	it('may leave out what only some branches of the source hold', () => {
		const source =
			'{n, plural, one {the order of {day}} other {{n} orders by {who}}}';
		expect(problems(source, '{n, plural, other {{n} od {who}}}')).toEqual([]);
		// In every branch, though, it always shows.
		expect(
			problems(
				'{n, plural, one {{who} came} other {{who} came}}',
				'{n, plural, other {přišli}}'
			)
		).toEqual(['{who} is missing, English has it.']);
	});

	it('say the source may be wrong where every translation differs alike', () => {
		expect(
			found({
				en: { a: '{cuont} left', b: '{n}' },
				cs: { a: 'zbývá {count}', b: '{n}' },
				sk: { a: 'zostáva {count}', b: '{m}' }
			})
		).toEqual([
			'a cs: English has no {count}. Did you mean {cuont}? | All the translations differ in the same way: English may be wrong, or newer than they are.',
			'a sk: English has no {count}. Did you mean {cuont}? | All the translations differ in the same way: English may be wrong, or newer than they are.',
			'b sk: English has no {m}. Did you mean {n}?'
		]);
	});

	it('leave alone what is missing, blank or no text', () => {
		expect(
			found({
				en: { a: '{n}', b: '{n}', c: '{n}', d: 5 },
				cs: { b: '', c: ['x'], d: '{n}', e: '{n}' }
			})
		).toEqual([]);
	});
});

describe('the ways a catalog writes placeholders', () => {
	it('one catalog has one, or none that is clear', () => {
		expect(catalogStyle(['Hi {name}', 'Bye'])).toBe('braces');
		expect(catalogStyle(['Hi {name}', '{n, plural, other {#}}'])).toBe('icu');
		// The brace a branch closes with makes no {{n}}.
		expect(catalogStyle(['{n, plural, other {{n}}}'])).toBe('icu');
		expect(catalogStyle(['Hi {{name}}', '$t(common.bye)'])).toBe('double');
		expect(catalogStyle(['Hi %{name}'])).toBe('percent');
		expect(catalogStyle(['Hi %s', '%1$s of %2$d'])).toBe('printf');
		expect(catalogStyle(['50 % off', '100%', 'Save'])).toBe('none');
		expect(catalogStyle(['Hi %s', 'Hi {name}'])).toBeUndefined();
		expect(catalogStyle(['{0:N2} of {1:N2}', '{name!r}'])).toBeUndefined();
	});

	it('i18next’s {{name}} and $t(key)', () => {
		expect(
			found({
				en: { a: 'Hi {{ name }}', b: '$t(ok) {{x, number}}', c: '{{n}}' },
				cs: { a: 'Ahoj {{nam}}', b: '{{x, number}}', c: '{{n}' }
			})
		).toEqual([
			'a cs: English has no {{nam}}. Did you mean {{name}}?',
			'b cs: $t(ok) is missing, English has it.',
			"c cs: Can't be read as a message past “{{n}”."
		]);
	});

	it('Rails’ %{name}, printf’s %s by place', () => {
		expect(found({ en: { a: '%{name}' }, cs: { a: '%{jmeno}' } })).toEqual([
			'a cs: English has no %{jmeno}. | %{name} is missing, English has it.'
		]);
		expect(
			found({
				en: { a: '%s of %d', b: '%s of %d', c: '100%% of %s' },
				cs: { a: '%2$d z %1$s', b: '%d z %s', c: '100%% z' }
			})
		).toEqual([
			'b cs: Written as %d, English has %s. | Written as %s, English has %d.',
			'c cs: %s is missing, English has it.'
		]);
	});

	it('Go’s %[1]s are printf’s by place, and one without its letter is wrong', () => {
		expect(
			found({
				en: { a: '%s of %s', b: '%[1]d in %[2]s', c: '%[1]s left' },
				ja: { a: '%[2]s の %[1]s', b: '%d %s', c: '%[1] 残り' }
			})
		).toEqual(['c ja: %[1]s is missing, English has it.']);
	});

	it('Python’s %(name)s', () => {
		expect(catalogStyle(['Hi %(name)s', '%(n)d left'])).toBe('named');
		expect(
			found({
				en: { a: '%(user)s left', b: '%(count)s of %(all)s' },
				fr: { a: '%(usr)s est parti', b: '%(all)s : %(count)s' }
			})
		).toEqual(['a fr: English has no %(usr)s. Did you mean %(user)s?']);
	});

	it('vue-i18n’s {’{’} is a brace shown, not one left open', () => {
		expect(
			found({
				en: { a: "Write {'{'}{'{'}key{'}'}{'}'} for {name}", b: '{n}' },
				de: { a: "{'{'}{'{'}key{'}'}{'}'} für {name}", b: '{n' }
			})
		).toEqual(["b de: Can't be read as a message past “{n”."]);
	});

	it('a browser extension’s $NAME$ is not read, so such a catalog is left alone', () => {
		expect(catalogStyle(['Hi $NAME$', '$COUNT$ left', '{0}'])).toBeUndefined();
	});

	it('an apostrophe quotes in ICU, and is one where names in braces are all there is', () => {
		expect(found({ en: { a: 'the {name}' }, fr: { a: "l'{name}" } })).toEqual(
			[]
		);
		expect(problems('the {name}', "l'{name}")).toEqual([
			'{name} is missing, English has it.'
		]);
	});

	it('plural forms with keys of their own are held to all of the source’s forms', () => {
		expect(
			found({
				en: { item_one: 'One item', item_other: '{{count}} items of {{who}}' },
				cs: {
					item_one: '{{count}} položka',
					item_few: '{{count}} položky, {{who}}',
					item_other: '{{cout}} položek'
				}
			})
		).toEqual([
			'item_other cs: English has no {{cout}}. Did you mean {{count}}?'
		]);
		expect(
			found({
				en: { items: { one: 'an item', other: '%{count} items' } },
				cs: {
					items: { one: '%{count} věc', few: '%{count} věci', other: '%{x}' }
				}
			})
		).toEqual(['items.other cs: English has no %{x}.']);
	});

	it('a form for none, one or two may be words alone, i18next’s older base key among them', () => {
		expect(
			found({
				en: { tags: { one: '%{who}: a tag', other: '%{who}: %{count} tags' } },
				ar: { tags: { zero: 'لا وسوم', two: 'وسمان', few: '%{count} وسوم' } }
			})
		).toEqual(['tags.few ar: %{who} is missing, English has it.']);
		expect(
			found({
				en: {
					team: 'Moving {{count}} team',
					team_plural: 'Moving {{count}} teams'
				},
				ar: { team: 'نقل فريق واحد', team_plural: 'نقل {{cout}} فرق' }
			})
		).toEqual([
			'team_plural ar: English has no {{cout}}. Did you mean {{count}}?'
		]);
	});

	it('a form that writes an ICU plural where the library reads none is wrong', () => {
		// Enough in i18next's style that one message of another doesn't make it unclear.
		const others = Object.fromEntries(
			Array.from({ length: 10 }, (_, i) => [`k${i}`, '{{x}}'])
		);
		expect(
			found({
				en: { ...others, t: '{{count}} team', t_plural: '{{count}} teams' },
				fr: {
					t: '{count, plural, one {# équipe} other {# équipes}}',
					t_plural: '{{count}} équipes'
				}
			})
		).toEqual(['t fr: {{count}} is missing, English has it.']);
	});

	it('a count several languages know by another name is that count, one alone a mistake', () => {
		expect(
			found({
				en: { views: { one: 'once', other: '%{count} times' } },
				fr: { views: { other: '%{number} fois' } },
				pl: { views: { few: '%{number} razy', other: '%{number} razy' } },
				cs: { views: { other: '%{pocet}krát' } }
			})
		).toEqual(['views.other cs: English has no %{pocet}.']);
	});

	it('mixed ways say nothing', () => {
		expect(
			found({ en: { a: '%s', b: '{x}' }, cs: { a: 'nic', b: '{y}' } })
		).toEqual([]);
	});
});

describe('the source language', () => {
	const shape = pivotShape(
		{ cs: { a: 'x' }, en: { a: 'x', b: 'y' }, sk: { a: 'x', b: 'y' } },
		'missing'
	);
	if (shape.kind !== 'table') throw new Error('not a table');
	const columns = shape.columns.slice(1);
	/** Finds the source among languages holding the keys their text lists. */
	const sourceAmong = (held: Record<string, string>) => {
		const s = pivotShape(
			Object.fromEntries(
				Object.entries(held).map(([c, keys]) => [
					c,
					Object.fromEntries(keys.split(' ').map((k) => [k, 'x']))
				])
			),
			'missing'
		);
		if (s.kind !== 'table') throw new Error('not a table');
		return sourceOf(s.rows, s.columns.slice(1), undefined);
	};
	it('is English though others hold more: extra plural forms, texts it dropped, a tie', () => {
		expect(
			sourceAmong({
				ar: 'a n_zero n_one n_two n_few n_many n_other',
				en: 'a n_one n_other'
			})
		).toBe('en');
		expect(sourceAmong({ cs: 'a b', de: 'a b', 'en-US': 'a b' })).toBe('en-US');
		const twenty = 'a b c d e f g h i j k l m n o p q r s';
		expect(sourceAmong({ de: `${twenty} old`, en_GB: twenty })).toBe('en_GB');
	});
	it('is the most complete where English is a translation far behind, or absent', () => {
		expect(sourceAmong({ cs: 'a b', de: 'a b c d', en: 'a b' })).toBe('de');
		expect(sourceAmong({ cs: 'a b', de: 'a b c', fr: 'a b c' })).toBe('de');
	});
	it('is the one named', () => {
		expect(sourceOf(shape.rows, columns, undefined)).toBe('en');
		expect(sourceOf(shape.rows, columns, columnKey('sk'))).toBe('sk');
		expect(sourceOf(shape.rows, columns, columnKey('de'))).toBe('en');
	});
});

it('a value that compares translations lists what they lack and get wrong; no other value does', () => {
	const catalogs = {
		en: { a: { b: '{count} left' }, c: 'Save' },
		cs: { a: { b: 'zbývá {cout}' } }
	};
	expect(translationsFound(catalogs)).toEqual({
		source: 'en',
		languages: [
			{ language: 'en', missing: 0, wrong: 0 },
			{ language: 'cs', missing: 1, wrong: 1 }
		],
		wrong: [
			{
				key: 'a.b',
				language: 'cs',
				problems: ['en has no {cout}. Did you mean {count}?']
			}
		]
	});
	expect(
		translationsFound(catalogs, { sourceLanguage: columnKey('cs') })!.wrong
	).toHaveLength(1);
	expect(
		translationsFound({ dev: catalogs.en, prod: catalogs.cs })
	).toBeUndefined();
	expect(translationsFound([1, 2])).toBeUndefined();
});

it('our own catalogs have none', () => {
	const files = import.meta.glob<Record<string, string>>(
		'../../../*/src/i18n/{en,cs,sk,uk}.json',
		{ eager: true, import: 'default' }
	);
	const packages = new Map<string, Record<string, Record<string, string>>>();
	for (const [file, messages] of Object.entries(files)) {
		const [, dir, language] = /^(.*)\/(\w+)\.json$/.exec(file)!;
		packages.set(dir, { ...packages.get(dir), [language]: messages });
	}
	expect(packages.size).toBeGreaterThan(3);
	expect([...packages.values()].flatMap((c) => found(c))).toEqual([]);
});
