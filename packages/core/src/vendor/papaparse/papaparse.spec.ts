import { describe, expect, it } from 'vitest';
import Papa, {
	type ParseConfig,
	type ParseError,
	type QuotedRow
} from './papaparse';
import cases from './upstream-cases.json';

/** Holds one of PapaParse's own test cases, as upstream-cases.json keeps them. */
interface UpstreamCase {
	description: string;
	input: string;
	config: ParseConfig<QuotedRow>;
	expected: {
		data: string[][];
		errors: Omit<ParseError, 'message'>[];
		meta?: Record<string, unknown>;
	};
}

/** Takes off what upstream's results hold and ours don't: `renamedHeaders` and `fields` of header mode. */
const ourMeta = (meta: Record<string, unknown> = {}) =>
	Object.fromEntries(
		Object.entries(meta).filter(
			([k]) => k !== 'renamedHeaders' && k !== 'fields'
		)
	);

describe.each([
	['the core parser', cases.core],
	['Papa.parse', cases.parse]
] as const)('PapaParse 5.7.2’s own cases for %s', (_, list) => {
	it.each((list as UpstreamCase[]).map((c) => [c.description, c] as const))(
		'%s',
		(_description, c) => {
			const actual = Papa.parse(c.input, { ...c.config });
			expect(actual.errors).toEqual(c.expected.errors);
			expect(actual.data.map((row) => [...row])).toEqual(c.expected.data);
			expect(actual.meta).toMatchObject(ourMeta(c.expected.meta));
		}
	);
});
