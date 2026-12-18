// Colors Mermaid: the layer every kind of diagram shares, not each kind's own statements.
import {
	enter,
	fallback,
	goto,
	keyword,
	leave,
	match,
	on,
	range,
	within,
	type GrammarState
} from '@twinkleplop/core';
import { define_grammar } from '@twinkleplop/core/compile';

const BREAK = ['\n', '\r'];
const SPACE = [' ', '\t'];
const DIGIT = range([['0', '9']]);
const WORD_START = range([
	['a', 'z'],
	['A', 'Z'],
	['_', '_']
]);
const WORD = range([
	['a', 'z'],
	['A', 'Z'],
	['0', '9'],
	['_', '_']
]);

/** Lists the words a diagram starts with, its kind; longer names before the ones they start with. */
const KINDS = [
	'stateDiagram-v2',
	'stateDiagram',
	'flowchart-elk',
	'flowchart',
	'graph',
	'sequenceDiagram',
	'classDiagram-v2',
	'classDiagram',
	'erDiagram',
	'journey',
	'gantt',
	'pie',
	'quadrantChart',
	'requirementDiagram',
	'gitGraph',
	'mindmap',
	'timeline',
	'zenuml',
	'sankey-beta',
	'sankey',
	'xychart-beta',
	'xychart',
	'block-beta',
	'block',
	'packet-beta',
	'packet',
	'kanban',
	'architecture-beta',
	'architecture',
	'radar-beta',
	'treemap-beta',
	'C4Context',
	'C4Container',
	'C4Component',
	'C4Dynamic',
	'C4Deployment'
];

/**
 * Lists the words a statement starts with, in any kind: colored only there, as a name (a branch
 * called `checkout`) or a mind map's free text may hold them further on. Words a statement may well
 * start with in text (`and`, `of`, `done`) are left out.
 */
const LEAD_WORDS = [
	'subgraph',
	'end',
	'direction',
	'participant',
	'actor',
	'loop',
	'alt',
	'else',
	'opt',
	'par',
	'critical',
	'break',
	'rect',
	'note',
	'Note',
	'activate',
	'deactivate',
	'autonumber',
	'box',
	'create',
	'destroy',
	'classDef',
	'class',
	'style',
	'linkStyle',
	'click',
	'callback',
	'state',
	'section',
	'title',
	'dateFormat',
	'axisFormat',
	'tickInterval',
	'excludes',
	'includes',
	'todayMarker',
	'weekday',
	'inclusiveEndDates',
	'topAxis',
	'commit',
	'branch',
	'checkout',
	'switch',
	'merge',
	'cherry-pick',
	'accTitle',
	'accDescr',
	'x-axis',
	'y-axis',
	'quadrant-1',
	'quadrant-2',
	'quadrant-3',
	'quadrant-4',
	'namespace',
	'requirement',
	'verifies'
];

/** Lists the words colored wherever they stand: directions, `as`, a requirement's relationships. */
const ANY_WORDS = [
	'TB',
	'TD',
	'BT',
	'RL',
	'LR',
	'as',
	'title',
	'showData',
	'satisfies',
	'traces',
	'derives',
	'refines',
	'verifies'
];

/** Lists how arrows and links start: two characters, so a hyphen or a dot in text stays plain. */
const ARROW_STARTS = [
	'--',
	'==',
	'-.',
	'..',
	'->',
	'<-',
	'<<',
	'<|',
	'~~',
	'-)',
	'-x'
];
/** Lists the characters an arrow goes on with once started. */
const ARROW = ['-', '=', '.', '>', '<', ')', '*'];
/** Lists the ends of an entity relationship's line: how many on each side. */
const CARDINALITIES = ['||', '|o', 'o|', '}|', '|{', '}o', 'o{'];

/** Starts the rest of a line: from a line's start, or after what took its first characters. */
const statement: GrammarState = {
	rules: [
		on(BREAK, goto('line')),
		within('%%{', '}%%', 'decorator'),
		match('%%', 'comment', goto('comment')),
		within('"', '"', 'string'),
		keyword(KINDS, undefined, 'type'),
		keyword(ANY_WORDS),
		match(CARDINALITIES, 'operator'),
		match(ARROW_STARTS, 'operator', enter('arrow')),
		match(':::', 'operator'),
		match(':', 'punctuation', goto('label_lead')),
		match('|', 'punctuation', enter('edge_label')),
		match('[', 'punctuation', enter('square')),
		match('(', 'punctuation', enter('round')),
		match(DIGIT, 'number', enter('number')),
		match(WORD_START, 'word', enter('word')),
		fallback()
	]
};

/** Builds a label between brackets: as a string, to its closing bracket or the line's end. */
const label = (close: string): GrammarState => ({
	rules: [
		on(BREAK, leave()),
		match(close, 'punctuation', leave()),
		fallback({ token: 'string' })
	]
});

/**
 * Builds the grammar for Mermaid: comments, directives, each kind's first word and statement words,
 * strings, labels in brackets and between bars, arrows, and the text after a colon (a message, a
 * description) as a string, a number leading it as a number (a pie slice's value).
 */
export function mermaidGrammar() {
	return define_grammar({
		name: 'mermaid',
		states: {
			line: {
				rules: [
					on(BREAK),
					on(SPACE),
					match('---', 'punctuation'),
					keyword(KINDS, goto('statement'), 'type'),
					keyword(LEAD_WORDS, goto('statement')),
					fallback(goto('statement'))
				]
			},
			statement,
			comment: {
				rules: [on(BREAK, goto('line')), fallback({ token: 'comment' })]
			},
			arrow: { rules: [match(ARROW, 'operator'), fallback(leave())] },
			word: { rules: [match(WORD, 'word'), fallback(leave())] },
			number: { rules: [match([DIGIT, '.'], 'number'), fallback(leave())] },
			square: label(']'),
			round: label(')'),
			edge_label: label('|'),
			label_lead: {
				rules: [
					on(BREAK, goto('line')),
					on(SPACE),
					match(DIGIT, 'number', goto('label_number')),
					fallback(goto('label_text'))
				]
			},
			label_number: {
				rules: [
					on(BREAK, goto('line')),
					match([DIGIT, '.'], 'number'),
					fallback(goto('label_text'))
				]
			},
			label_text: {
				rules: [on(BREAK, goto('line')), fallback({ token: 'string' })]
			}
		}
	});
}
