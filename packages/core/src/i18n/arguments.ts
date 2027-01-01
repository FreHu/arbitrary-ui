import { IntlMessageFormat } from 'intl-messageformat';

/**
 * Says what a message does with an argument: counts it (`plural`, `number`), picks a branch by it
 * (`select`, with its options other than `other`), or shows it as given.
 */
export type ArgumentKind =
	| { kind: 'text' }
	| { kind: 'number' }
	| { kind: 'select'; options: string[] };

interface Node {
	value?: unknown;
	type: number;
	options?: Record<string, { value: unknown[] }>;
	children?: unknown[];
}

// intl-messageformat's node types: literal 0, argument 1, number 2, date 3, time 4, select 5,
// plural 6, pound 7, tag 8.
const kindOf = (n: Node): ArgumentKind => {
	if (n.type === 2 || n.type === 6) return { kind: 'number' };
	if (n.type === 5)
		return {
			kind: 'select',
			options: Object.keys(n.options ?? {})
				.filter((o) => o !== 'other')
				.sort()
		};
	return { kind: 'text' };
};

/** Lists each argument a message takes, by name, sorted, with what the message does with it. */
export function argumentKinds(message: string): Record<string, ArgumentKind> {
	// A Map, as an argument may be named as what every object inherits (`{constructor}`).
	const kinds = new Map<string, ArgumentKind>();
	const walk = (nodes: unknown[]) => {
		for (const n of nodes as Node[]) {
			// Literal (0) and pound (7) carry no name.
			if (n.type !== 0 && n.type !== 7 && typeof n.value === 'string') {
				const k = kindOf(n);
				const before = kinds.get(n.value);
				// Chosen by twice (`{kind, select, …}` again later): any option either names. One
				// branch may set apart a single value its other text doesn't (`schema {saves}`).
				if (before?.kind === 'select' && k.kind === 'select')
					kinds.set(n.value, {
						kind: 'select',
						options: [...new Set([...before.options, ...k.options])].sort()
					});
				// A name used both as given and counted or chosen by: the stricter use.
				else if (!before || k.kind !== 'text') kinds.set(n.value, k);
			}
			for (const o of Object.values(n.options ?? {})) walk(o.value);
			if (n.children) walk(n.children);
		}
	};
	walk(new IntlMessageFormat(message, 'en').getAst());
	return Object.fromEntries([...kinds].sort(([a], [b]) => a.localeCompare(b)));
}

/** Lists the names a message takes as arguments: `{n}`, `{count, plural, …}`, sorted. */
export const argumentsOf = (message: string): string[] =>
	Object.keys(argumentKinds(message));

const typeOf = (k: ArgumentKind) => {
	if (k.kind === 'number') return 'number';
	if (k.kind === 'select') return k.options.map((o) => `'${o}'`).join(' | ');
	return 'string | number';
};

/**
 * Builds `message-args.ts` for the source catalog: each key's arguments, which `Translate` takes, so a
 * call that leaves one out, misspells it, gives a count as text or a select a value it doesn't
 * name doesn't compile. `npm run i18n` writes it.
 */
export function messageArgsModule(source: Record<string, string>): string {
	const lines = Object.keys(source)
		.sort()
		.map((key) => {
			const args = Object.entries(argumentKinds(source[key]));
			const type = args.length
				? `{ ${args.map(([a, k]) => `${a}: ${typeOf(k)}`).join('; ')} }`
				: 'never';
			return `\t'${key}': ${type};`;
		});
	return `// Written by \`npm run i18n\` from en.yaml: each message's arguments, \`never\` for none.
export interface MessageArgs {
${lines.join('\n')}
}
`;
}
