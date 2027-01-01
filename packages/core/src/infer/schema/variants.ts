// Finds which form a value takes where its JSON Schema says `oneOf` several (a payment is a card, a bank
// transfer or PayPal): each such value with the branches it matches. Validation alone can't say
// it: a value that matches exactly one branch breaks nothing, so it leaves no error behind.
import type { Schema } from '@cfworker/json-schema';
import { isPlainObject } from '../guards';
import type { Path } from '../aui';
import { validatorFor } from './validate';
import { assignOwn } from '../record';

/** Describes one branch of a `oneOf`, as much as it says about itself. */
export interface Branch {
	title?: string;
	description?: string;
	/** Names a field this branch fixes to one value (`"type": { "const": "card" }`): what tells it apart. */
	tag?: { key: string; value: string };
	/** Names the definition it refers to: `#/$defs/BankTransfer` → `BankTransfer`. */
	ref?: string;
	/** Names the JSON type it requires, when one. */
	type?: string;
	/** Lists the fields it describes, in its order. */
	fields: string[];
}

/** Describes one `oneOf` in the schema, its branches without the `null` a nullable one adds. */
export interface Choice {
	branches: Branch[];
}

export interface VariantMatch {
	path: Path;
	/** Gives its index in `Variants.choices`. */
	choice: number;
	/** Lists the branches the value matches: one when it's valid, none or several when it isn't. */
	matched: number[];
}

export interface Variants {
	choices: Choice[];
	/** Lists them in document order, at most `max`. */
	matches: VariantMatch[];
}

/** Describes a live schema node, as the validator registered it: `$ref`s know their absolute target. */
type Node = Record<string, unknown> & { __absolute_ref__?: string };

/**
 * Tells whether every alternative is a named word, so none is a form to check a value against. No limit, unlike
 * the list that shows as chips (schema-walk.ts): hundreds of words tried as forms on every value make the check slow.
 */
const isListOfWords = (alt: unknown[]) =>
	alt.length > 0
	&& alt.every(
		(a) => isPlainObject(a) && 'const' in a && typeof a.const === 'string'
	);

const isNull = (a: unknown) => isPlainObject(a) && a.type === 'null';

/**
 * Finds the values in `value` that sit under a `oneOf` of `schema`, each with the branches it matches.
 * `files`: the parsed files its `$ref`s reach, by path from its folder (schemaFiles reads them).
 */
