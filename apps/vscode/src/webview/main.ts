// The preview webview: shows what the host sends with the viewer, in VS Code's light or dark.
import type { Path } from '@arbitrary-ui/core/infer/hints';
import type { TextRange } from '@arbitrary-ui/core/infer/locate';
import { combineFiles } from '@arbitrary-ui/core/input/combine';
import { mountViewer } from '@arbitrary-ui/viewer/mount.svelte.ts';
import type { ViewerDoc } from '@arbitrary-ui/viewer/types';
import type { PanelState, ToHost, ToWebview } from '../protocol';
import { sourceAt } from './sources';
import { sidecarHints } from '@arbitrary-ui/core/input/sidecar-hints';
import { builtInTheme } from '@arbitrary-ui/viewer/themes/index';
import './webview.css';
import '@arbitrary-ui/shipped/install';

declare function acquireVsCodeApi(): {
	postMessage(message: ToHost): void;
	setState(state: PanelState): void;
};

const host = acquireVsCodeApi();

/** VS Code marks its theme on the body: `vscode-light`, `vscode-dark`, `vscode-high-contrast`… */
const mode = (): 'light' | 'dark' =>
	document.body.classList.contains('vscode-light')
	|| document.body.classList.contains('vscode-high-contrast-light')
		? 'light'
		: 'dark';

let viewer: ReturnType<typeof mountViewer> | undefined;

/** What an Alt+click selects: in the one file's text, or for a comparison, in one of its files. */
let showInSource: (range: TextRange | undefined, path: Path) => void = () => {};

new MutationObserver(() => viewer?.update({ mode: mode() })).observe(
	document.body,
	{ attributes: true, attributeFilter: ['class'] }
);

const settings = (language: string, theme: string) => ({
	format: {
		locale: navigator.language,
		timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone
	},
	theme: builtInTheme(theme)?.css ?? '',
	language,
	mode: mode(),
	// The reader installed the extension by its name and opened this from its command.
	brand: false as const
});

function show(doc: ViewerDoc) {
	if (viewer) viewer.update(doc);
	else
		viewer = mountViewer(document.getElementById('app')!, doc, {
			showInSource: (range, path) => showInSource(range, path),
			fillsWindow: true,
			// The policy (csp.ts) lets no image or sound in from the web.
			blocksWebMedia: true
		});
}

window.addEventListener('message', (e: MessageEvent<ToWebview>) => {
	const m = e.data;
	if (m.type === 'cursor') {
		viewer?.revealAt(m.offset);
		return;
	}
	host.setState(m.state);
	if (m.type === 'doc') {
		showInSource = (range) => {
			if (range) host.postMessage({ type: 'showInSource', ...range });
		};
		show({
			...settings(m.language, m.theme),
			...sidecarHints(m),
			schema: m.schema,
			schemaFiles: m.schemaFiles,
			text:
				typeof m.text === 'string' ? m.text : new TextDecoder().decode(m.text),
			name: m.name,
			css: m.css ?? '',
			saveView: (edits, always) =>
				host.postMessage({
					type: 'saveView',
					edits,
					always
				}),
			savesView: m.savesView
		});
	} else if (m.type === 'files') {
		const combined = combineFiles(m.files);
		if (combined.skipped.length)
			host.postMessage({ type: 'skipped', files: combined.skipped });
		showInSource = (_, path) => {
			const hit = sourceAt(combined, m.files, path);
			if (hit?.range)
				host.postMessage({
					type: 'showInSource',
					file: hit.index,
					...hit.range
				});
		};
		show({
			...settings(m.language, m.theme),
			text: combined.text,
			...sidecarHints({
				hints: combined.hints,
				labels: combined.labels.byLanguage ?? {},
				ownLabels: combined.labels.own,
				folderLabels: m.folderLabels,
				language: m.language
			}),
			css: '',
			// Combined from several files' hints: none of them is the one to write.
			saveView: undefined,
			savesView: false
		});
	}
});

host.postMessage({ type: 'ready' });
