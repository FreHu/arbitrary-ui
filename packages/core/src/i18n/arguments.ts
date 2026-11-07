import { IntlMessageFormat } from 'intl-messageformat';

/** The names a message takes as arguments: `{n}`, `{count, plural, …}`, sorted. */
export function argumentsOf(message: string): string[] {
	const names = new Set<string>();
	const walk = (nodes: unknown[]) => {
		for (const n of nodes as {
			value?: unknown;
			type: number;
			options?: Record<string, { value: unknown[] }>;
			children?: unknown[];
		}[]) {
			// Literal (0) and pound (7) carry no name.
			if (n.type !== 0 && n.type !== 7 && typeof n.value === 'string')
				names.add(n.value);
			for (const o of Object.values(n.options ?? {})) walk(o.value);
			if (n.children) walk(n.children);
		}
	};
	walk(new IntlMessageFormat(message, 'en').getAst());
	return [...names].sort();
}

/**
 * `message-args.ts` for the source catalog: each key's arguments, which `Translate` takes, so a
 * call that leaves one out or misspells it doesn't compile. `npm run i18n` writes it.
 */
export function messageArgsModule(source: Record<string, string>): string {
	const lines = Object.keys(source)
		.sort()
		.map((key) => {
			const args = argumentsOf(source[key]);
			const type = args.length
				? `{ ${args.map((a) => `${a}: string | number`).join('; ')} }`
				: 'never';
			return `\t'${key}': ${type};`;
		});
	return `// Written by \`npm run i18n\` from en.yaml: each message's arguments, \`never\` for none.
export interface MessageArgs {
${lines.join('\n')}
}
`;
}
