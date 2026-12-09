<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Path } from '@arbitrary-ui/core/infer/aui';
	import type { DocumentPart } from '@arbitrary-ui/core/plugins';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { debounced } from '@arbitrary-ui/core/input/debounced.svelte';
	import { formatCount, formatList } from '@arbitrary-ui/core/i18n/intl';
	import type { AuiFileUsed } from '@arbitrary-ui/core/input/sidecar-options';
	import CsvWarnings from '../render/CsvWarnings.svelte';
	import MarkdownAsText from '../render/markdown/MarkdownAsText.svelte';
	import TooComplex from '../render/TooComplex.svelte';
	import PartBar from '../render/PartBar.svelte';
	import SaveViewBar from '../render/SaveViewBar.svelte';
	import type { DocumentRead } from './read';
	import type { SaveView, ViewEdits } from './view-edits.svelte';

	/**
	 * Shows the strips above a document, the same in every host: why its text doesn't read, what the
	 * reader should know about it (a CSV's stray quotes, markdown shown as text, a guard removed),
	 * the host's own notices, that only part of the file shows, and Save view. Saves at once where
	 * the reader chose so.
	 */
	let {
		read,
		locale,
		onrevealrow,
		hideError = false,
		part,
		onreadall,
		edits,
		saveView,
		auiFiles,
		notices
	}: {
		read: DocumentRead;
		/** Picks how counts read in the CSV warnings. */
		locale?: string;
		/** Shows a CSV row a warning names in the host's text; unset, the warning only names it. */
		onrevealrow?: (path: Path, from: Element) => void;
		/** Holds the error back while the host can't tell yet what it reads (a last visit's file coming back). */
		hideError?: boolean;
		/** Says the document holds only the first items of its file: shown while the document is that file's. */
		part?: DocumentPart;
		/** Reads the whole file, for a host that can (PartBar). */
		onreadall?: () => void;
		edits?: ViewEdits;
		/** Keeps what the reader changed in the view; unset, the host can't. */
		saveView?: SaveView;
		/** Lists the aui files options come from: named above the document when more than one does. */
		auiFiles?: readonly AuiFileUsed[];
		/** Renders the host's own strips, under the document's and above Save view. */
		notices?: Snippet;
	} = $props();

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
		{locale}
		onreveal={onrevealrow}
	/>
{:else if read.markdownAsText}
	<MarkdownAsText />
{:else if read.tooComplex}
	<TooComplex complexity={read.tooComplex} />
{/if}
{#if read.framing}
	<p
		class="au-framing banner note screen-only"
		role="status"
	>
		{t('app.framing', { framing: read.framing })}
	</p>
{/if}
{#if auiFiles && auiFiles.length > 1}
	<p
		class="au-aui-files banner note screen-only"
		role="status"
	>
		{t('app.auiFilesUsed', {
			files: formatList(
				locale,
				'conjunction',
				auiFiles.map((f) =>
					t('app.auiFileUsed', {
						file: f.file,
						n: formatCount(f.options, locale),
						count: f.options
					})
				)
			)
		})}
	</p>
{/if}
{@render notices?.()}
{#if part && read.fromBytes}
	<PartBar
		{part}
		{onreadall}
	/>
{/if}
{#if saveView && edits?.edits.length && !(saveView.atOnce && !saveView.invalid)}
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
