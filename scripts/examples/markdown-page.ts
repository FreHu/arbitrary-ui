// Builds a markdown page from text and blocks of data, each block also a file of its own.

/** Holds one fenced block of a generated markdown page (`json`, `csv`), with the hints for it. */
export interface MarkdownBlock {
	fence: string;
	text: string;
	/** Names the block on its fence (` ```csv #sales `), which its hints reach it by: `$.blocks.sales`. */
	name?: string;
	hints?: unknown;
	/** Holds hints for a column of the block's table, by its key: `$.blocks.jobs[].duration`. */
	columns?: Record<string, unknown>;
	/** Holds hints by a path inside the block: `$.cities[].profit` is `$.blocks.numbers.cities[].profit`. */
	paths?: Record<string, unknown>;
}

/** Holds a block of a markdown page as a file of its own (`blocks/<page>/<name>.<fence>`), with its hints rooted at it. */
export interface BlockFile {
	text: string;
	hints?: Record<string, unknown>;
}

/**
 * Writes a markdown page from its text and its blocks, and the hints that reach each block by the
 * name on its fence: `$.blocks.sales`, which editing the text around it can't move. Each block is
 * also a file of its own, `sales.csv` with `sales.hints.json` beside it, so a spec reads the data
 * by itself and the page with it inside.
 */
export function markdownPage(parts: (string | MarkdownBlock)[]) {
	let text = '';
	const hints: Record<string, unknown> = {};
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
		if (part.hints) {
			hints[`$.blocks.${part.name}`] = part.hints;
			own.$ = part.hints;
		}
		for (const [key, hint] of Object.entries(part.columns ?? {})) {
			hints[`$.blocks.${part.name}[].${key}`] = hint;
			own[`$[].${key}`] = hint;
		}
		for (const [path, hint] of Object.entries(part.paths ?? {})) {
			if (!path.startsWith('$.'))
				throw new Error(`${path}: a path starts at $.`);
			hints[`$.blocks.${part.name}${path.slice(1)}`] = hint;
			own[path] = hint;
		}
		blocks[file] = {
			text: `${part.text.trim()}\n`,
			...(Object.keys(own).length && { hints: own })
		};
	}
	return { text: `${text.trimEnd()}\n`, hints, blocks };
}

export const json = (value: unknown, name?: string): MarkdownBlock => ({
	fence: 'json',
	text: JSON.stringify(value, null, 2),
	...(name && { name })
});
