<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { AuiOptions, Path } from '@arbitrary-ui/core/infer/aui';
	import { withAuiEdits } from '@arbitrary-ui/core/infer/aui-edit';
	import { masked } from '@arbitrary-ui/core/infer/as-shown';
	import {
		tokenShown,
		tokensNote,
		type NamedToken
	} from '@arbitrary-ui/core/input/token-note';
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import type { DocumentPart, NotShown } from '@arbitrary-ui/core/plugins';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
	import { formatCount, formatList } from '@arbitrary-ui/core/i18n/intl';
	import type { AuiFileUsed } from '@arbitrary-ui/core/input/sidecar-options';
	import CsvWarnings from '../render/CsvWarnings.svelte';
	import FileWarnings from '../render/FileWarnings.svelte';
	import {
		cutLineWarnings,
		notShownWarnings,
		SHOWN,
		unreadUnderMasks,
		unreadWarnings
	} from '@arbitrary-ui/core/input/file-warnings';
	import MarkdownAsText from '../render/markdown/MarkdownAsText.svelte';
	import TooComplex from '../render/TooComplex.svelte';
	import type { SchemaLeftOut } from '@arbitrary-ui/core/input/schema-note';
	import SchemaNote from '../render/SchemaNote.svelte';
	import TokenNote from '../render/TokenNote.svelte';
	import PartBar from '../render/PartBar.svelte';
	import SaveViewBar from '../render/SaveViewBar.svelte';
	import type { DocumentRead } from './read';
	import type { SaveView, ViewEdits } from './view-edits.svelte';
	import type { CellChoices } from './cell-choices';

	/**
	 * Shows the strips above a document, the same in every host: why its text doesn't read, what the
	 * reader should know about it (a CSV's stray quotes, markdown shown as text, a guard removed),
	 * the host's own notices, that only part of the file shows, and Save view. Saves at once where
	 * the reader chose so.
	 */
	let {
		read,
		format,
		auiOptions,
		onrevealrow,
		onrevealpath,
		hideError = false,
		tokens = [],
		schemaLeft,
		onloadschema,
		part,
		leftOut,
		onreadall,
		cells,
		edits,
		saveView,
		auiFiles,
		onopenaui,
		notices,
		inMenu = false
	}: {
		read: DocumentRead;
		/** Picks how the strips write counts and dates. */
		format: FormatOptions;
		/** Holds the document's options: what they mask, a strip doesn't tell either. */
		auiOptions?: AuiOptions;
		/** Shows a CSV row a warning names in the host's text; unset, the warning only names it. */
		onrevealrow?: (path: Path, from: Element) => void;
		/** Shows the value at a path of the document in the host's text; unset, a warning only names it. */
		onrevealpath?: (path: Path, from: Element) => void;
		/** Holds the error back while the host can't tell yet what it reads (a last visit's file coming back). */
		hideError?: boolean;
		/** Lists the files compared that are tokens, whose signatures nobody checked. */
		tokens?: readonly NamedToken[];
		/** Says what isn't applied of the schema the document goes by. */
		schemaLeft?: SchemaLeftOut;
		/** Loads a schema from its address, for a host that can. */
		onloadschema?: (url: string) => void;
		/** Says the document holds only the first items of its file: shown while the document is that file's. */
		part?: DocumentPart;
		/** Says what of a workbook the document leaves out: named while the document is that file's. */
		leftOut?: NotShown;
		/** Reads the whole file, for a host that can (PartBar). */
		onreadall?: () => void;
		/** Holds what the reader can choose of how the text's cells are read: the strip on a missing header offers it. */
		cells?: CellChoices;
		edits?: ViewEdits;
		/** Keeps what the reader changed in the view; unset, the host can't. */
		saveView?: SaveView;
		/** Lists the aui files options come from: named above the document when more than one does. */
		auiFiles?: readonly AuiFileUsed[];
		/** Opens one of `auiFiles`, at its `files` entry when it names one; unset, the names are text. */
		onopenaui?: (file: AuiFileUsed) => void;
		/** Renders the host's own strips, under the document's and above Save view. */
		notices?: Snippet;
		/**
		 * Tells that the host's View button (ViewMenu) shows the aui files and Save view: neither
		 * shows here as a strip. Saving at once still happens here.
		 */
		inMenu?: boolean;
	} = $props();

	const { locale } = $derived(format);
	const token = $derived(
		read.token
			&& tokenShown(
				read.token,
				masked(read.value, withAuiEdits(auiOptions ?? {}, edits?.edits ?? []))
			)
	);

	/** Words which columns have cells that aren't read, no value a mask hides among them. */
	const unread = $derived(
		unreadWarnings(
			unreadUnderMasks(
				read.unread,
				withAuiEdits(auiOptions ?? {}, edits?.edits ?? [])
			),
			{ locale }
		)
	);

	/** Marks where a file's name sits in the note, so the name can be a button inside a translated sentence. */
	const MARK = String.fromCharCode(0xe000);

	/**
	 * Words the note naming the aui files, split into its text and the files named in it, in the
	 * order the sentence puts them.
	 */
	function auiFilesNote(
		files: readonly AuiFileUsed[]
	): (string | AuiFileUsed)[] {
		const sentence = t('app.auiFilesUsed', {
			files: formatList(
				locale,
				'conjunction',
				files.map((f, i) =>
					t('app.auiFileUsed', {
						file: `${MARK}${i}${MARK}`,
						n: formatCount(f.options, locale),
						count: f.options
					})
				)
			)
		});
		return sentence
			.split(MARK)
			.map((s, i) => (i % 2 ? files[Number(s)] : s))
			.filter((s) => s !== '');
	}

	// A short wait gathers a drag or several clicks into one save.
	debounced(
		() =>
			saveView?.atOnce && !saveView.invalid && edits?.edits.length
				? edits.edits
				: undefined,
		300,
		(changed) => changed && saveView?.save(changed, { atOnce: true })
	);
