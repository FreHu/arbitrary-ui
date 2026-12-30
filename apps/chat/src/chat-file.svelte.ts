// Holds the file a chat shows and the changes made to it here. They are saved together, when the reader says so: a
// chat app may ask about each save, or take seconds to check it.
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { rangeAfter } from '@arbitrary-ui/core/infer/text-shift';
import type { TextChange } from '@arbitrary-ui/viewer/types';
import { described } from './described';
import { applied, editsBetween, moved, valuesIn } from './draft';
import {
	partUri,
	READ_TOOL,
	WRITE_TOOL,
	type Edit,
	type FirstPart,
	type PartAnswer,
	type PartAsked,
	type Refusal,
	type Save,
	type SaveAnswer
} from './protocol';

/** Holds what of the chat app reading and saving needs. */
export interface FileHost {
	callTool<T>(name: string, args: object): Promise<T>;
	readResource<T>(uri: string): Promise<T>;
	tellAgent(text: string): void;
}

/** Holds a file as the server read it: its text, where it can be changed, else its bytes. */
export interface ShownFile extends Omit<FirstPart, 'chunk' | 'parts'> {
	content: string | Uint8Array<ArrayBuffer>;
}

/** Says what went wrong, for the page to word: a refusal of the server's, or one of these. */
export type Trouble =
	| { kind: Refusal }
	/** The chat app stopped waiting for the reader's answer, which still counts once given. */
	| { kind: 'late' }
	/** The file and the reader changed the same line. */
	| { kind: 'clash'; line: number }
	| { kind: 'notRead' | 'notSaved'; error: unknown };

/** Says why the text took no change, by the viewer's own words for it. */
export type NotTaken = 'stale' | 'saving';

class Refused extends Error {
	readonly refusal: Refusal;
	constructor(refusal: Refusal) {
		super(refusal);
		this.refusal = refusal;
	}
}
const accepted = <T extends object>(
	answer: T
): Exclude<T, { refused: Refusal }> => {
	if ('refused' in answer) throw new Refused(answer.refused as Refusal);
	return answer as Exclude<T, { refused: Refusal }>;
};

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Says how many parts are asked for at once: a chat app takes only so many requests. */
const AT_ONCE = 8;
/** Says how long (ms) between looks at a chat app that didn't answer, or a save not allowed yet. */
const LOOK_AGAIN = 2000;
/** Caps the changes the agent is told of. */
const TOLD = 30;

