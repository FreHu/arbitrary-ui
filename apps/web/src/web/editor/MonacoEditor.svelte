<script
	lang="ts"
	module
>
	/** Lists the page's colours the editor takes, by their role (`--color-<role>`). */
	const ROLES = [
		'surface',
		'ink',
		'faint',
		'muted',
		'subtle',
		'accent-line',
		'tint',
		'accent-solid',
		'line-faint',
		'line'
	] as const;
	type Role = (typeof ROLES)[number];

	/** Holds models editors share by key, with how many editors use each. */
	const shared: Record<
		string,
		{ model: import('monaco-editor').editor.ITextModel; users: number }
	> = {};

	/** Remembers the colours each theme name was last defined from: Monaco's themes are global. */
	const defined: Record<string, string> = {};

	/**
	 * Turns CSS colours into `#rrggbb`, which is all Monaco reads: each painted on a pixel of one canvas,
	 * all read back at once. A read-back waits for the page's pending drawing, so one per colour
	 * cost ~11 ms each while a big file opened. Blank ones are undefined.
	 */
	function hexesOf(css: string[]): (string | undefined)[] {
		const g = document
			.createElement('canvas')
			.getContext('2d', { willReadFrequently: true });
		if (!g) return css.map(() => undefined);
		g.canvas.width = css.length;
		g.canvas.height = 1;
		css.forEach((c, i) => {
			if (!c) return;
			g.fillStyle = c;
			g.fillRect(i, 0, 1, 1);
		});
		const px = g.getImageData(0, 0, css.length, 1).data;
		return css.map((c, i) =>
			c
				? `#${[px[i * 4], px[i * 4 + 1], px[i * 4 + 2]]
						.map((n) => n.toString(16).padStart(2, '0'))
						.join('')}`
				: undefined
		);
	}
</script>