export function matchVariants(
	value: unknown,
	schema: unknown,
	files: Record<string, unknown> = {},
	max = 100_000
): Variants {
	const out: Variants = { choices: [], matches: [] };
	const checker = validatorFor(schema, files);
	if (!checker) return out;
	const { lookup } = checker;
	const target = (n: Node): unknown =>
		typeof n.$ref === 'string'
			? lookup[n.__absolute_ref__ ?? n.$ref]
			: undefined;

	/** Flattens a branch, its `$ref`s followed and `allOf` laid together, for what it says of itself. */
	const flat = (n: unknown, depth = 0): Node => {
		if (!isPlainObject(n) || depth > 16) return {};
		const node = n as Node;
		const base = target(node);
		const parts = Array.isArray(node.allOf) ? node.allOf : [];
		const merged: Node = { ...flat(base, depth + 1) };
		const props: Record<string, unknown> = {
			...(merged.properties as object)
		};
		for (const p of parts) {
			const f = flat(p, depth + 1);
			assignOwn(props, f.properties as object | undefined);
			for (const k of ['title', 'description', 'type'] as const)
				if (f[k] !== undefined && merged[k] === undefined) merged[k] = f[k];
		}
		assignOwn(props, node.properties as object | undefined);
		const { $ref, allOf, ...own } = node;
		void $ref;
		void allOf;
		return {
			...merged,
			...own,
			properties: props
		};
	};

	const describe = (n: unknown): Branch => {
		const f = flat(n);
		const props = f.properties as Record<string, unknown>;
		const b: Branch = { fields: Object.keys(props) };
		if (typeof f.title === 'string' && f.title.trim()) b.title = f.title.trim();
		if (typeof f.description === 'string' && f.description.trim())
			b.description = f.description.trim();
		if (typeof f.type === 'string') b.type = f.type;
		const ref = isPlainObject(n) ? n.$ref : undefined;
		if (typeof ref === 'string') {
			const name = ref.split(/[#/]/).filter(Boolean).at(-1);
			if (name)
				b.ref = decodeURIComponent(name).replace(/\.(schema\.)?json$/, '');
		}
		for (const [key, p] of Object.entries(props)) {
			const one = isPlainObject(p) ? fixedValue(flat(p)) : undefined;
			if (one !== undefined) {
				b.tag = { key, value: one };
				break;
			}
		}
		return b;
	};

	/** Decides whether `inst` matches `branch`, telling a wrong tag at a glance before validating. */
	const matches = (
		inst: unknown,
		branch: unknown,
		b: Branch,
		required: boolean
	) => {
		if (b.tag && isPlainObject(inst)) {
			if (Object.hasOwn(inst, b.tag.key)) {
				if (inst[b.tag.key] !== b.tag.value) return false;
			} else if (required) return false;
		}
		return checker.check(inst, branch as Schema, true).valid;
	};

	/** Keeps choices by the schema's own `oneOf` list: one choice however many values meet it. */
	const choices = new Map<unknown[], { index: number; required: boolean[] }>();
	const choiceOf = (alts: unknown[], real: unknown[]) => {
		let c = choices.get(alts);
		if (!c) {
			const branches = real.map(describe);
			c = {
				index: out.choices.push({ branches }) - 1,
				required: real.map((a, i) => {
					const req = flat(a).required;
					const tag = branches[i].tag;
					return !!tag && Array.isArray(req) && req.includes(tag.key);
				})
			};
			choices.set(alts, c);
		}
		return c;
	};

	/** `seen` holds the nodes this value has met, so a `$ref` back to one stops. */
	const walk = (n: unknown, inst: unknown, path: Path, seen: Set<unknown>) => {
		if (!isPlainObject(n) || seen.has(n) || out.matches.length >= max) return;
		if (path.length > 64) return;
		seen.add(n);
		const node = n as Node;
		const to = target(node);
		if (to !== undefined) walk(to, inst, path, seen);
		if (Array.isArray(node.allOf))
			for (const sub of node.allOf) walk(sub, inst, path, seen);
		for (const key of ['anyOf', 'oneOf'] as const) {
			const alts = node[key];
			if (!Array.isArray(alts) || isListOfWords(alts)) continue;
			const real = alts.filter((a) => !isNull(a));
			if (real.length === 1) walk(real[0], inst, path, seen);
			else if (key === 'oneOf' && real.length > 1 && inst !== null) {
				const c = choiceOf(alts, real);
				const { branches } = out.choices[c.index];
				let matched: number[];
				try {
					matched = real.flatMap((a, i) =>
						matches(inst, a, branches[i], c.required[i]) ? [i] : []
					);
				} catch {
					// A branch the validator can't run tells nothing.
					continue;
				}
				out.matches.push({
					path,
					choice: c.index,
					matched
				});
				if (matched.length === 1) walk(real[matched[0]], inst, path, seen);
			}
		}
		if (isPlainObject(inst)) {
			const props = isPlainObject(node.properties) ? node.properties : {};
			for (const [k, sub] of Object.entries(props))
				if (Object.hasOwn(inst, k)) walk(sub, inst[k], [...path, k], new Set());
			if (isPlainObject(node.additionalProperties))
				for (const k of Object.keys(inst))
					if (!Object.hasOwn(props, k))
						walk(node.additionalProperties, inst[k], [...path, k], new Set());
		} else if (Array.isArray(inst)) {
			// A tuple's items by position: `prefixItems`, or before 2020-12 an `items` list.
			const listed = Array.isArray(node.items) ? node.items : undefined;
			const tuple: unknown[] = Array.isArray(node.prefixItems)
				? node.prefixItems
				: (listed ?? []);
			const rest = listed ? undefined : node.items;
			inst.forEach((item, i) => {
				const sub = i < tuple.length ? tuple[i] : rest;
				if (sub !== undefined) walk(sub, item, [...path, i], new Set());
			});
		}
	};
	walk(checker.schema, value, [], new Set());
	return out;
}

/** Returns the one string a schema allows: its `const`, or an `enum` of one. */
function fixedValue(s: Record<string, unknown>): string | undefined {
	if (typeof s.const === 'string') return s.const;
	if (
		Array.isArray(s.enum)
		&& s.enum.length === 1
		&& typeof s.enum[0] === 'string'
	)
		return s.enum[0];
	return undefined;
}
