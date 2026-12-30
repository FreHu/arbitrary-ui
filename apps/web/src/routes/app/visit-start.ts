import { exampleFromLink } from '@arbitrary-ui/core/examples';
import type { Example } from '@arbitrary-ui/examples';
import type { Address, FolderFile } from './address.ts';
import type { TabShows } from './tab-shows.ts';

/** Holds what the browser kept from the last visit, for the visit to start from. */
export interface Kept {
	/** Holds the editor's text as the last visit left it, or null when none was kept. */
	text: string | null;
	/** Names the example shown last. */
	exampleId: string | null;
	/** Says remembered files compared showed last (kept-comparison.ts). */
	comparison?: boolean;
	/**
	 * Holds what this tab showed when it was left (tab-shows.ts): the load is a refresh, or the
	 * browser restoring the tab, not a new visit.
	 */
	tabShowed?: TabShows;
}

/** Says what a visit opens first, before the remembered folders are listed. */
export interface VisitStart {
	/** Names a file in a remembered folder, opened once the folders are listed. */
	linkedFile?: FolderFile;
	/** Holds the editor's text from the last visit; null where a linked example takes its place. */
	text: string | null;
	/** Holds the example the visit starts on: linked, shown last, or the first when nothing was kept. */
	example?: Example;
	/** The browser extension opened the visit to show a response it captured: that wins over the rest. */
	handedOff: boolean;
	/**
	 * The address names nothing, so Files opens on Home. The last remembered file opens beside it
	 * (reopensLast), unless the tab showed Home when it was left.
	 */
	home: boolean;
	/**
	 * The tab showed a document when it was left, and the address names nothing: the refresh shows it
	 * again, where a phone's one pane would else have Home over it.
	 */
	showedDocument: boolean;
	/** Loads `example` at once: the visit isn't on the home page. */
	loadsExample: boolean;
	/** Shows the folder the address names, once the folders are listed. */
	showsPlace: boolean;
	/** Shows the linked example's folder in Files: the address names the example and no folder. */
	showsExampleFolder: boolean;
	/**
	 * Opens the remembered file shown last again, unless something else opened meanwhile: at once
	 * where the browser still allows it, else offered for a click. A refresh on Home stays on Home.
	 */
	reopensLast: boolean;
	/** Opens the comparison of remembered files shown last again, as reopensLast; a refresh does beside a folder too. */
	reopensComparison: boolean;
}

/** Decides what a visit at `address` opens, from what the browser `kept` and the examples there are. */
export function visitStart(
	address: Address,
	search: string,
	kept: Kept,
	examples: readonly Example[]
): VisitStart {
	const linkedExample = address.example
		? exampleFromLink(examples, address.example)
		: undefined;
	const query = new URLSearchParams(search);
	const handedOff = query.get('from') === 'extension';
	// Dev only (dev-files.ts): the files it names open over everything, in the document's own panes,
	// with nothing under them: one that can't be read leaves the pane empty, not the last visit's text.
	const devFile = query.has('devfile');
	const linkedFile = linkedExample ? undefined : address.inFolder;
	const text = linkedExample || devFile ? null : kept.text;
	const keptExample = examples.find((e) => e.id === kept.exampleId);
	const example = devFile
		? undefined
		: (linkedExample
			?? (text === null ? (keptExample ?? examples[0]) : keptExample));
	const home =
		!linkedExample && !linkedFile && !address.place && !handedOff && !devFile;
	const reopens =
		!(home && kept.tabShowed === 'home')
		&& !handedOff
		&& !linkedExample
		&& !devFile;
	const reopensComparison =
		reopens
		&& !!kept.comparison
		// A file's own address names it, and the folder it is in; nothing names files compared.
		&& !linkedFile
		&& (!address.place || kept.tabShowed === 'document');
	return {
		linkedFile,
		text,
		example,
		handedOff,
		home,
		showedDocument: home && !address.settings && kept.tabShowed === 'document',
		loadsExample: !!example && !home && !devFile && !reopensComparison,
		// Files' folder, beside whatever document the address names.
		showsPlace: !!address.place && !handedOff,
		showsExampleFolder:
			!!linkedExample && !address.place && !handedOff && !devFile,
		reopensLast: reopens && !address.place,
		reopensComparison
	};
}