<script lang="ts">
	import { inBackground } from '@arbitrary-ui/viewer/render/in-background';
	import { onMount } from 'svelte';
	import type * as Monaco from 'monaco-editor';
	import type { EditorLanguage } from './languages';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';

	let {
		value = $bindable(''),
		dark = false,
		look,
		language = 'json',
		uri,
		share,
		onreveal,
		oncursor
	}: {
		value?: string;
		dark?: boolean;
		/** Holds the page's theme and fonts, by any value that changes with them: the editor takes its colours and font again. */
		look?: string;
		language?: EditorLanguage;
		/** Sets the model URI; lets JSON schemas registered for it apply. */
		uri?: string;
		/** Editors with the same key edit one model: one text, one undo history. */
		share?: string;
		/** Is called on Alt+click or Alt+Enter, to show what's at this text offset elsewhere. */
		onreveal?: (offset: number) => void;
		/** Is called with the cursor's text offset, once it has rested after moving. */
		oncursor?: (offset: number) => void;
	} = $props();

	/** Reformats via Monaco's formatter, which edits text and so keeps numbers JSON.parse would round. */
	export function format() {
		const run = editor?.getAction('editor.action.formatDocument')?.run();
		if (run) inBackground(run);
	}

	/** Selects text by offsets and scrolls it into the middle of the editor. */
	export function select(start: number, end: number) {
		if (!editor || !model || !api) return;
		// Called as the editor is shown, before it has noticed: the offsets are into the text now.
		syncText();
		const from = model.getPositionAt(start);
		const to = model.getPositionAt(end);
		const range = new api.Range(
			from.lineNumber,
			from.column,
			to.lineNumber,
			to.column
		);
		editor.setSelection(range);
		editor.revealRangeInCenterIfOutsideViewport(range);
		editor.focus();
	}

	/**
	 * Builds the editor's theme in the page's palette (layout.css, or a theme's): Monaco's own light or dark,
	 * recoloured from the page's variables, so the editor sits in the same colours as the rest.
	 */
	function themeOf(dark: boolean) {
		const name = dark ? 'au-dark' : 'au-light';
		if (!api) return name;
		const page = getComputedStyle(document.documentElement);
		const css = ROLES.map((r) => page.getPropertyValue(`--color-${r}`).trim());
		// The four editors share one theme: defined again only when the page's colours change.
		const key = `${name}|${css.join('|')}`;
		if (defined[name] === key) return name;
		defined[name] = key;
		const hex = hexesOf(css);
		const color = (role: Role, alpha = '') => {
			const h = hex[ROLES.indexOf(role)];
			return h && h + alpha;
		};
		const colors = Object.fromEntries(
			Object.entries({
				'editor.background': color('surface'),
				'editor.foreground': color('ink'),
				'editorGutter.background': color('surface'),
				'editorLineNumber.foreground': color('faint'),
				'editorLineNumber.activeForeground': color('muted'),
				'editor.lineHighlightBackground': color('subtle'),
				'editor.lineHighlightBorder': color('subtle'),
				'editor.selectionBackground': color('accent-line', '80'),
				'editor.inactiveSelectionBackground': color('tint'),
				'editorCursor.foreground': color('accent-solid'),
				'editorIndentGuide.background1': color('line-faint'),
				'editorWidget.background': color('surface'),
				'editorWidget.border': color('line'),
				'editorSuggestWidget.background': color('surface'),
				'editorSuggestWidget.border': color('line'),
				'editorHoverWidget.background': color('surface'),
				'editorHoverWidget.border': color('line'),
				'menu.background': color('surface'),
				'menu.foreground': color('ink'),
				'menu.border': color('line'),
				'menu.separatorBackground': color('line'),
				'menu.selectionBackground': color('tint'),
				'menu.selectionForeground': color('ink')
			}).filter(([, v]) => v)
		) as Record<string, string>;
		api.editor.defineTheme(name, {
			base: dark ? 'vs-dark' : 'vs',
			inherit: true,
			rules: [],
			colors
		});
		return name;
	}

	let el: HTMLDivElement;
	let editor = $state<Monaco.editor.IStandaloneCodeEditor>();
	let api = $state<typeof Monaco>();
	/** Marks that its code didn't arrive: offline, or the site was updated since this page loaded. */
	let loadFailed = $state(false);
	let model: Monaco.editor.ITextModel | undefined;

	onMount(() => {
		let disposed = false;
		void import('./monaco').then(
			({ monaco }) => {
				if (disposed) return;
				api = monaco;
				const other = share ? shared[share] : undefined;
				if (other) {
					other.users++;
					model = other.model;
				} else {
					model = monaco.editor.createModel(
						value,
						language,
						uri ? monaco.Uri.parse(uri) : undefined
					);
					// A model takes its line endings from its first text and converts all later text to
					// them: started on a Windows file, it rewrote every example to CRLF, so the text no
					// longer matched the example and the picker fell back to "Custom JSON".
					model.setEOL(monaco.editor.EndOfLineSequence.LF);
					if (share) shared[share] = { model, users: 1 };
				}
				editor = monaco.editor.create(el, {
					model,
					theme: themeOf(dark),
					automaticLayout: true,
					// Suggestions, their docs and hovers can reach past the editor: the pane beside
					// it clipped a suggestion's description.
					fixedOverflowWidgets: true,
					minimap: { enabled: false },
					scrollBeyondLastLine: false,
					tabSize: 2,
					fontSize: 13,
					// The page's monospace stack (layout.css), so code reads the same everywhere.
					fontFamily: getComputedStyle(el).getPropertyValue('--font-mono'),
					fontLigatures: true,
					wordWrap: wrapFor(value),
					// Alt+click is taken by onreveal; more cursors come with Ctrl/Cmd+click.
					...(onreveal && { multiCursorModifier: 'ctrlCmd' as const }),
					...lightenFor(model)
				});
				if (onreveal) {
					editor.onMouseDown((e) => {
						if (e.event.altKey && e.target.position)
							onreveal(model!.getOffsetAt(e.target.position));
					});
					editor.addAction({
						id: 'arbitrary-ui.show-in-preview',
						label: t('editor.showInPreview'),
						keybindings: [monaco.KeyMod.Alt | monaco.KeyCode.Enter],
						contextMenuGroupId: 'navigation',
						run: (ed) => {
							const at = ed.getPosition();
							if (at) onreveal(model!.getOffsetAt(at));
						}
					});
				}
				if (oncursor) {
					// Once the cursor rests: holding an arrow key would look the path up on every line.
					let rest: ReturnType<typeof setTimeout> | undefined;
					editor.onDidChangeCursorPosition((e) => {
						clearTimeout(rest);
						rest = setTimeout(
							() => oncursor(model!.getOffsetAt(e.position)),
							200
						);
					});
					editor.onDidDispose(() => clearTimeout(rest));
				}
				// Format pasted text, but not big pastes: Monaco's JSON formatter overflows the
				// stack on a megabyte on one line. Pasted YAML lands before the language follows it,
				// and the JSON formatter would mangle it.
				editor.onDidPaste((e) => {
					const pasted = model!.getValueLengthInRange(e.range);
					const yamlSoon =
						language === 'json' && !JSON_START.test(model!.getValue());
					if (pasted <= FORMAT_PASTE_LIMIT && !yamlSoon) format();
				});
				synced = model.getValue();
				if (synced !== value) value = synced;
				// Monaco measures glyphs once; redo it after the web font arrives.
				inBackground(
					document.fonts.ready.then(() => monaco.editor.remeasureFonts())
				);
				editor.onDidChangeModelContent(() => {
					// Before the next frame draws: a paste can turn the document heavy.
					editor!.updateOptions(lightenFor(model!));
					synced = editor!.getValue();
					value = synced;
				});
			},
			() => (loadFailed = true)
		);
		return () => {
			disposed = true;
			editor?.dispose();
			const entry = share ? shared[share] : undefined;
			if (entry && entry.model === model) {
				if (--entry.users > 0) return;
				delete shared[share!];
			}
			model?.dispose();
		};
	});

	$effect(() => {
		void language;
		if (editor && model) editor.updateOptions(lightenFor(model));
	});

	const JSON_START = /^\s*[[{]/;

	/** Sets the size above which word wrap and undoable replacement cost seconds; profiled at 18 MB. */
	const LARGE = 2_000_000;
	/** Limits formatted pastes, in characters. */
	const FORMAT_PASTE_LIMIT = 200_000;

	/**
	 * Turns per-bracket extras off for heavy documents. Drawing a 5 MB line, Monaco colours and
	 * decorates every bracket on it, which froze the page for seconds (profiled). Heavy means
	 * large, or with a line too long for the extras to show anything useful.
	 */
	function lightenFor(m: import('monaco-editor').editor.ITextModel) {
		const large = m.getValueLength() > 1_000_000;
		let longLine = false;
		if (!large && m.getValueLength() > 20_000) {
			for (let i = 1, n = m.getLineCount(); i <= n && !longLine; i++)
				longLine = m.getLineLength(i) > 20_000;
		}
		const heavy = large || longLine;
		// The language worker outlines, folds and validates the whole document and posts it all back:
		// on 20 MB that took seconds on the main thread (profiled). A heavy document is plain text.
		// Markdown has no worker: a long line (a query log's base64) costs it only the bracket
		// extras, and Monaco leaves a line past 20,000 characters uncoloured by itself.
		const plain = large || (longLine && language !== 'markdown');
		const lang = plain ? 'plaintext' : language;
		if (m.getLanguageId() !== lang) api?.editor.setModelLanguage(m, lang);
		// Bracket colours live on the model; the editor option doesn't reach them.
		m.updateOptions({
			bracketColorizationOptions: {
				enabled: !heavy,
				independentColorPoolPerBracketType: false
			}
		});
		return {
			bracketPairColorization: { enabled: !heavy },
			matchBrackets: heavy ? ('never' as const) : ('always' as const),
			stickyScroll: { enabled: !heavy },
			guides: { bracketPairs: false, indentation: !heavy },
			folding: !heavy,
			occurrencesHighlight: heavy ? ('off' as const) : ('singleFile' as const),
			selectionHighlight: !heavy,
			// Each of these decorates matches along the whole line.
			links: !heavy,
			colorDecorators: !heavy,
			unicodeHighlight: {
				ambiguousCharacters: !heavy,
				invisibleCharacters: !heavy,
				nonBasicASCII: false
			}
		};
	}
	const wrapFor = (text: string) => (text.length > LARGE ? 'off' : 'on');
	/** Remembers the last text the editor and `value` agreed on, so changes are checked against it instead of re-reading the whole model. */
	let synced: string | undefined;

	/**
	 * The editor takes up room on the page. A hidden one (its pane not shown) takes new text only
	 * once shown: a file opened behind a full preview cost the page tens of milliseconds a switch
	 * for an editor nobody saw, and several files passed through become one undo step.
	 */
	let shown = $state(false);
	$effect(() => {
		const ro = new ResizeObserver(([e]) => {
			shown = e.contentRect.width > 0 && e.contentRect.height > 0;
		});
		ro.observe(el);
		return () => ro.disconnect();
	});
	$effect(() => {
		void value;
		if (shown) syncText();
	});

	/** Puts `value` in the editor, unless it holds it already. */
	function syncText() {
		if (!editor || !model || value === synced) return;
		const text = value;
		synced = text;
		// Another editor of the same model may have put it there already.
		if (model.getValueLength() === text.length && model.getValue() === text)
			return;
		editor.updateOptions({ wordWrap: wrapFor(text) });
		if (text.length > LARGE) {
			editor.setValue(text);
			// setValue picks the line endings afresh, and text without a line break gets the
			// platform's: CRLF on Windows, which every text set after it would be converted to.
			model.setEOL(api!.editor.EndOfLineSequence.LF);
		} else {
			// Replace via edits so the change stays undoable, one step. Emptied first: replaced in
			// one edit, Monaco reports each line the two texts share as changed, and each report
			// sums the line heights again, so 30,000 lines froze the page for 4 s (profiled).
			editor.pushUndoStop();
			editor.executeEdits('external', [
				{ range: model.getFullModelRange(), text: '' }
			]);
			editor.executeEdits('external', [
				{ range: model.getFullModelRange(), text }
			]);
			editor.pushUndoStop();
		}
		editor.setScrollTop(0);
	}

	$effect(() => {
		void look;
		const d = dark;
		if (!api) return;
		// After the page's own effects, which set the theme's colours, fonts and dark mode.
		const frame = requestAnimationFrame(() => {
			api?.editor.setTheme(themeOf(d));
			editor?.updateOptions({
				fontFamily: getComputedStyle(el).getPropertyValue('--font-mono')
			});
		});
		return () => cancelAnimationFrame(frame);
	});
</script>

<!-- `monaco-component` carries the theme's colours to the context menu, whose shadow root Monaco
	puts beside the editor rather than in it. -->
<div
	bind:this={el}
	class="monaco-component editor"
>
	{#if !editor}
		<div class="loading">
			{loadFailed ? t('editor.loadFailed') : t('editor.loading')}
		</div>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.editor {
			width: 100%;
			height: 100%;
		}
		.loading {
			padding: 1rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
	}
</style>
