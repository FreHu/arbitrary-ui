import { expect, test } from 'vitest';
import { markdownHtml } from '@arbitrary-ui/core/infer/markdown';
import { markHidden } from '@arbitrary-ui/core/infer/hidden-chars';
import { markHiddenHtml } from './hidden-marks';

// What marking hidden characters adds to a markdown page, against turning its markdown into HTML:
// about 1 MB of markdown in English (the app's own examples), Czech, and Russian. Russian next to
// HTML's Latin tag names takes the word-by-word look-alike scan. Predicted: about 1 ms a MB in
// English; Russian the most, tens of ms a MB, still well under the markdown's own HTML.
//   npx vitest bench --run --silent=false packages/viewer/src/render/hidden-marks.bench.ts

const examples = Object.values(
	import.meta.glob<string>('../../../examples/src/**/*.md', {
		query: '?raw',
		import: 'default',
		eager: true
	})
).join('\n\n');

const repeatTo = (text: string, size: number) =>
	text.repeat(Math.ceil(size / text.length)).slice(0, size);

const CZECH = [
	'## Objednávky za září',
	'Žluťoučký kůň úpěl ďábelské ódy, zatímco **účetní** kontrolovala `faktura_2024.pdf` a [přehled](https://example.com).',
	'- první položka: 1 234 Kč\n- druhá položka: 5 678 Kč',
	'```json\n{ "zákazník": "Novák", "částka": 1234 }\n```'
].join('\n\n');

const RUSSIAN = [
	'## Заказы за сентябрь',
	'Бухгалтер проверила **все** счета, файл `счет_2024.pdf` и [отчёт](https://example.com) за прошлый месяц.',
	'- первая позиция: 1 234 ₽\n- вторая позиция: 5 678 ₽',
	'```json\n{ "клиент": "Иванов", "сумма": 1234 }\n```'
].join('\n\n');

const SIZE = 1_000_000;
const DOCS: Record<string, string> = {
	english: repeatTo(examples, SIZE),
	czech: repeatTo(`${CZECH}\n\n`, SIZE),
	russian: repeatTo(`${RUSSIAN}\n\n`, SIZE)
};

function median(run: () => void, rounds = 7): number {
	const times: number[] = [];
	for (let r = 0; r < rounds; r++) {
		const start = performance.now();
		run();
		times.push(performance.now() - start);
	}
	times.sort((a, b) => a - b);
	return times[rounds >> 1];
}

test('markHiddenHtml against markdownHtml, 1 MB of markdown', () => {
	for (const [name, md] of Object.entries(DOCS)) {
		let html = '';
		const compile = median(() => (html = markdownHtml(md)), 3);
		let marked = '';
		const mark = median(() => (marked = markHiddenHtml(html)));
		expect(marked.length).toBeGreaterThanOrEqual(html.length);
		const detect = median(() => markHidden(html));
		const found = (markHidden(html) ?? []).filter((r) => typeof r !== 'string');
		console.log(
			`${name} detect alone ${detect.toFixed(1)} ms, ${found.length} marks:`,
			[
				...new Set(
					found.map((m) =>
						'abbr' in m ? m.abbr : `${m.kind} ${'code' in m ? m.code : ''}`
					)
				)
			]
				.slice(0, 12)
				.join(', ')
		);
		console.log(
			`${name.padEnd(8)} markdown to HTML ${compile.toFixed(0).padStart(5)} ms, marking ${mark.toFixed(1).padStart(6)} ms (${((mark / compile) * 100).toFixed(1)}%)`
		);
	}
});
