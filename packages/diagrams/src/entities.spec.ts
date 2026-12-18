import { describe, expect, it } from 'vitest';
import { parseEntities } from './entities';

describe('entity relationship diagrams', () => {
	it('read entities, their attributes with keys and comments, and relationships', () => {
		const diagram = parseEntities(
			[
				'erDiagram',
				'    CAR ||--o{ NAMED-DRIVER : allows',
				'    CAR {',
				'        string registrationNumber PK',
				'        string[] parts',
				'    }',
				'    PERSON ||--o{ NAMED-DRIVER : is',
				'    PERSON {',
				'        string driversLicense PK "The license #"',
				'        string(99) firstName "Only 99 characters are allowed"',
				'        decimal(10,2) balance',
				'        string phone UK',
				'        int *id',
				'    }',
				'    NAMED-DRIVER {',
				'        string carRegistrationNumber PK, FK',
				'        string driverLicence PK,FK',
				'    }',
				'    %% a comment',
				'    MANUFACTURER only one to zero or more CAR : makes'
			].join('\n')
		);
		expect(diagram?.direction).toBe('TB');
		expect(diagram?.entities.map((e) => e.id)).toEqual([
			'CAR',
			'NAMED-DRIVER',
			'PERSON',
			'MANUFACTURER'
		]);
		expect(diagram?.entities[2].attributes).toEqual([
			{
				type: 'string',
				name: 'driversLicense',
				keys: ['PK'],
				comment: 'The license #'
			},
			{
				type: 'string(99)',
				name: 'firstName',
				keys: [],
				comment: 'Only 99 characters are allowed'
			},
			{ type: 'decimal(10,2)', name: 'balance', keys: [] },
			{ type: 'string', name: 'phone', keys: ['UK'] },
			{ type: 'int', name: 'id', keys: ['PK'] }
		]);
		expect(diagram?.entities[1].attributes.map((a) => a.keys)).toEqual([
			['PK', 'FK'],
			['PK', 'FK']
		]);
		expect(diagram?.relationships).toEqual([
			{
				from: 'CAR',
				to: 'NAMED-DRIVER',
				fromEnd: 'exactly-one',
				toEnd: 'zero-or-more',
				identifying: true,
				label: 'allows'
			},
			{
				from: 'PERSON',
				to: 'NAMED-DRIVER',
				fromEnd: 'exactly-one',
				toEnd: 'zero-or-more',
				identifying: true,
				label: 'is'
			},
			{
				from: 'MANUFACTURER',
				to: 'CAR',
				fromEnd: 'exactly-one',
				toEnd: 'zero-or-more',
				identifying: true,
				label: 'makes'
			}
		]);
	});

	it('read every cardinality, as symbols on either side and as words', () => {
		const ends = (line: string) => {
			const r = parseEntities(`erDiagram\n  ${line}`)?.relationships[0];
			return r && [r.fromEnd, r.toEnd, r.identifying];
		};
		expect(ends('A |o--o| B : x')).toEqual([
			'zero-or-one',
			'zero-or-one',
			true
		]);
		expect(ends('A }o..o{ B : x')).toEqual([
			'zero-or-more',
			'zero-or-more',
			false
		]);
		expect(ends('A }|--|{ B : x')).toEqual([
			'one-or-more',
			'one-or-more',
			true
		]);
		expect(ends('A||--o{B:x')).toEqual(['exactly-one', 'zero-or-more', true]);
		expect(ends('A o{--|| B : x')).toEqual([
			'zero-or-more',
			'exactly-one',
			true
		]);
		expect(ends('A 1 to 0+ B : x')).toEqual([
			'exactly-one',
			'zero-or-more',
			true
		]);
		expect(ends('A one or zero optionally to many(1) B : x')).toEqual([
			'zero-or-one',
			'one-or-more',
			false
		]);
		expect(ends('A zero or one to one or many B : x')).toEqual([
			'zero-or-one',
			'one-or-more',
			true
		]);
		expect(ends('A 1+ to zero or many B : x')).toEqual([
			'one-or-more',
			'zero-or-more',
			true
		]);
		expect(ends('A many(0) optionally to only one B : x')).toEqual([
			'zero-or-more',
			'exactly-one',
			false
		]);
	});

	it('read aliases, quoted names and labels, direction, and left styling out', () => {
		const diagram = parseEntities(
			[
				'erDiagram',
				'  direction LR',
				'  p[Person] {',
				'    string firstName',
				'  }',
				'  a["Customer Account"] { string email }',
				'  "Order Line":::big',
				'  p ||--o| a : "has an"',
				'  a ||--o{ "Order Line" : ""',
				'  s[Supplier] }|..|{ "Order Line" : ships',
				'  classDef big fill:#f9f',
				'  style p fill:#f00',
				'  class a big'
			].join('\n')
		);
		expect(diagram?.direction).toBe('LR');
		expect(
			diagram?.entities.map((e) => [e.id, e.label, e.attributes.length])
		).toEqual([
			['p', 'Person', 1],
			['a', 'Customer Account', 1],
			['Order Line', 'Order Line', 0],
			['s', 'Supplier', 0]
		]);
		expect(diagram?.relationships.map((r) => [r.to, r.label])).toEqual([
			['a', 'has an'],
			['Order Line', ''],
			['Order Line', 'ships']
		]);
	});

	it('leave a diagram it can’t read whole unread', () => {
		expect(parseEntities('erDiagram')).toBeUndefined();
		expect(parseEntities('erDiagram\n  A ||--o{ B')).toBeUndefined();
		expect(parseEntities('erDiagram\n  A ||-o{ B : x')).toBeUndefined();
		expect(parseEntities('erDiagram\n  A {\n    string\n  }')).toBeUndefined();
		expect(parseEntities('erDiagram\n  A {\n    string name')).toBeUndefined();
		expect(
			parseEntities('erDiagram\n  A {\n    string name PK,\n  }')
		).toBeUndefined();
		expect(
			parseEntities('erDiagram\n  subgraph S\n    A\n  end')
		).toBeUndefined();
		expect(parseEntities('erDiagrams\n  A')).toBeUndefined();
	});
});
