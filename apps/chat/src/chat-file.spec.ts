import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChatFile, type FileHost } from './chat-file.svelte.ts';
import { describedSave } from './described';
import { packed } from './packed-testing';
import { followed } from '@arbitrary-ui/core/infer/waiting-renames';
import type {
	FirstPart,
	Linked,
	PartAnswer,
	Save,
	SaveAnswer
} from './protocol';

const TEXT = '[\n{"a": 1},\n{"a": 2}\n]';

/** Stands in for the server and the chat app before it. */
class FakeHost implements FileHost {
	text = TEXT;
	told: string[] = [];
	calls: string[] = [];
	/** Makes a call or a read fail, as the chat app does. */
	fails: { call?: string; read?: string } = {};
	auiText: string | undefined;
	folderAui: string | undefined;
	/** Refuses the links followed. */
	links: Linked | undefined;
	/** Holds a save the reader allows later. */
	later: Save | undefined;
	/** Names the file a save can't write. */
	locked: string | undefined;
	/** Holds what the reader was asked to allow. */
	asked: string[] = [];

	async #part(have: string | undefined): Promise<PartAnswer> {
		return have === this.text ? { same: true } : this.#first();
	}

	async #first(): Promise<FirstPart> {
		return {
			name: 'a.json',
			path: '/data/a.json',
			version: this.text,
			writes: true,
			beside: {
				auiText: this.auiText,
				schemaFiles: {},
				folderAui:
					this.folderAui === undefined
						? []
						: [{ path: 'aui.json', text: this.folderAui }]
			},
			parts: 1,
			chunk: await packed(this.text)
		};
	}

	write({ of, edits, changes, renames, every }: Save): SaveAnswer {
		this.asked.push(changes);
		if (of !== this.text) return { written: false };
		const aui = followed(this.auiText, { renames, every });
		if (changes !== describedSave(edits, 'a.aui.json', aui.renames))
			return {
				written: false,
				aui: { text: this.auiText }
			};
		if (this.locked) return { written: false, cannot: this.locked };
		this.auiText = aui.text;
		for (const e of edits.toReversed())
			this.text = this.text.slice(0, e.start) + e.now + this.text.slice(e.end);
		return {
			written: true,
			version: this.text,
			...(aui.renames.length && { auiText: aui.text })
		};
	}

	async callTool<T>(name: string, args: object): Promise<T> {
		this.calls.push(name);
		if (name === 'read_shown_file')
			return (await this.#part((args as { have?: string }).have)) as T;
		if (this.fails.call) {
			this.later = args as Save;
			throw new Error(this.fails.call);
		}
		return this.write(args as Save) as T;
	}

	async readResource<T>(uri: string): Promise<T> {
		if (this.fails.read) throw new Error(this.fails.read);
		if (uri.startsWith('ui://arbitrary-ui/link/')) {
			const first = { ...(await this.#first()), name: 'b.json' };
			first.path = '/data/b.json';
			return (this.links ?? { view: 'w', first }) as T;
		}
		const have = uri.split('/').slice(7).join('/');
		return (await this.#part(have === '-' ? undefined : have)) as T;
	}

	tellAgent(text: string) {
		this.told.push(text);
	}
}

let host: FakeHost;
let file: ChatFile;
const change = (was: string, text: string) => {
	const start = file.draft.indexOf(was);
	return file.change({
		start,
		end: start + was.length,
		text,
		was,
		of: file.draft
	});
};

beforeEach(() => {
	host = new FakeHost();
	file = new ChatFile(host, () => Promise.resolve());
});
afterEach(() => void vi.useRealTimers());

describe('ChatFile', () => {
	it('holds changes until they are saved, all with one call', async () => {
		await file.open('v');
		await change('1', '10');
		await change('2', '20');
		expect(host.text).toBe(TEXT);
		expect(file.edits).toHaveLength(2);
		await file.save();
		expect(host.text).toBe('[\n{"a": 10},\n{"a": 20}\n]');
		expect(host.calls).toEqual(['save_shown_file']);
		expect(file.done).toEqual({ kind: 'saved', count: 2 });
		expect(host.told.at(-1)).toContain('line 2: 1 → 10');
	});

	it('opens a link in its place, and goes back', async () => {
		await file.open('v');
		await change('1', '10');
		expect(await file.follow('b.json')).toMatchObject({ failed: true });
		expect(file.file!.name).toBe('a.json');
		await file.save();
		expect(await file.follow('b.json')).toEqual({ opened: true });
		expect([file.file!.name, file.reader.view]).toEqual(['b.json', 'w']);
		// What was saved in the file left is told still.
		expect(host.told.at(-1)).toMatch(/1 → 10[^]*now sees \/data\/b.json/);
		await file.back();
		expect([file.file!.name, file.reader.view]).toEqual(['a.json', 'v']);
		expect(file.left).toEqual([]);
	});

	it('stays where it is when a link opens nothing', async () => {
		await file.open('v');
		host.links = { missing: true };
		expect(await file.follow('b.json')).toEqual({ missing: true });
		host.links = { refused: 'tooLarge' };
		expect(await file.follow('b.json')).toMatchObject({ failed: true });
		host.links = { several: ['B.json', 'b.JSON'] };
		expect(await file.follow('b.json')).toEqual(host.links);
		expect([file.file!.name, file.left]).toEqual(['a.json', []]);
	});

	it('saves beside what another program changed', async () => {
		await file.open('v');
		await change('1', '10');
		host.text = TEXT.replace('2', '99');
		await file.save();
		expect(host.text).toBe('[\n{"a": 10},\n{"a": 99}\n]');
	});

	it('saves nothing where the same line changed, and shows it on Discard', async () => {
		await file.open('v');
		await change('1', '10');
		host.text = TEXT.replace('1', '5');
		await file.save();
		expect(file.trouble).toEqual({ kind: 'clash', line: 2 });
		expect(host.calls).toEqual([]);
		expect(file.edits).toHaveLength(1);
		await file.discard();
		expect(file.draft).toBe(host.text);
	});

	it('keeps the changes when the reader declines', async () => {
		await file.open('v');
		await change('1', '10');
		host.fails.call = 'Declined by the user.';
		await file.save();
		expect(file.trouble).toMatchObject({
			kind: 'notSaved',
			error: { message: 'Declined by the user.' }
		});
		expect(file.edits).toHaveLength(1);
	});

	it('takes an approval that comes after the chat app stopped waiting', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout'] });
		await file.open('v');
		await change('1', '10');
		host.fails.call = 'mcp_call request timed out';
		await file.save();
		expect(file.trouble).toEqual({ kind: 'late' });
		await change('2', '20');
		host.write(host.later!);
		await vi.advanceTimersByTimeAsync(2000);
		await vi.waitFor(() => expect(file.trouble).toBeUndefined());
		expect(file.edits).toHaveLength(1);
		expect(file.draft).toBe('[\n{"a": 10},\n{"a": 20}\n]');
	});

	it('reads through the tool where the chat app serves no resource, and only when it must', async () => {
		host.fails.read = 'Resource unavailable: read_failed';
		await file.open('v');
		expect(host.calls).toEqual(['read_shown_file']);
		await file.refresh();
		await change('1', '10');
		await file.save();
		expect(host.calls).toEqual(['read_shown_file', 'save_shown_file']);
	});

	it('opens once the chat app reaches the server again', async () => {
		vi.useFakeTimers({ toFake: ['setTimeout'] });
		host.fails.read = 'Claude is not running in this chat.';
		const opened = file.open('v');
		await vi.waitFor(() => expect(file.trouble?.kind).toBe('notRead'));
		host.fails.read = undefined;
		await vi.advanceTimersByTimeAsync(2000);
		await opened;
		expect(file.draft).toBe(TEXT);
		expect(file.trouble).toBeUndefined();
	});

	describe('a renamed column', () => {
		const AUI = '{"a": {"label": "Price"}}';
		const RENAMED = AUI.replace('"a"', '"cost"');
		/** Gives the line that a rename changes: the first item's stands in for a heading. */
		const line = (from: string, to: string) => ({
			was: `{"${from}": 1},`,
			now: `{"${to}": 1},`
		});
		const rename = async (from: string, to: string) => {
			await change(`"${from}": 1`, `"${to}": 1`);
			await change(`"${from}": 2`, `"${to}": 2`);
			await file.renamed(
				{
					kind: 'column',
					table: [],
					names: [],
					others: false,
					taken: false,
					from,
					to
				},
				line(from, to)
			);
		};
		beforeEach(async () => {
			host.auiText = AUI;
			await file.open('v');
		});

		it('keeps its options on the page at once, and in the aui file with the save', async () => {
			await rename('a', 'cost');
			expect(file.beside.auiText).toBe(RENAMED);
			expect(host.auiText).toBe(AUI);
			await file.save();
			expect(host.calls).toEqual(['save_shown_file']);
			expect(host.asked[0]).toMatch(/^a\.aui\.json: a → cost; line 2: /);
			expect(host.auiText).toBe(RENAMED);
			expect(file.beside.auiText).toBe(RENAMED);
			expect(host.told.at(-1)).toContain('a.aui.json: a → cost');
			await change('1', '10');
			await file.save();
			expect(host.asked[1]).not.toContain('aui');
		});

		it('says in what is asked that the old key stays for another table', async () => {
			await change('"a": 1', '"cost": 1');
			await file.renamed(
				{
					kind: 'column',
					table: [],
					names: [],
					others: true,
					taken: false,
					from: 'a',
					to: 'cost'
				},
				line('a', 'cost')
			);
			await file.save();
			expect(host.asked).toHaveLength(1);
			expect(host.asked[0]).toMatch(
				/^a\.aui\.json: a → cost \(keeps the old too\); /
			);
			expect(JSON.parse(host.auiText!)).toEqual({
				a: { label: 'Price' },
				cost: { label: 'Price' }
			});
		});

		it('is taken back by undo and by Discard, in both files', async () => {
			await rename('a', 'cost');
			await rename('cost', 'a');
			expect(file.edits).toEqual([]);
			expect(file.beside.auiText).toBe(AUI);
			await rename('a', 'cost');
			await file.discard();
			expect(file.beside.auiText).toBe(AUI);
			await change('1', '10');
			await file.save();
			expect(host.auiText).toBe(AUI);
		});

		it('is followed back where undo comes after the save', async () => {
			await rename('a', 'cost');
			await file.save();
			await rename('cost', 'a');
			await file.save();
			expect([host.text, host.auiText]).toEqual([TEXT, AUI]);
		});

		it('asks again where the aui file changed on disk meanwhile', async () => {
			await rename('a', 'cost');
			host.auiText = '{"b": {"hidden": true}}';
			await file.save();
			expect(host.asked).toHaveLength(2);
			expect(host.asked[1]).not.toContain('aui');
			expect(host.auiText).toBe('{"b": {"hidden": true}}');
			expect(host.text).toContain('cost');
			expect(file.beside.auiText).toBe(host.auiText);
		});

		it('stays unsaved where one of the files can’t be written, and says which', async () => {
			await rename('a', 'cost');
			host.locked = 'a.aui.json';
			await file.save();
			expect(file.trouble).toEqual({ kind: 'locked', name: 'a.aui.json' });
			expect(file.edits).not.toEqual([]);
			expect(file.beside.auiText).toBe(RENAMED);
		});

		it('follows on from a save allowed late', async () => {
			vi.useFakeTimers({ toFake: ['setTimeout'] });
			await rename('a', 'cost');
			host.fails.call = 'mcp_call request timed out';
			await file.save();
			await rename('cost', 'price');
			host.write(host.later!);
			await vi.advanceTimersByTimeAsync(2000);
			await vi.waitFor(() => expect(file.trouble).toBeUndefined());
			expect(host.auiText).toBe(RENAMED);
			expect(file.beside.auiText).toBe(AUI.replace('"a"', '"price"'));
		});

		it('is told without its name where the file has masks', async () => {
			host.auiText = '{"a": {"mask": "email"}}';
			await file.discard();
			file = new ChatFile(host, () => Promise.resolve());
			await file.open('v');
			await rename('a', 'cost');
			await file.save();
			expect(host.auiText).toContain('cost');
			expect(host.told.at(-1)).toContain('a.aui.json');
			expect(host.told.at(-1)).not.toContain('cost');
		});
	});

	/** Saves a change and gives what the agent is told of it. */
	const toldOfSave = async (own?: unknown, folder?: unknown) => {
		const text = (o: unknown) =>
			o === undefined || typeof o === 'string' ? o : JSON.stringify(o);
		host.auiText = text(own);
		host.folderAui = text(folder);
		await file.open('v');
		await change('1', '4711');
		await file.save();
		return host.told.at(-1)!;
	};
	const MASKED = { mask: 'email' };
	const inFolder = (match: string) => ({
		$: { files: [{ $: { match }, b: MASKED }] }
	});

	it.each([
		['its aui file masks a field', 'masked fields', { b: MASKED }],
		['its folder masks a field', 'masked fields', undefined, { b: MASKED }],
		[
			'its folder masks a field of it by name',
			'masked fields',
			undefined,
			inFolder('a.json')
		],
		['its aui file doesn’t read', 'does not read', '{"b": {"label": "B"'],
		['its folder’s aui.json doesn’t read', 'does not read', undefined, '{']
	])(
		'tells the agent the lines alone where %s',
		async (_, why, own, folder?: unknown) => {
			const told = await toldOfSave(own, folder);
			expect(told).toContain('Changed lines: 2');
			expect(told).toContain(why);
			expect(host.told.join('\n')).not.toContain('4711');
		}
	);

	it.each([
		['a field is called mask', { mask: { label: 'Netmask' } }],
		['its folder masks another file’s field', {}, inFolder('b.json')]
	])(
		'tells the agent the values where %s',
		async (_, own, folder?: unknown) => {
			expect(await toldOfSave(own, folder)).toContain('line 2: 1 → 4711');
		}
	);
});
