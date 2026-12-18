import { describe, expect, it } from 'vitest';
import { generics, parseClasses, readMember } from './classes';
import { placeClasses } from './classes-layout';
import { fakeMeasure } from './diagram-testing';

const read = (body: string) => parseClasses(`classDiagram\n${body}`)!;
const relations = (body: string) =>
	read(body).relations.map(
		(r) =>
			`${r.from} ${r.start}${r.line === 'dotted' ? '..' : '--'}${r.end} ${r.to}`
	);

describe('class diagrams', () => {
	it('read classes with bodies, members after a colon, annotations and labels', () => {
		const d = read(
			[
				'class Animal {',
				'  <<interface>>',
				'  +String name',
				'  -List~int~ ids',
				'  +isMammal() bool',
				'  +mate()*',
				'  +count()$ int',
				'}',
				'Animal : +int age',
				'<<abstract>> Shape',
				'class Square~Shape~',
				'class Duck["Mallard duck"]',
				'class Empty {}'
			].join('\n')
		);
		const [animal, shape, square, duck, empty] = d.classes;
		expect(animal).toMatchObject({
			id: 'Animal',
			label: 'Animal',
			annotations: ['interface'],
			attributes: [
				{ text: '+String name' },
				{ text: '-List<int> ids' },
				{ text: '+int age' }
			],
			methods: [
				{ text: '+isMammal() : bool' },
				{ text: '+mate()', abstract: true },
				{ text: '+count() : int', static: true }
			]
		});
		expect(shape.annotations).toEqual(['abstract']);
		expect(square.label).toBe('Square<Shape>');
		// A body on the class's line, and an annotation before the brace.
		const one = read(
			'class IClock { <<interface>> }\nclass Shape2 <<abstract>>\nclass Point { +int x; +int y }'
		).classes;
		expect(one.map((c) => [c.id, c.annotations, c.attributes.length])).toEqual([
			['IClock', ['interface'], 0],
			['Shape2', ['abstract'], 0],
			['Point', [], 2]
		]);
		expect(duck.label).toBe('Mallard duck');
		expect(empty.attributes).toEqual([]);
	});

	it('read members: the classifier at the end, generics nested', () => {
		expect(readMember('+someStaticMethod() String$')).toEqual({
			member: { text: '+someStaticMethod() : String', static: true },
			method: true
		});
		expect(readMember('String someField$').member).toEqual({
			text: 'String someField',
			static: true
		});
		expect(generics('List~List~int~~ nested')).toBe('List<List<int>> nested');
		expect(generics('Map~K, V~ map')).toBe('Map<K, V> map');
	});

	it('read each kind of relation, both ways and two-way', () => {
		expect(
			relations(
				[
					'A <|-- B',
					'C *-- D',
					'E o-- F',
					'G --> H',
					'I -- J',
					'K ..> L',
					'M ..|> N',
					'O .. P',
					'Q <|--|> R',
					'S --* T',
					'U --o V'
				].join('\n')
			)
		).toEqual([
			'A triangle--none B',
			'C diamond--none D',
			'E diamond-open--none F',
			'G none--arrow H',
			'I none--none J',
			'K none..arrow L',
			'M none..triangle N',
			'O none..none P',
			'Q triangle--triangle R',
			'S none--diamond T',
			'U none--diamond-open V'
		]);
	});

	it('read cardinalities and labels', () => {
		expect(
			read('Customer "1" --> "*" Ticket : buys\nOrder "1" *-- "many" Line')
				.relations
		).toEqual([
			{
				from: 'Customer',
				to: 'Ticket',
				line: 'solid',
				start: 'none',
				end: 'arrow',
				label: 'buys',
				fromCount: '1',
				toCount: '*'
			},
			{
				from: 'Order',
				to: 'Line',
				line: 'solid',
				start: 'diamond',
				end: 'none',
				fromCount: '1',
				toCount: 'many'
			}
		]);
	});

	it('read namespaces, notes and the direction; leave styling out', () => {
		const d = read(
			[
				'direction RL',
				'namespace Shapes {',
				'  class Triangle',
				'  class Square',
				'}',
				'note "A note on everything"',
				'note for Square "Four sides\\nall equal"',
				'classDef warm fill:#f96',
				'style Square fill:#f9f',
				'cssClass "Square" warm',
				'click Square href "https://example.com"',
				'Triangle:::warm'
			].join('\n')
		);
		expect(d.direction).toBe('RL');
		expect(d.namespaces).toEqual([{ id: 'Shapes' }]);
		expect(d.classes.map((c) => `${c.id}@${c.namespace}`)).toEqual([
			'Triangle@Shapes',
			'Square@Shapes'
		]);
		expect(d.notes).toEqual([
			{ text: 'A note on everything' },
			{ text: 'Four sides\nall equal', for: 'Square' }
		]);
	});

	it('stay unread when a line is not one it reads, or a block is left open', () => {
		expect(parseClasses('classDiagram\n  A <|-- B\n  A ~~> B')).toBeUndefined();
		expect(parseClasses('classDiagram\n  class A {\n  +x')).toBeUndefined();
		expect(
			parseClasses('classDiagram\n  namespace N {\n  class A')
		).toBeUndefined();
		expect(parseClasses('classDiagram\n  bar ()-- foo')).toBeUndefined();
		expect(parseClasses('flowchart LR\n  A --> B')).toBeUndefined();
		expect(parseClasses('classDiagram')).toBeUndefined();
	});
});

describe('class diagram layout', () => {
	it('size each box to its longest line, its compartments one under the other', () => {
		const placed = placeClasses(
			read(
				'class Order {\n  +String number\n  +ship() bool\n}\nOrder "1" *-- "many" Line\nnote for Order "Paid"'
			),
			fakeMeasure
		);
		const order = placed.classes[0];
		expect(order.width).toBe('+ship() : bool'.length * 7 + 24);
		expect(order.header.map((h) => h.lines)).toEqual([['Order']]);
		expect(order.rows.map((r) => r.lines[0])).toEqual([
			'+String number',
			'+ship() : bool'
		]);
		const [first, second] = order.dividers;
		expect(order.header[0].y).toBeLessThan(first);
		expect(order.rows[0].y).toBeGreaterThan(first);
		expect(order.rows[0].y).toBeLessThan(second);
		expect(order.rows[1].y).toBeGreaterThan(second);
		expect(order.height).toBeGreaterThan(order.rows[1].y);
		expect(placed.relations[0].counts.map((c) => c.text)).toEqual([
			'1',
			'many'
		]);
		expect(placed.notes).toHaveLength(1);
		expect(placed.noteLines).toHaveLength(1);
	});
});
