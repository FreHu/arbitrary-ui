// Reads the file shown, and the files it names, from the server through the chat app.
import { base64ToBytes } from '@arbitrary-ui/core/infer/formats/base64';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import {
	filePartUri,
	linkUri,
	partUri,
	READ_TOOL,
	type FilePart,
	type FirstPart,
	type Linked,
	type NamedFilesAnswer,
	type PartAnswer,
	type PartAsked,
	type Refusal
} from './protocol';

/** Holds what of the chat app reading needs. */
export interface ReadingHost {
	callTool<T>(name: string, args: object): Promise<T>;
	readResource<T>(uri: string): Promise<T>;
}

export class Refused extends Error {
	readonly refusal: Refusal;
	constructor(refusal: Refusal) {
		super(refusal);
		this.refusal = refusal;
	}
}

/** Gives an answer that isn't a refusal, which it throws. */
export const accepted = <T extends object>(
	answer: T
): Exclude<T, { refused: string }> => {
	if ('refused' in answer) throw new Refused(answer.refused as Refusal);
	return answer as Exclude<T, { refused: string }>;
};

/** Unpacks what the server packed. */
export async function unpacked(
	base64: string
): Promise<Uint8Array<ArrayBuffer>> {
	const bytes = base64ToBytes(base64);
	const stream = new Blob([bytes])
		.stream()
		.pipeThrough(new DecompressionStream('gzip'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class Reader {
	/** Names the view the chat shows the file in. */
	view = '';
	/**
	 * Tells whether the chat app lets the page read by itself. Where it doesn't, reading is a tool call, which it may
	 * ask the reader about: the page then reads only what it can't do without, and all of it at once.
	 */
	freely = true;
	readonly #host: ReadingHost;

	constructor(host: ReadingHost) {
		this.#host = host;
	}

	/** Reads an address by itself; undefined where the chat app doesn't let it, from then on. */
	async #free<T>(uri: string): Promise<T | undefined> {
		if (!this.freely) return undefined;
		try {
			return await this.#host.readResource<T>(uri);
		} catch (e) {
			// Claude Desktop's words for a resource no tool names. Any other error is worth asking again.
			if (!/unavailable/i.test(messageOf(e))) throw e;
			this.freely = false;
			return undefined;
		}
	}

	/** Reads the first part of the file, or all of it where that is a tool call; undefined where it is still `have`. */
	async first(have?: string): Promise<FirstPart | undefined> {
		const asked: PartAsked = { view: this.view, part: 0, have };
		const answer = accepted(
			(await this.#free<PartAnswer>(partUri(asked)))
				?? (await this.#host.callTool<PartAnswer>(READ_TOOL, {
					...asked,
					whole: true
				}))
		);
		return answer.parts === undefined ? undefined : answer;
	}

	/** Reads the first part, where that asks the reader nothing. */
	async peek(have: string): Promise<FirstPart | undefined> {
		const uri = partUri({ view: this.view, part: 0, have });
		const answer = await this.#free<PartAnswer>(uri);
		return answer && 'parts' in answer && answer.parts !== undefined
			? answer
			: undefined;
	}

	/** Reads the parts after `first`, and gives all of them unpacked. */
	async rest({ parts, chunk, version }: FirstPart, view = this.view) {
		const more = Array.from({ length: parts - 1 }, async (_, i) => {
			const asked = { view, part: i + 1, of: version };
			const answer = accepted(
				(await this.#free<PartAnswer>(partUri(asked)))
					?? (await this.#host.callTool<PartAnswer>(READ_TOOL, asked))
			);
			return 'chunk' in answer ? answer.chunk : '';
		});
		return unpacked([chunk, ...(await Promise.all(more))].join(''));
	}

	/** Reads a file the document names; undefined where the chat app doesn't let the page read by itself. */
	async file(file: string): Promise<FilePart | undefined> {
		const at = { view: this.view, file };
		const first = await this.#free<FilePart>(filePartUri({ ...at, part: 0 }));
		if (!first || 'refused' in first) return first;
		const of = first.version;
		const more = await Promise.all(
			Array.from({ length: first.parts - 1 }, async (_, i) => {
				const answer = await this.#free<FilePart>(
					filePartUri({ ...at, part: i + 1, of })
				);
				return answer && accepted(answer).chunk;
			})
		);
		return { ...first, parts: 1, chunk: [first.chunk, ...more].join('') };
	}

	/** Opens the file a link in the document leads to, in a view of its own. */
	async link(href: string): Promise<Linked> {
		const { view } = this;
		return (
			(await this.#free<Linked>(linkUri(view, href)))
			?? this.#host.callTool<Linked>(READ_TOOL, { view, link: href })
		);
	}

	/** Reads several files the document names, with one tool call. */
	files(files: readonly string[]) {
		return this.#host.callTool<NamedFilesAnswer>(READ_TOOL, {
			view: this.view,
			files
		});
	}
}
