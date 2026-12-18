import { beforeAll, describe, expect, it } from 'vitest';
import { loadSyntax, syntaxLanguage, syntaxTokens } from './highlight';

// Twinkleplop loads on first use: the specs read what code colors as once it's here.
beforeAll(loadSyntax);

/** Lists the colored pieces of `code` as `kind text`, the plain ones left out. */
const pieces = (code: string) =>
	syntaxTokens(code, 'mermaid')!
		.filter((t) => t.kind && t.text.trim())
		.map((t) => `${t.kind} ${t.text.trim()}`);

describe('Mermaid colored', () => {
	it('in a flowchart: its kind, keywords, arrows, labels in brackets and on edges, comments', () => {
		expect(
			pieces(
				'%% the start\nflowchart LR\n  A[Start here] -->|yes| B(Done)\n  subgraph one\n    C{Ask?} -.-> D\n  end'
			)
		).toEqual([
			'comment %% the start',
			'type flowchart',
			'keyword LR',
			'string Start here',
			'operator -->',
			'string yes',
			'string Done',
			'keyword subgraph',
			'operator -.->',
			'keyword end'
		]);
	});

	it('in a sequence diagram: a message after its colon, as a string', () => {
		expect(
			pieces(
				'sequenceDiagram\n  participant A as Alice\n  A->>B: Hello 2 times\n  Note over A: thinks'
			)
		).toEqual([
			'type sequenceDiagram',
			'keyword participant',
			'keyword as',
			'operator ->>',
			'string Hello 2 times',
			'keyword Note',
			'string thinks'
		]);
	});

	it('in a pie, an ER diagram and a git graph: values as numbers, the ends of a relationship, words with a hyphen', () => {
		expect(pieces('pie title Pets\n  "Dogs" : 386')).toEqual([
			'type pie',
			'keyword title',
			'string "Dogs"',
			'number 386'
		]);
		expect(pieces('erDiagram\n  CUSTOMER ||--o{ ORDER : places')).toEqual([
			'type erDiagram',
			'operator ||--o{',
			'string places'
		]);
		expect(
			pieces('stateDiagram-v2\n  [*] --> s1\ngitGraph\n  cherry-pick id: "x"')
		).toEqual([
			'type stateDiagram-v2',
			'string *',
			'operator -->',
			'type gitGraph',
			'keyword cherry-pick',
			'string "x"'
		]);
	});

	it('colors a statement’s word where it starts the statement, not as a name further on', () => {
		expect(
			pieces(
				'gitGraph\n  checkout dev\nrequirementDiagram\n  element checkout {'
			)
		).toEqual(['type gitGraph', 'keyword checkout', 'type requirementDiagram']);
	});

	it('leaves a keyword inside a name, and a hyphen in text, plain', () => {
		expect(pieces('flowchart TD\n  Backend --> well-known')).toEqual([
			'type flowchart',
			'keyword TD',
			'operator -->'
		]);
	});

	it('reads a directive and front matter', () => {
		expect(
			pieces('---\ntitle: Orders\n---\n%%{init: {"theme": "dark"}}%%\ngraph TD')
		).toEqual([
			'keyword title',
			'string Orders',
			'function %%{init: {"theme": "dark"}}%%',
			'type graph',
			'keyword TD'
		]);
	});

	it('colors any text to its end, kept whole: line breaks of either kind, brackets and quotes never closed', () => {
		for (const code of [
			'',
			'\n',
			'\r\n\r\n',
			'graph TD\r\n  A[open',
			'A("x',
			'A -->|never',
			'%%{ never',
			'x : ',
			'-->',
			'::: :'
		])
			expect(
				syntaxTokens(code, 'mermaid')!
					.map((t) => t.text)
					.join('')
			).toBe(code);
	}, 5000);

	it('reads a fence named mermaid or mmd', () => {
		expect(syntaxLanguage('mermaid')).toBe('mermaid');
		expect(syntaxLanguage('mmd')).toBe('mermaid');
	});
});
