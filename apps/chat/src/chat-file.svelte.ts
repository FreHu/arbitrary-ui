// Holds the file a chat shows and the changes made to it here. They are saved together, when the reader says so: a
// chat app may ask about each save, or take seconds to check it.
import { auiReads } from '@arbitrary-ui/core/infer/aui';
import type { Renamed } from '@arbitrary-ui/core/infer/aui-rename';
import { messageOf } from '@arbitrary-ui/core/infer/guards';
import { changedText } from '@arbitrary-ui/core/infer/text-shift';
import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
import { masksOf } from '@arbitrary-ui/core/input/masked-file';
import { sidecarNames } from '@arbitrary-ui/core/input/sidecar';
import { besideShown } from '@arbitrary-ui/viewer/preview-page/doc-shown';
import type { LinkOpened } from '@arbitrary-ui/viewer/render/links';
import type { TextChange } from '@arbitrary-ui/viewer/types';
import { described, describedRenames, describedSave } from './described';
import { applied, editsBetween, moved, valuesIn } from './draft';
import { WHY } from './named-files.svelte.ts';
import {
	WRITE_TOOL,
	type Edit,
	type FirstPart,
	type Refusal,
	type Save,
	type SaveAnswer
} from './protocol';
import { accepted, Reader, Refused, type ReadingHost } from './reader';
import {
	followed,
	NamesGiven,
	type Made
} from '@arbitrary-ui/core/infer/waiting-renames';

/** Holds what of the chat app reading and saving needs. */
export interface FileHost extends ReadingHost {
	tellAgent(text: string): void;
}

/** Holds a file as the server read it: its text, where it can be changed, else its bytes. */
export interface ShownFile extends Omit<FirstPart, 'chunk' | 'parts'> {
	content: string | Uint8Array<ArrayBuffer>;
}

/** Holds a file the reader left by a link in it. */
export interface Left {
	view: string;
	file: ShownFile;
}

/** Says what went wrong, for the page to word: a refusal of the server's, or one of these. */
export type Trouble =
	| { kind: Refusal }
	/** The chat app stopped waiting for the reader's answer, which still counts once given. */
	| { kind: 'late' }
	/** The file and the reader changed the same line. */
	| { kind: 'clash'; line: number }
	/** The file, or its aui file, can't be written: neither is. */
	| { kind: 'locked'; name: string }
	| { kind: 'notRead' | 'notSaved'; error: unknown };

