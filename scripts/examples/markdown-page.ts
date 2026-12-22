// Builds a markdown page from text and blocks of data, each block also a file of its own.

/** Holds one fenced block of a generated markdown page (`json`, `csv`), with the options for it. */
export interface MarkdownBlock {
	fence: string;
	text: string;
	/** Names the block on its fence (` ```csv #sales `), which its options reach it by: `$.blocks.sales`. */
	name?: string;
	auiOptions?: unknown;
	/** Holds options for a column of the block's table, by its key: `$.blocks.jobs[].duration`. */
	columns?: Record<string, unknown>;
	/** Holds options by a path inside the block: `$.cities[].profit` is `$.blocks.numbers.cities[].profit`. */
	paths?: Record<string, unknown>;
}

/** Holds a block of a markdown page as a file of its own (`blocks/<page>/<name>.<fence>`), with its options rooted at it. */
export interface BlockFile {
	text: string;
	auiOptions?: Record<string, unknown>;
	/** Writes the text as it is: Prettier takes the zeros off a number (`19.50`). List the file in .prettierignore too. */
	asBuilt?: true;
}

/**
 * Writes a markdown page from its text and its blocks, and the options that reach each block by the
 * name on its fence: `$.blocks.sales`, which editing the text around it can't move. Each block is
 * also a file of its own, `sales.csv` with `sales.aui.json` beside it, so a spec reads the data
 * by itself and the page with it inside.
 */
export function markdownPage(parts: (string | MarkdownBlock)[]) {
	let text = '';
	const auiOptions: Record<string, unknown> = {};
	const blocks: Record<string, BlockFile> = {};
	for (const part of parts) {
		if (typeof part === 'string') {
			text += `${part.trim()}\n\n`;
			continue;
		}
		if (!part.name)
			throw new Error('A block needs a name: its file is named by it');
		const file = `${part.name}.${part.fence}`;
		if (blocks[file]) throw new Error(`Two blocks named ${part.name}`);
		text += `\`\`\`${part.fence} #${part.name}\n${part.text.trim()}\n\`\`\`\n\n`;
		const own: Record<string, unknown> = {};
		if (part.auiOptions) {
			auiOptions[`$.blocks.${part.name}`] = part.auiOptions;
			own.$ = part.auiOptions;
		}
		for (const [key, fieldOptions] of Object.entries(part.columns ?? {})) {
			auiOptions[`$.blocks.${part.name}[].${key}`] = fieldOptions;
			own[`$[].${key}`] = fieldOptions;
		}
		for (const [path, fieldOptions] of Object.entries(part.paths ?? {})) {
			if (!path.startsWith('$.'))
				throw new Error(`${path}: a path starts at $.`);
			auiOptions[`$.blocks.${part.name}${path.slice(1)}`] = fieldOptions;
			own[path] = fieldOptions;
		}
		blocks[file] = {
			text: `${part.text.trim()}\n`,
			...(Object.keys(own).length && { auiOptions: own })
		};
	}
	return { text: `${text.trimEnd()}\n`, auiOptions, blocks };
}

export const json = (value: unknown, name?: string): MarkdownBlock => ({
	fence: 'json',
	text: JSON.stringify(value, null, 2),
	...(name && { name })
});
