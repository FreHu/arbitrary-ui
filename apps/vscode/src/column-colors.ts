// Colors a CSV or TSV file's text by column in VS Code's own editor, as the web app's editor does:
// each column in its own color, delimiters muted. The colors are the theme's, so they read on light
// and dark alike. Only the lines in view are colored.
import * as vscode from 'vscode';
import { readerKindOf } from '@arbitrary-ui/core/infer/file-names';
import { delimiterOf } from '@arbitrary-ui/core/infer/formats/csv';
import { ColumnScan } from '@arbitrary-ui/core/infer/formats/csv-columns';

/** Names the colors of the columns in turn, from the theme: the text's own first, as the web app's. */
const COLUMN_COLORS = [
	'editor.foreground',
	'charts.blue',
	'charts.green',
	'charts.purple',
	'charts.orange'
];

/** Colors past this many lines around the ones in view too, so a short scroll shows them colored. */
const MARGIN_LINES = 100;

/** Waits for typing and scrolling to pause this long before coloring again. */
const PAINT_DELAY_MS = 50;

/**
 * Leaves text past this many characters uncolored, where VS Code stops coloring syntax too: reading
 * it after each edit takes about 3.5 ms a megabyte on a fast laptop's core.
 */
const MAX_CHARS = 20 * 1024 * 1024;

/** Names the extension that colors CSV files its own way: with it installed, this stays off. */
const RAINBOW_CSV = 'mechatroner.rainbow-csv';

/** Starts coloring the CSV files in view, and keeps it up as they change and scroll. */
export function colorColumns(context: vscode.ExtensionContext) {
	const columns = COLUMN_COLORS.map((c) =>
		vscode.window.createTextEditorDecorationType({
			color: new vscode.ThemeColor(c)
		})
	);
	const delimiters = vscode.window.createTextEditorDecorationType({
		color: new vscode.ThemeColor('descriptionForeground')
	});
	const all = [...columns, delimiters];
	const timers = new Map<vscode.TextEditor, ReturnType<typeof setTimeout>>();

	/** Holds each document's reading, for the version it was read at: a scroll reads nothing again. */
	const scans = new WeakMap<
		vscode.TextDocument,
		{ version: number; scan?: ColumnScan }
	>();
	/** Reads `doc` once per version; none past MAX_CHARS. */
	const scanOf = (doc: vscode.TextDocument) => {
		const kept = scans.get(doc);
		if (kept?.version === doc.version) return kept.scan;
		const text = doc.getText();
		const scan =
			text.length > MAX_CHARS
				? undefined
				: new ColumnScan(
						text,
						/\.tsv$/i.test(doc.fileName) ? '\t' : delimiterOf(text) || ','
					);
		scans.set(doc, { version: doc.version, scan });
		return scan;
	};

	const on = () =>
		vscode.workspace.getConfiguration('arbitraryUi').get('colorColumns', true)
		&& !vscode.extensions.getExtension(RAINBOW_CSV);

	const paint = (editor: vscode.TextEditor) => {
		const doc = editor.document;
		if (readerKindOf(doc.fileName) !== 'delimited') return;
		if (!on()) {
			for (const d of all) editor.setDecorations(d, []);
			return;
		}
		const scan = scanOf(doc);
		if (!scan) {
			for (const d of all) editor.setDecorations(d, []);
			return;
		}
		const ranges: vscode.Range[][] = all.map(() => []);
		for (const seen of editor.visibleRanges) {
			const from = doc.offsetAt(
				new vscode.Position(Math.max(0, seen.start.line - MARGIN_LINES), 0)
			);
			const to = doc.offsetAt(
				new vscode.Position(seen.end.line + MARGIN_LINES + 1, 0)
			);
			for (const s of scan.spans(from, to))
				ranges[s.column < 0 ? columns.length : s.column % columns.length].push(
					new vscode.Range(doc.positionAt(s.start), doc.positionAt(s.end))
				);
		}
		all.forEach((d, i) => editor.setDecorations(d, ranges[i]));
	};

	const soon = (editor: vscode.TextEditor) => {
		clearTimeout(timers.get(editor));
		timers.set(
			editor,
			setTimeout(() => {
				timers.delete(editor);
				paint(editor);
			}, PAINT_DELAY_MS)
		);
	};
	const paintAll = () => vscode.window.visibleTextEditors.forEach(paint);

	paintAll();
	context.subscriptions.push(
		...all,
		vscode.window.onDidChangeVisibleTextEditors(paintAll),
		vscode.window.onDidChangeTextEditorVisibleRanges((e) => soon(e.textEditor)),
		vscode.workspace.onDidChangeTextDocument((e) => {
			for (const editor of vscode.window.visibleTextEditors)
				if (editor.document === e.document) soon(editor);
		}),
		vscode.workspace.onDidChangeConfiguration((e) => {
			if (e.affectsConfiguration('arbitraryUi.colorColumns')) paintAll();
		}),
		vscode.extensions.onDidChange(paintAll)
	);
}