/** Says why the text took no change, by the viewer's own words for it. */
export type NotTaken = 'stale' | 'saving';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Says how long (ms) between looks at a chat app that didn't answer, or a save not allowed yet. */
const LOOK_AGAIN = 2000;
/** Caps the changes the agent is told of. */
const TOLD = 30;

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
	/** Lists the files left by links, for the way back: the last one left comes last. */
	left = $state.raw<readonly Left[]>([]);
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

	/** Remembers the names columns and blocks were given here: the draft says which it has. */
	#names = new NamesGiven();
	/** Counts the names given and saved, for what goes by them to be told anew. */
	#given = $state(0);
	/** Lists the renames the draft has and the aui file doesn't yet. */
	readonly #waiting = $derived.by(() => {
		void this.#given;
		const { file } = this;
		return file
			? this.#names.waitingIn(this.draft, file.name, file.beside.auiText)
			: [];
	});
	/** Holds what they make of the aui file, and those it has something for. */
	readonly #followed = $derived(
		followed(this.file?.beside.auiText, this.#waiting)
	);

	readonly #host: FileHost;
	/** Shows the file, with the draft as its text. */
	readonly #show: () => Promise<void>;
	readonly reader: Reader;
	/**
	 * Holds the texts sent to be saved with no answer yet that they were. A chat app stops waiting for the reader's
	 * approval after some minutes, but approving later still saves.
	 */
	#sent: string[] = [];
	#watching = false;

	constructor(host: FileHost, show: () => Promise<void>) {
		this.#host = host;
		this.reader = new Reader(host);
		this.#show = show;
	}

	/** Gives what lies beside the file, its aui file with the renames not saved yet. */
	get beside(): ShownFile['beside'] {
		return { ...this.file!.beside, auiText: this.#followed.text };
	}

	/** Reads the file as it is now, from its first part on where that is at hand; undefined where it is still `have`. */
	async #read(
		have?: string,
		given?: FirstPart
	): Promise<ShownFile | undefined> {
		const first = given ?? (await this.reader.first(have));
		return first && this.#whole(first);
	}

	/** Reads what of a file its first part leaves out. */
	async #whole(first: FirstPart, view?: string): Promise<ShownFile> {
		const bytes = await this.reader.rest(first, view);
		const { name, path, version, writes, beside } = first;
		return {
			name,
			path,
			version,
			writes,
			beside,
			content: writes ? new TextDecoder().decode(bytes) : bytes
		};
	}

	#take(file: ShownFile) {
		this.file = file;
		this.draft = typeof file.content === 'string' ? file.content : '';
		this.#names = new NamesGiven();
		this.#given++;
		this.#sent = [];
	}

	/** Opens the file of `view`, asking again while the chat app can't reach the server: it stops an idle agent. */
	async open(view: string, given?: FirstPart) {
		this.reader.view = view;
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
				// Asking again would ask the reader again.
				if (!this.reader.freely) return;
				await wait(LOOK_AGAIN);
			}
		await this.#show();
	}

	/** Shows another file in place of this one. */
	async #goTo({ view, file }: Left) {
		this.reader.view = view;
		this.trouble = this.done = undefined;
		this.#take(file);
		await this.#show();
		this.#host.tellAgent(
			`${this.#toldSaved}The user now sees ${file.path} in the chat.`
		);
	}

	/**
	 * Opens the file a link in this one leads to, in its place. Changes not saved keep this one open: they would be
	 * out of sight.
	 */
	async follow(href: string): Promise<LinkOpened> {
		const unsaved = () =>
			this.edits.length
				? { failed: true as const, reason: t('chat.linkUnsaved') }
				: undefined;
		const kept = unsaved();
		if (kept) return kept;
		const from = this.reader.view;
		try {
			const linked = await this.reader.link(href);
			if ('refused' in linked)
				return { failed: true, reason: t(WHY[linked.refused]) };
			if (!('view' in linked)) return linked;
			const file = await this.#whole(linked.first, linked.view);
			// The chat app may have asked the reader first, who went on meanwhile.
			if (from !== this.reader.view) return { opened: true };
			const changed = unsaved();
			if (changed) return changed;
			if (file.path === this.file!.path) return { opened: true };
			this.left = [...this.left, { view: from, file: this.file! }];
			await this.#goTo({ view: linked.view, file });
			return { opened: true };
		} catch (e) {
			return {
				failed: true,
				reason: e instanceof Refused ? t(WHY[e.refusal]) : messageOf(e)
			};
		}
	}

	/** Goes back to the file left last, as it was read, and looks for newer where that asks nothing. */
	async back() {
		const last = this.left.at(-1);
		if (!last || this.edits.length) return;
		this.left = this.left.slice(0, -1);
		await this.#goTo(last);
		await this.refresh();
	}

	/** Takes a change into the draft; says why it can't. */
	async change(c: TextChange): Promise<NotTaken | undefined> {
		if (this.saving) return 'saving';
		const draft = changedText(c, this.draft);
		if (draft === undefined) return 'stale';
		this.draft = draft;
		this.done = undefined;
		await this.#show();
		this.#host.tellAgent(
			this.edits.length
				? `The user changed ${this.file!.path} in the chat without saving yet: the file does not hold these changes.`
				: ''
		);
		return undefined;
	}

	/** Follows a column or a markdown block a change renamed: its options show under the new name, and are saved so. */
	async renamed(r: Renamed) {
		const { text } = this.#followed;
		this.#names.add(r);
		this.#given++;
		if (this.#followed.text !== text) await this.#show();
	}

	/** Holds what the agent was told of the last save: what it is told next takes its place. */
	#toldSaved = '';

	/** Says why the values of the file aren't for the agent; undefined where they are. */
	#whyNoValues(): string | undefined {
		const { name, beside } = this.file!;
		const auiTexts = [beside.auiText, ...beside.folderAui.map((f) => f.text)];
		if (!auiTexts.every((text) => auiReads(text ?? '')))
			return 'An aui file of it does not read, so its masks are not known';
		// A JSON Schema and the text's own comments set no masks.
		const { auiOptions } = besideShown(name, beside, uiLanguage()).doc;
		return masksOf(auiOptions) && 'The file has masked fields';
	}

	/**
	 * Tells the agent what was saved: by line alone where the file has masks or may have, as an added or removed
	 * item holds masked values too.
	 */
	#tellSaved(edits: readonly Edit[], renames: readonly Made[]) {
		const { name, path } = this.file!;
		const { aui } = sidecarNames(name);
		const why = this.#whyNoValues();
		const told = edits.slice(0, TOLD);
		const more = edits.length > TOLD ? `\nand ${edits.length - TOLD} more` : '';
		const text = why
			? `The user edited ${path} in the chat and saved it. Changed lines: ${told.map((e) => e.line).join(', ')}${more}. ${why}, so the values are not told.${renames.length ? ` What was renamed there is renamed in ${aui} beside it too.` : ''}`
			: `The user edited ${path} in the chat and saved it:\n${described(told, 80, '\n')}${more}${renames.length ? `\nRenamed in the aui file beside it too, ${describedRenames(aui, renames)}` : ''}`;
		this.#toldSaved = `${text}\n`;
		this.#host.tellAgent(text);
	}

	/** Takes `now`, which holds what was sent, as the file; what the draft changed after that stays unsaved. */
	#saved(now: ShownFile) {
		const { content, name, beside } = this.file!;
		const was = content as string;
		const text = now.content as string;
		const { auiText } = beside;
		const { renames: made } = followed(
			auiText,
			this.#names.waitingIn(text, name, auiText)
		);
		this.#names.savedIn(text, name, auiText);
		this.#given++;
		const edits = editsBetween(was, text, valuesIn(now.name, was));
		this.file = now;
		this.#sent = [];
		this.trouble = undefined;
		this.done = { kind: 'saved', count: edits.length };
		this.#tellSaved(edits, made);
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
		// Another program made the same changes: nothing is left to save.
		if (!m.edits.length) {
			this.#take(now);
			return true;
		}
		this.file = now;
		this.draft = applied(now.content, m.edits);
		return true;
	}

	/** Saves the changes, all of them or none, and what they rename in the aui file with them. */
	async save() {
		if (this.saving || !this.edits.length) return;
		this.saving = true;
		this.trouble = this.done = undefined;
		try {
			// Once more where the file or its aui file changed since it was read.
			for (let tries = 0; tries < 2; tries++) {
				// Read first where that asks nothing: the reader is then asked only about edits that fit the file.
				const now =
					this.reader.freely || tries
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
					changes: describedSave(
						edits,
						sidecarNames(file.name).aui,
						this.#followed.renames
					),
					edits,
					renames: this.#waiting,
					of: file.version,
					view: this.reader.view
				};
				const answer = accepted(
					await this.#host.callTool<SaveAnswer>(WRITE_TOOL, save)
				);
				if (answer.written) {
					const { version, auiText = file.beside.auiText } = answer;
					const beside = { ...file.beside, auiText };
					const now = { ...file, version, content: draft, beside };
					return this.#saved(now);
				}
				if (answer.cannot !== undefined) {
					this.trouble = { kind: 'locked', name: answer.cannot };
					return;
				}
				if (answer.aui) {
					const { text: auiText } = answer.aui;
					this.file = { ...file, beside: { ...file.beside, auiText } };
					await this.#show();
				}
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
		while (this.#sent.length && this.reader.freely) {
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
		this.#take(this.file);
		this.done = { kind: 'discarded' };
		await this.#show();
		this.#host.tellAgent('');
	}

	/** Takes in what the agent or an editor changed in the file, where looking asks the reader nothing. */
	async refresh() {
		if (this.saving || !this.file || !this.reader.freely) return;
		const { version } = this.file;
		let now: ShownFile | undefined;
		try {
			const first = await this.reader.peek(version);
			now = first && (await this.#read(undefined, first));
		} catch {
			// Looked again as the reader comes back.
			return;
		}
		// A save that began meanwhile reads for itself.
		if (!now || this.saving || this.file.version !== version) return;
		if (this.#rebase(now)) await this.#show();
	}
}