</script>

{#if read.error && !hideError}
	<p
		class="banner error parse-error screen-only"
		role="alert"
	>
		{read.error}
	</p>
{:else if read.csvProblems}
	<CsvWarnings
		problems={read.csvProblems}
		header={cells?.header}
		{locale}
		onreveal={onrevealrow}
	/>
{:else if read.cutLines}
	<FileWarnings
		warnings={cutLineWarnings(read.cutLines, { locale })}
		onreveal={onrevealrow}
	/>
{:else if read.markdownAsText}
	<MarkdownAsText />
{:else if read.tooComplex}
	<TooComplex complexity={read.tooComplex} />
{/if}
{#if read.fromBytes}
	<FileWarnings
		warnings={notShownWarnings(leftOut, { locale })}
		fold={SHOWN}
	/>
{/if}
{#if unread.length && !read.error}
	<FileWarnings
		warnings={unread}
		onreveal={onrevealpath}
	/>
{/if}
{#if token && !read.error}
	<TokenNote
		{token}
		{format}
	/>
{/if}
{#each tokensNote(tokens) as note (note)}
	<p
		class="au-tokens banner note"
		role="status"
	>
		{note}
	</p>
{/each}
{#if schemaLeft && !read.error}
	<p
		class="au-schema-left banner note"
		role="status"
	>
		<SchemaNote
			left={schemaLeft}
			{locale}
			onload={onloadschema}
		/>
	</p>
{/if}
{#if read.framing}
	<p
		class="au-framing banner note screen-only"
		role="status"
	>
		{t('app.framing', { framing: read.framing })}
	</p>
{/if}
{#if auiFiles && auiFiles.length > 1 && !inMenu}
	<p
		class="au-aui-files banner note screen-only"
		role="status"
	>
		{#each auiFilesNote(auiFiles) as part, i (i)}
			{#if typeof part === 'string'}{part}{:else if onopenaui}<button
					type="button"
					class="link"
					title={t('common.openFile', { file: part.file })}
					onclick={() => onopenaui(part)}
				>
					{part.file}
				</button>{:else}{part.file}{/if}
		{/each}
	</p>
{/if}
{@render notices?.()}
{#if part && read.fromBytes}
	<PartBar
		{part}
		{onreadall}
	/>
{/if}
{#if !inMenu && saveView && edits?.edits.length && !(saveView.atOnce && !saveView.invalid)}
	<SaveViewBar
		file={saveView.file}
		invalid={saveView.invalid}
		onsave={() => saveView.save(edits.edits)}
		onalways={() => saveView.save(edits.edits, { always: true })}
		ondiscard={() => edits.discard()}
	/>
{/if}

<style>
	@layer reset, base, components;
	@layer components {
		.parse-error {
			font-family: var(--font-mono);
		}
	}
</style>