/** Unpacks a file's parts. */
async function unpacked(base64: string): Promise<Uint8Array<ArrayBuffer>> {
	const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
	const stream = new Blob([bytes])
		.stream()
		.pipeThrough(new DecompressionStream('gzip'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

export class ChatFile {
	/** Holds the file as it is on disk, as far as known here. */
	file = $state.raw<ShownFile>();
	/** Holds the text with the changes not saved yet; the file's own where there are none. */
	draft = $state('');
	saving = $state(false);
	/** Tells whether Edit is on. */
	editing = $state(false);
	/** Tells whether the viewer can change values of the file. */
	changeable = $state(false);
	trouble = $state.raw<Trouble>();
	/** Says what was done last, until the next change. */
	done = $state.raw<{ kind: 'saved'; count: number } | { kind: 'discarded' }>();
	/** Lists the changes not saved. */
	readonly edits = $derived.by(() => {
		const { file } = this;
		return typeof file?.content === 'string'
			? editsBetween(
					file.content,
					this.draft,
					valuesIn(file.name, file.content)
				)
			: [];
	});

	readonly #host: FileHost;
	/** Shows the file, with the draft as its text. */
	readonly #show: () => Promise<void>;
	#view = '';
	/**
	 * Tells whether the chat app lets the page read by itself. Where it doesn't, reading is a tool call, which it may
	 * ask the reader about: the page then reads only what it can't do without.
	 */
	#readsFreely = true;
	/**
	 * Holds the texts sent to be saved with no answer yet that they were. A chat app stops waiting for the reader's
	 * approval after some minutes, but approving later still saves.
	 */
	#sent: string[] = [];
	#watching = false;

	constructor(host: FileHost, show: () => Promise<void>) {
		this.#host = host;
		this.#show = show;
	}

	async #part(asked: Omit<PartAsked, 'view'>): Promise<PartAnswer> {
		const whole = { view: this.#view, ...asked };
		if (this.#readsFreely)
			try {
				return await this.#host.readResource<PartAnswer>(partUri(whole));
			} catch (e) {
				// Claude Desktop's words for a resource no tool names. Any other error is worth asking again.
				if (!/unavailable/i.test(messageOf(e))) throw e;
				this.#readsFreely = false;
			}
		return this.#host.callTool<PartAnswer>(READ_TOOL, whole);
	}

	/** Reads the file as it is now, from its first part on where that is at hand; undefined where it is still `have`. */
	async #read(
		have?: string,
		given?: FirstPart
	): Promise<ShownFile | undefined> {
		const first: Exclude<PartAnswer, { refused: Refusal }> =
			given ?? accepted(await this.#part({ part: 0, have }));
		if (first.parts === undefined) return undefined;
		const { parts, chunk, ...facts } = first;
		const chunks = [chunk];
		while (chunks.length < parts) {
			const from = chunks.length;
			const next = Array.from(
				{ length: Math.min(AT_ONCE, parts - from) },
				async (_, i) => {
					const answer = accepted(
						await this.#part({ part: from + i, of: facts.version })
					);
					return 'chunk' in answer ? answer.chunk : '';
				}
			);
			chunks.push(...(await Promise.all(next)));
		}
		const bytes = await unpacked(chunks.join(''));
		return {
			...facts,
			content: facts.writes ? new TextDecoder().decode(bytes) : bytes
		};
	}

	#take(file: ShownFile) {
		this.file = file;
		this.draft = typeof file.content === 'string' ? file.content : '';
	}

	/** Opens the file of `view`, asking again while the chat app can't reach the server: it stops an idle agent. */
	async open(view: string, given?: FirstPart) {
		this.#view = view;
		while (!this.file)
			try {
				const file = await this.#read(undefined, given);
				if (!file) return;
				this.#take(file);
				this.trouble = undefined;
			} catch (e) {
				if (e instanceof Refused) {
					this.trouble = { kind: e.refusal };
					return;
				}
				this.trouble = { kind: 'notRead', error: e };
				await wait(LOOK_AGAIN);
			}
		await this.#show();
	}

	/** Takes a change into the draft; says why it can't. */
	async change(c: TextChange): Promise<NotTaken | undefined> {
		if (this.saving) return 'saving';
		const at = rangeAfter(c, c.of, this.draft);
		if (!at) return 'stale';
		this.draft =
			this.draft.slice(0, at.start) + c.text + this.draft.slice(at.end);
		this.done = undefined;
		await this.#show();
		this.#host.tellAgent(
			this.edits.length
				? `The user changed ${this.file!.path} in the chat without saving yet: the file does not hold these changes.`
				: ''
		);
		return undefined;
	}

	/** Tells the agent what was saved: by line alone in a file with masks, as an added or removed item holds masked values too. */
	#tellSaved(edits: readonly Edit[]) {
		const { path, beside } = this.file!;
		const masks = [
			beside.auiText,
			beside.schema,
			...beside.folderAui.map((f) => f.text)
		].some((text) => text?.includes('"mask"'));
		const told = edits.slice(0, TOLD);
		const more = edits.length > TOLD ? `\nand ${edits.length - TOLD} more` : '';
		this.#host.tellAgent(
			masks
				? `The user edited ${path} in the chat and saved it. Changed lines: ${told.map((e) => e.line).join(', ')}${more}. The file has masked fields, so the values are not told.`
				: `The user edited ${path} in the chat and saved it:\n${described(told, 80, '\n')}${more}`
		);
	}

	/** Takes `now`, which holds what was sent, as the file; what the draft changed after that stays unsaved. */
	#saved(now: ShownFile) {
		const was = this.file!.content as string;
		const edits = editsBetween(
			was,
			now.content as string,
			valuesIn(now.name, was)
		);
		this.file = now;
		this.#sent = [];
		this.trouble = undefined;
		this.done = { kind: 'saved', count: edits.length };
		this.#tellSaved(edits);
	}

	/** Puts the draft onto the file as it is on disk now; false, leaving the draft as it was, where both changed the same line. */
	#rebase(now: ShownFile): boolean {
		if (typeof now.content !== 'string') {
			this.#take(now);
			return true;
		}
		if (this.#sent.includes(now.content)) {
			this.#saved(now);
			return true;
		}
		const was = this.file!.content as string;
		const m = moved(this.edits, was, now.content, valuesIn(now.name, was));
		if ('clash' in m) {
			this.trouble = { kind: 'clash', line: m.clash.line };
			return false;
		}
		this.file = now;
		this.draft = applied(now.content, m.edits);
		return true;
	}

	/** Saves the changes, all of them or none. */
	async save() {
		if (this.saving || !this.edits.length) return;
		this.saving = true;
		this.trouble = this.done = undefined;
		try {
			// Once more where the file changed since it was read.
			for (let tries = 0; tries < 2; tries++) {
				// Read first where that asks nothing: the reader is then asked only about edits that fit the file.
				const now =
					this.#readsFreely || tries
						? await this.#read(this.file!.version)
						: undefined;
				if (now) {
					if (!this.#rebase(now)) return;
					await this.#show();
				}
				const { edits, draft } = this;
				const file = this.file!;
				if (!edits.length) return;
				this.#sent.push(draft);
				const save: Save = {
					file: file.name,
					changes: described(edits),
					edits,
					of: file.version,
					view: this.#view
				};
				const answer = accepted(
					await this.#host.callTool<SaveAnswer>(WRITE_TOOL, save)
				);
				if (answer.written)
					return this.#saved({
						...file,
						version: answer.version,
						content: draft
					});
			}
		} catch (e) {
			if (e instanceof Refused) this.trouble = { kind: e.refusal };
			else if (/time[d-]? ?out/i.test(messageOf(e))) {
				this.trouble = { kind: 'late' };
				void this.#watch().catch(console.warn);
			} else this.trouble = { kind: 'notSaved', error: e };
		} finally {
			this.saving = false;
		}
	}

	/** Looks for a late approval until what was sent is saved or dropped. */
	async #watch() {
		if (this.#watching) return;
		this.#watching = true;
		while (this.#sent.length && this.#readsFreely) {
			await wait(LOOK_AGAIN);
			await this.refresh();
		}
		this.#watching = false;
	}

	/** Drops the changes and shows the file as it is on disk now. */
	async discard() {
		if (this.saving || !this.file) return;
		this.trouble = undefined;
		try {
			this.file = (await this.#read(this.file.version)) ?? this.file;
		} catch (e) {
			this.trouble =
				e instanceof Refused
					? { kind: e.refusal }
					: { kind: 'notRead', error: e };
			return;
		}
		this.#sent = [];
		this.#take(this.file);
		this.done = { kind: 'discarded' };
		await this.#show();
		this.#host.tellAgent('');
	}

	/** Takes in what the agent or an editor changed in the file, where looking asks the reader nothing. */
	async refresh() {
		if (this.saving || !this.file || !this.#readsFreely) return;
		const { version } = this.file;
		let now: ShownFile | undefined;
		try {
			const first = await this.#host.readResource<PartAnswer>(
				partUri({ view: this.#view, part: 0, have: version })
			);
			now =
				'parts' in first && first.parts !== undefined
					? await this.#read(undefined, first)
					: undefined;
		} catch (e) {
			if (/unavailable/i.test(messageOf(e))) this.#readsFreely = false;
			return;
		}
		// A save that began meanwhile reads for itself.
		if (!now || this.saving || this.file.version !== version) return;
		if (this.#rebase(now)) await this.#show();
	}
}
