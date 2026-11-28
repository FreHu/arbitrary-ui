<script lang="ts">
	import { inBackground } from './in-background';
	import { wrapIndex } from './clamp';
	import { tooltip } from './tooltip';
	import DocumentFindBox from './DocumentFindBox.svelte';
	import FieldIcon from './FieldIcon.svelte';
	import IconSprite from './IconSprite.svelte';
	import { fieldKind, mergedFieldKind } from './field-kinds';
	import Chip from './Chip.svelte';
	import { slotVar } from './palette';
	import './palette.css';
	import { MAX_SERIES } from '@arbitrary-ui/core/infer/bars';
	import { formatValue } from '@arbitrary-ui/core/infer/values';
	import { DocumentFind, findStatus } from './document-find.svelte';
	import { tick, untrack } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import { SAMPLE_SIZE } from '@arbitrary-ui/core/infer/sample';
	import {
		readInPart,
		structureOf,
		type Field
	} from '@arbitrary-ui/core/infer/structure';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount, numberFormat } from '@arbitrary-ui/core/i18n/intl';
	import { optionsAt, settings, type Reveal } from './context';
	import ContextMenu from './ContextMenu.svelte';
	import GoToMenu from './GoToMenu.svelte';
	import BoxTable from './BoxTable.svelte';
	import type { MenuItem } from './menu';
	import { copyText } from './clipboard';
	import { EACH, pathPattern, type Path } from '@arbitrary-ui/core/infer/aui';
	import { parseJson } from '@arbitrary-ui/core/infer/json';
	import { objectsUnder, type Unnested } from '@arbitrary-ui/core/infer/unnest';
	import { parsedFiles } from '@arbitrary-ui/core/infer/schema-refs';
	import { refersElsewhere, refOf } from '@arbitrary-ui/core/infer/refs';
	import {
		allowedRange,
		allowedValues,
		declaredFields,
		namesFields,
		requiredFields,
		schemaAt,
		takesOthers
	} from '@arbitrary-ui/core/infer/schema-walk';
	import {
		load as loadSetting,
		save as saveSetting
	} from '@arbitrary-ui/core/input/storage';
	import { SchemaCheck } from './schema-check.svelte';
	import { branchNames } from './variants';
	import IconFit from '~icons/lucide/shrink';
	import IconMinus from '~icons/lucide/minus';
	import IconPlus from '~icons/lucide/plus';
	import IconRefersTo from '~icons/lucide/arrow-right';
	import IconUsedBy from '~icons/lucide/arrow-left';
	import {
		BOX_WIDTH,
		HEADER_HEIGHT,
		ROW_HEIGHT,
		matchAt,
		firstPlace,
		rowPattern,
		shapesUnder,
		shapeOfMatch,
		type Row,
		type ChipSpec,
		firstShapes,
		layOut,
		refTargets,
		type Box,
		type MergedShape,
		type RefTargets,
		type StructureMatch
	} from './structure-layout';
	import {
		DataModel,
		dataMatchAt,
		firstDataShapes,
		layOutData,
		valueAtPlace,
		groupPlaces,
		placeLabel,
		type Place
	} from './data-layout';

	/**
	 * Shows the document's structure as boxes: one per kind of object, a list's items merged into one,
	 * each field with what its values look like. Its size follows how complex the document is, not
	 * how big, so a file of 100,000 rows draws as a handful of boxes.
	 */
	let {
		value,
		find: shared,
		locale,
		reveal,
		markPaths = false,
		schema,
		schemaFiles = {}
	}: {
		/** Holds the data's JSON Schema as text: given, the reader may lay it over the structure. */
		schema?: string;
		/** Holds the files its `$ref`s reach, by path from its folder (schemaFiles in core reads them). */
		schemaFiles?: Record<string, string>;
		value: unknown;
		/** Sets how numbers are written; unset, as the page's settings say (see RenderSettings). */
		locale?: string;
		/** Takes a find shared with other views of the document, which its host gives the document to: this view marks its matches and follows it. */
		find?: DocumentFind;
		/** Holds a place in the document to point at: the box that draws it opens, comes into view and marks the row. */
		reveal?: Reveal;
		/**
		 * Gives an Alt+clicked row the path (`data-path`) of the first place it stands for, for a host
		 * with the document's text to show it there; its menu offers the same.
		 */
		markPaths?: boolean;
	} = $props();

	const structure = $derived(structureOf(value));
	/** Holds the shapes drawn as boxes: the first levels, then what the reader opens. */
	const drawn = new SvelteSet<MergedShape>();
	/** Holds boxes opened to show every row. */
	const allRows = new SvelteSet<MergedShape>();
	/** Holds rows a search's match brought into a box past its first ones. */
	const alsoRows = new SvelteMap<MergedShape, Set<string>>();
	$effect.pre(() => {
		const s = structure;
		untrack(() => {
			drawn.clear();
			allRows.clear();
			alsoRows.clear();
			for (const shape of firstShapes(s)) drawn.add(shape);
		});
	});

	// The data drawn, not its structure: a box per object, opened one at a time, a reference leading
	// to what it points to. The reader picks which; the choice is kept.
	const MODE_KEY = 'arbitrary-ui:structure-mode';
	let mode = $state<'structure' | 'data'>(
		loadSetting(MODE_KEY) === 'data' ? 'data' : 'structure'
	);
	$effect(() => saveSetting(MODE_KEY, mode));
	const model = $derived(new DataModel(value));
	/** Holds the data's boxes drawn, what its "used by"s opened beside each, and those showing every row. */
	const dataDrawn = new SvelteSet<MergedShape>();
	const usedByOpen = new SvelteMap<MergedShape, Place[]>();
	const dataAllRows = new SvelteSet<MergedShape>();
	/** Holds where the data's boxes start: the top, or an object the reader picked by name. */
	let start = $state.raw<Place>([]);
	/** Starts the data's boxes at `from`, with its first few opened, nothing else drawn. */
	function startAt(m: DataModel, from: Place) {
		start = from;
		dataDrawn.clear();
		usedByOpen.clear();
		dataAllRows.clear();
		for (const shape of firstDataShapes(m, from)) dataDrawn.add(shape);
	}
	$effect.pre(() => {
		const m = model;
		untrack(() => startAt(m, []));
	});
	/** Picks the boxes drawn, and those showing every row, of the drawing shown. */
	const open = $derived(mode === 'data' ? dataDrawn : drawn);
	const openAllRows = $derived(mode === 'data' ? dataAllRows : allRows);
	/** Finds where the drawing shown draws a place in the document. */
	const matchFor = (path: Path) =>
		mode === 'data'
			? dataMatchAt(model, path, start)
			: matchAt(structure, path);
	/** Lists what the data's references point to, where the diagram may start; read only in the data. */
	const targets = $derived(mode === 'data' ? model.targets() : []);
	/** Holds where the "Go to…" picker is open. */
	let goToAt = $state.raw<{ x: number; y: number }>();
	/** Starts the diagram at a picked object, fits it, and selects its box for the keyboard. */
	async function goToPlace(place: Place) {
		startAt(model, place);
		selected = undefined;
		trail = [];
		moved = false;
		await tick();
		fit();
		if (boxes[0]) selectAt(boxes[0], -1);
		pane?.focus({ preventScroll: true });
	}
	// The schema laid over the structure, while the reader has it on: what it names, requires and
	// allows at each box and row, and what its check finds in the data. Off, nothing of it runs.
	const OVERLAY_KEY = 'arbitrary-ui:structure-schema';
	let overlay = $state(loadSetting(OVERLAY_KEY) === 'on');
	$effect(() => saveSetting(OVERLAY_KEY, overlay ? 'on' : 'off'));
	const hasSchema = $derived(!!schema?.trim());
	/** Finds what the schema says at a pattern; unset while the overlay is off, or the schema doesn't parse. */
	const schemaPlace = $derived.by(() => {
		if (!overlay || mode === 'data' || !schema?.trim()) return undefined;
		try {
			return schemaAt(parseJson(schema), parsedFiles(schemaFiles));
		} catch {
			return undefined;
		}
	});
	/** Checks the data against the schema, as the preview does: only while the overlay shows. */
	const check = new SchemaCheck();
	$effect(() => {
		if (schemaPlace) check.run(value, schema, schemaFiles);
		else check.run(value, undefined);
	});
	$effect(() => () => check.stop());

	const s = settings();
	const numbersIn = $derived(locale ?? s.format.locale);
	const n = (x: number) => formatCount(x, numbersIn);
	const percent = $derived(numberFormat(numbersIn, { style: 'percent' }));

	/** Lists, for each shape drawn under a `oneOf`, the forms the schema offers there (named, with their fields) and those the data takes. */
	const kinds = $derived.by(() => {
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const byShape = new Map<
			MergedShape,
			{ names: string[]; fields: string[][]; used: Set<number> }
		>();
		const variants = schemaPlace ? check.variants : undefined;
		for (const [key, v] of variants ?? []) {
			const path = JSON.parse(key) as Path;
			const m = matchAt(structure, path);
			const shape = m && shapeOfMatch(m);
			if (!shape) continue;
			const k = byShape.get(shape) ?? {
				names: branchNames(s, path, v.branches),
				fields: v.branches.map((b) => b.fields),
				used: new Set<number>()
			};
			for (const i of v.matched) k.used.add(i);
			byShape.set(shape, k);
		}
		return byShape;
	});
	/** Lists the forms of a shape's `oneOf` no value takes, each drawn beside it, faded. */
	const unusedForms = (shape: MergedShape) => {
		const k = kinds.get(shape);
		if (!k) return [];
		return k.names.flatMap((name, i) =>
			k.used.has(i) ? [] : [{ name, fields: k.fields[i] }]
		);
	};

	const boxes = $derived(
		mode === 'data'
			? layOutData(model, {
					drawn: dataDrawn,
					allRows: dataAllRows,
					usedBy: usedByOpen,
					start,
					chips: chipsOf
				})
			: layOut(structure, drawn, allRows, alsoRows, {
					absent:
						schemaPlace
						&& ((p) => {
							const at = schemaPlace(p);
							return at ? declaredFields(at) : [];
						}),
					forms: schemaPlace && unusedForms,
					chips: chipsOf
				})
	);

	/** Limits the values a row shows as chips: past it, a field holds names, not a short list. */
	const MAX_CHIPS = 12;
	/**
	 * Lists the values a row shows as chips, colored as the preview colors them: with the schema over
	 * the structure, every value it allows (those the data doesn't hold faded) and any the data holds
	 * that it doesn't; else the field's own few values, where the preview shows them as chips.
	 */
	function chipsOf(
		box: Box,
		row: Row,
		pattern: Path
	): { list: ChipSpec[]; below?: boolean } | undefined {
		const v = row.field.values;
		if (row.absent || !v.top || v.number || v.boolean || v.dates)
			return undefined;
		const key = row.key || box.key;
		const parent = v.sample?.parent;
		const tone = (text: string) => {
			const f = formatValue(key, text, parent, s.format);
			return f.kind === 'chip' ? f.tone : undefined;
		};
		const held = [...v.top.keys()];
		const at = schemaPlace?.(pattern);
		const allowed = at && allowedValues(at)?.map(String);
		// The schema's values sit beside its notes on the row's line: below it, on lines of their own.
		if (allowed && allowed.length <= MAX_CHIPS)
			return {
				below: true,
				list: [
					...allowed.map((text) => ({
						text,
						tone: tone(text),
						...(!v.top!.has(text) && { unused: true })
					})),
					...held
						.filter((h) => !allowed.includes(h))
						.map((text) => ({ text, tone: tone(text), stray: true }))
				]
			};
		// A list's own row reads as the list it is (chips, where the preview shows them so).
		const kind = row.key
			? mergedFieldKind(key, row.field, s.format)
			: fieldKind(key, parent, undefined, s.format, undefined);
		if (held.length > MAX_CHIPS || kind !== 'chip') return undefined;
		return { list: held.map((text) => ({ text, tone: tone(text) })) };
	}

	/** Writes what a box is, after its key: `object`, `100,000 items`, `map · 1,042 keys`. */
	function headline(box: Box): string {
		const s = box.shape;
		if (s.kind === 'list')
			return t('structure.items', { count: s.items, n: n(s.items) });
		if (s.kind === 'map')
			return t('structure.mapKeys', { count: s.keys, n: n(s.keys) });
		return s.count > 1
			? t('structure.objects', { count: s.count, n: n(s.count) })
			: t('structure.object');
	}

	/** Says what a chip the schema set apart means; nothing for one of the data's own. */
	function chipTip(c: ChipSpec) {
		if (c.unused) return t('structure.chipUnused');
		if (c.stray) return t('structure.chipStray');
		return undefined;
	}

	/** Colors a row's values by what they are, as code is colored: numbers, true or false, dates, a few words. */
	function valueClass(f: Field) {
		const v = f.values;
		if (v.number && !v.string && !v.boolean) return 'number';
		if (v.boolean && !v.string && !v.number) return 'boolean';
		if (v.dates) return 'date';
		if (v.string && v.top && v.top.size <= 5) return 'string';
		return '';
	}

	/** Describes what a field's values look like: its types, and a range or a few values. */
	function summary(f: Field, key: string | undefined): string {
		const v = f.values;
		const parts: string[] = [];
		if (f.object)
			parts.push(
				t('structure.fields', {
					count: f.object.fields.size,
					n: n(f.object.fields.size)
				})
			);
		if (f.list)
			parts.push(
				t('structure.items', { count: f.list.items, n: n(f.list.items) })
			);
		if (f.map)
			parts.push(
				t('structure.mapKeys', { count: f.map.keys, n: n(f.map.keys) })
			);
		// One value says itself; several are described, not listed: a list of names or titles doesn't
		// fit a box's row. A short list of categories shows as chips instead (chipsOf).
		const one = v.top?.size === 1 ? [...v.top.keys()][0] : undefined;
		if (v.string) {
			if (v.dates) parts.push(t('structure.dates'));
			else if (one !== undefined && v.number === 0 && v.boolean === 0)
				parts.push(one);
			else
				parts.push(
					v.minLength === v.maxLength
						? t('structure.textOf', {
								count: v.minLength!,
								n: n(v.minLength!)
							})
						: t('structure.text', {
								min: n(v.minLength!),
								max: n(v.maxLength!)
							})
				);
		}
		// Numbers read as the preview reads them: a port, year or id unseparated.
		const plain =
			v.number > 0
			&& key !== undefined
			&& formatValue(key, v.min, v.sample?.parent, s.format).kind === 'plain';
		const num = (x: number) => (plain ? String(x) : n(x));
		const few = fewNumbers(v);
		if (few) parts.push(few.map(num).join(' · '));
		else if (v.number)
			parts.push(
				v.min === v.max
					? num(v.min!)
					: t('structure.range', { min: num(v.min!), max: num(v.max!) })
			);
		// One boolean says itself, as one text or number does.
		const sampled = v.sample?.value;
		if (v.boolean === 1 && typeof sampled === 'boolean')
			parts.push(String(sampled));
		else if (v.boolean) parts.push(t('structure.booleans'));
		if (v.null) parts.push('null');
		// Only where some values repeat: "6 unique" of 6 says nothing.
		if (!few && v.top && v.top.size > 1 && v.top.size < v.string + v.number)
			parts.push(
				t('structure.distinct', { count: v.top.size, n: n(v.top.size) })
			);
		return parts.join(' · ');
	}

	/** Most numbers a field may hold to be listed rather than given as a range. */
	const FEW_NUMBERS = 3;

	/**
	 * Lists a numbers-only field's values in order where there are two or three: two ports are two
	 * ports, not every number between them.
	 */
	function fewNumbers(v: Field['values']): number[] | undefined {
		if (!v.number || v.string || !v.top) return undefined;
		if (v.top.size < 2 || v.top.size > FEW_NUMBERS) return undefined;
		return [...v.top.keys()].map(Number).sort((a, b) => a - b);
	}

	/** Gives the share of the box's objects holding a field, where not all do. */
	function fill(f: Field, over: number) {
		if (f.count >= over) return undefined;
		// A rare field isn't 0%.
		return f.count / over < 0.01
			? `<${percent.format(0.01)}`
			: percent.format(f.count / over);
	}

	// Lets the drawing pan and zoom: it is moved and scaled as a whole.
	let pane = $state<HTMLElement>();
	let scale = $state(1);
	let dx = $state(16);
	let dy = $state(16);
	const width = $derived(Math.max(0, ...boxes.map((b) => b.x + BOX_WIDTH)));
	const height = $derived(Math.max(0, ...boxes.map((b) => b.y + b.height)));

	/** Smaller than this, a box's text can't be read: the drawing then starts at the top box. */
	const MIN_FIT = 0.6;
	/**
	 * Fits the whole drawing in the pane, where it fits at a size that can be read; else at the
	 * smallest such size, from its top left where the top box is in view so, else with the top box in the middle.
	 */
	function fit() {
		if (!pane || !width) return;
		const r = pane.getBoundingClientRect();
		const whole = Math.min(1, (r.width - 32) / width, (r.height - 32) / height);
		scale = Math.max(MIN_FIT, whole);
		if (whole >= MIN_FIT) {
			dx = (r.width - width * scale) / 2;
			dy = Math.max(16, (r.height - height * scale) / 2);
			return;
		}
		const top = boxes[0];
		dx = 16;
		// The drawing's top at the pane's, where the top box is in view so (stairs run down from it);
		// else the top box in the middle, its children above and below it.
		const below = 16 + (top.y + top.height) * scale <= r.height - 16;
		dy = below ? 16 : r.height / 2 - (top.y + top.height / 2) * scale;
	}
	/** Marks that the reader moved the drawing (panned, zoomed, or brought a box into view): it stays put then. */
	let moved = false;
	// Fits the drawing to the pane when a document is shown.
	$effect(() => {
		void [structure, mode];
		moved = false;
		requestAnimationFrame(fit);
	});
	// Fits it again while the reader hasn't moved it: the pane resized (a pane opened beside it),
	// or the schema laid over it changed its boxes' heights.
	$effect(() => {
		void [paneWidth, paneHeight, overlay];
		if (!moved) requestAnimationFrame(fit);
	});

	function zoomAt(factor: number, x: number, y: number) {
		moved = true;
		const next = Math.min(3, Math.max(0.1, scale * factor));
		dx = x - ((x - dx) * next) / scale;
		dy = y - ((y - dy) * next) / scale;
		scale = next;
	}
	function onwheel(e: WheelEvent) {
		e.preventDefault();
		const r = pane!.getBoundingClientRect();
		zoomAt(Math.exp(-e.deltaY / 500), e.clientX - r.left, e.clientY - r.top);
	}
	let drag: { x: number; y: number } | undefined;
	function onpointerdown(e: PointerEvent) {
		if (e.button === 0) selectUnder(e.target as Element);
		if ((e.target as Element).closest('button')) return;
		if (e.button !== 0) return;
		pointed = undefined;
		// Alt+click goes to the host, by the row's data-path: no pan, whose pointer capture would
		// take the click from the row.
		if (e.altKey) {
			if (markPaths) markPlace(e.target as Element);
			return;
		}
		drag = { x: e.clientX - dx, y: e.clientY - dy };
		(e.currentTarget as Element).setPointerCapture(e.pointerId);
	}
	function onpointermove(e: PointerEvent) {
		if (!drag) return;
		moved = true;
		dx = e.clientX - drag.x;
		dy = e.clientY - drag.y;
	}
	const center = (factor: number) => {
		const r = pane!.getBoundingClientRect();
		zoomAt(factor, r.width / 2, r.height / 2);
	};

	/** Holds the box just brought into view, flashed. */
	let flashed = $state<number>();
	/** Moves the drawing so `box` is in the middle of the pane, and flashes it. */
	function show(box: Box) {
		moved = true;
		const r = pane!.getBoundingClientRect();
		dx = r.width / 2 - (box.x + BOX_WIDTH / 2) * scale;
		dy = r.height / 2 - (box.y + box.height / 2) * scale;
		flashed = undefined;
		requestAnimationFrame(() => (flashed = box.id));
	}

	// Searches the document, every value and field name, each match counted at the row that
	// draws it. A shared find steps through the matches; this view's own, through the rows.
	// svelte-ignore state_referenced_locally
	const find = shared ?? new DocumentFind();
	$effect(() => {
		if (shared) return;
		const v = value;
		untrack(() => find.setDocument(v));
	});
	/** Counts matches per row, by the shape of its box ('' for a box's own key), and the rows in the order found. */
	const tally = $derived.by(() => {
		// Made anew with each reply and not changed after: not state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const byBox = new Map<MergedShape, Map<string, number>>();
		const rows: StructureMatch[] = [];
		for (const p of find.found?.places.values() ?? []) {
			const m = matchFor(p.path);
			if (!m) continue;
			const box = m.path.at(-1)!;
			// eslint-disable-next-line svelte/prefer-svelte-reactivity
			const counts = byBox.get(box) ?? new Map<string, number>();
			byBox.set(box, counts);
			const row = m.row ?? '';
			if (!counts.has(row)) rows.push(m);
			counts.set(row, (counts.get(row) ?? 0) + p.count);
		}
		return { byBox, rows };
	});
	const hitsAt = (box: Box, row: string) =>
		tally.byBox.get(box.shape)?.get(row) ?? 0;
	/** Holds this view's own match in view, by its place in `tally.rows`. */
	let at = $state<number>();
	$effect(() => {
		void [find.query, find.regex];
		untrack(() => (at = undefined));
	});
	// Its own search goes to its first row as soon as it is found.
	$effect(() => {
		if (!shared && at === undefined && tally.rows.length)
			untrack(() => inBackground(go(0)));
	});
	/** Holds the shared find's match in view, as this view draws it. */
	let followed = $state.raw<StructureMatch>();
	$effect(() => {
		const c = shared?.current;
		if (!c) return;
		untrack(() => {
			followed = matchFor(c.path);
			if (followed) inBackground(goTo(followed));
		});
	});
	/** Picks the match in view: the shared find's, followed, or this view's own. */
	const current = $derived.by(() => {
		if (shared) return followed;
		return at === undefined ? undefined : tally.rows[at];
	});
	const isCurrent = (box: Box, row: string) =>
		current?.path.at(-1) === box.shape && (current.row ?? '') === row;
	/** Picks a row's or header's background: the match in view, another match, or its own. */
	function tint(box: Box, row: string, own: string) {
		if (isCurrent(box, row)) return 'au-structure-current current';
		if (isPointed(box, row)) return 'au-structure-pointed pointed';
		if (hitsAt(box, row)) return 'au-structure-match match';
		return own;
	}

	/** Opens the boxes that lead to a match, every row of its own, and brings it into view. */
	async function go(i: number) {
		const n = tally.rows.length;
		if (!n) return;
		at = wrapIndex(i, n);
		await goTo(tally.rows[at]);
	}
	/** Opens the boxes that lead to `m`, every row of its own, and brings it into view. */
	async function goTo(m: StructureMatch) {
		for (const shape of m.path) open.add(shape);
		const shape = m.path.at(-1)!;
		// A row far down a long box joins its first ones, rather than opening all of them.
		if (m.row !== undefined)
			alsoRows.set(shape, new Set([...(alsoRows.get(shape) ?? []), m.row]));
		await tick();
		const box = boxes.find((b) => b.shape === shape);
		if (box) show(box);
	}
	/** Says its own box's status: as every box says it, of rows. */
	const status = $derived.by(() => {
		if (!find.found) return '';
		return findStatus({
			searching: find.searching,
			total: tally.rows.length,
			at,
			format: n
		});
	});

	// Shows the minimap: every box drawn, small, and the part of the drawing the pane shows.
	let paneWidth = $state(0);
	let paneHeight = $state(0);
	const MAP_WIDTH = 180;
	const MAP_HEIGHT = 120;
	const mapScale = $derived(
		width && height ? Math.min(MAP_WIDTH / width, MAP_HEIGHT / height) : 0
	);
	/** Tells whether the minimap shows: only when the drawing doesn't fit the pane, else there is nothing to find on it. */
	const mapShown = $derived(
		boxes.length > 1
			&& (width * scale > paneWidth || height * scale > paneHeight)
	);
	/** Moves the drawing so the minimap's point under the pointer is in the middle of the pane. */
	function onmappointer(e: PointerEvent) {
		if (e.type === 'pointermove' && !e.buttons) return;
		if (e.type === 'pointerdown')
			(e.currentTarget as Element).setPointerCapture(e.pointerId);
		const r = (e.currentTarget as Element).getBoundingClientRect();
		const x = (e.clientX - r.left) / mapScale;
		const y = (e.clientY - r.top) / mapScale;
		moved = true;
		dx = paneWidth / 2 - x * scale;
		dy = paneHeight / 2 - y * scale;
	}

	/** Counts the values that break the schema, by the shape of the box that lists them and its row ('' for the box's own). */
	const breaks = $derived.by(() => {
		// Made anew with each check and not changed after: not state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const byBox = new Map<MergedShape, Map<string, number>>();
		const found = schemaPlace ? check.result : undefined;
		for (const [key, errors] of found?.at ?? []) {
			const m = matchAt(structure, JSON.parse(key) as Path);
			const box = m?.path.at(-1);
			if (!m || !box) continue;
			// eslint-disable-next-line svelte/prefer-svelte-reactivity
			const counts = byBox.get(box) ?? new Map<string, number>();
			byBox.set(box, counts);
			counts.set(m.row ?? '', (counts.get(m.row ?? '') ?? 0) + errors.length);
		}
		return byBox;
	});
	const breaksAt = (box: Box, row: string) =>
		breaks.get(box.shape)?.get(row) ?? 0;

	/** Says how many of its forms a box's values take, and names the rest. */
	function kindsOf(box: Box) {
		const k = kinds.get(box.shape);
		if (!k) return undefined;
		const used = k.names.filter((_, i) => k.used.has(i));
		const rest = k.names.filter((_, i) => !k.used.has(i));
		return {
			text: t('structure.kinds', {
				count: k.names.length,
				n: n(k.names.length),
				used: n(used.length)
			}),
			tip: rest.length
				? t('structure.kindsTitle', {
						used: used.join(', '),
						unused: rest.join(', ')
					})
				: t('structure.kindsAllTitle', { used: used.join(', ') })
		};
	}

	/** Says what the schema says of a row that the data alone doesn't: not named by it, or how much of what it allows the data uses. */
	function schemaNote(
		box: Box,
		row: Row
	): { text: string; tip: string; warn?: boolean } | undefined {
		if (!schemaPlace || row.absent || !row.key) return undefined;
		const own = schemaPlace(rowPattern(boxes, box));
		if (
			own
			&& namesFields(own)
			&& !takesOthers(own)
			&& !declaredFields(own).includes(row.key)
		)
			return {
				text: t('structure.unnamed'),
				tip: t('structure.unnamedTitle'),
				warn: true
			};
		const at = schemaPlace(rowPattern(boxes, box, row.key));
		if (!at) return undefined;
		const v = row.field.values;
		const allowed = allowedValues(at);
		if (allowed && v.top) {
			const names = allowed.map(String);
			const unused = names.filter((a) => !v.top!.has(a));
			return {
				text: t('structure.allowedUsed', {
					count: names.length,
					n: n(names.length),
					used: n(names.length - unused.length)
				}),
				tip: unused.length
					? t('structure.allowedTitle', {
							allowed: names.join(', '),
							unused: unused.join(', ')
						})
					: t('structure.allowedAllTitle', { allowed: names.join(', ') })
			};
		}
		const range = allowedRange(at);
		if (range && v.number) {
			const end = (x: number | undefined) => (x === undefined ? '…' : n(x));
			return {
				text: t('structure.allowedRange', {
					min: end(range.min),
					max: end(range.max)
				}),
				tip: t('structure.rangeTitle', {
					min: end(range.min),
					max: end(range.max),
					from: n(v.min!),
					to: n(v.max!)
				})
			};
		}
		return undefined;
	}

	/** Says that the schema requires a row's field, and how many objects lack it; undefined where none do. */
	function requiredGap(box: Box, row: Row): string | undefined {
		if (!schemaPlace || !row.key) return undefined;
		const own = schemaPlace(rowPattern(boxes, box));
		if (!own || !requiredFields(own).includes(row.key)) return undefined;
		const lack = box.over - row.field.count;
		return lack > 0
			? t('structure.requiredMissing', { count: lack, n: n(lack) })
			: undefined;
	}

	/** Holds the row pointed at from elsewhere (reveal), marked until the next click on the drawing. */
	let pointed = $state.raw<StructureMatch>();
	$effect(() => {
		if (!reveal) return;
		const { path } = reveal;
		untrack(() => {
			const m = matchFor(path);
			if (!m) return;
			pointed = m;
			inBackground(goTo(m));
		});
	});
	const isPointed = (box: Box, row: string) =>
		pointed?.path.at(-1) === box.shape && (pointed.row ?? '') === row;

	/** Finds the box and row under an element of the drawing: a row, or a box's header (no row). */
	function placeOf(el: Element) {
		const at = el.closest<HTMLElement>('[data-box]');
		const box = at && boxes[Number(at.dataset.box)];
		// A form no value takes has no place in the document to show or copy.
		if (!at || !box || box.form !== undefined) return undefined;
		return { el: at, box, row: at.dataset.row };
	}
	/** Puts on a row (or header) the path of the first place in the document it stands for, for Alt+click. */
	function markPlace(target: Element) {
		const p = placeOf(target);
		if (!p) return undefined;
		const place = firstPlace(value, rowPattern(boxes, p.box, p.row));
		if (place) p.el.dataset.path = JSON.stringify(place);
		else delete p.el.dataset.path;
		return place && p.el;
	}

	let menu = $state.raw<{
		x: number;
		y: number;
		box: Box;
		row?: string;
		el: HTMLElement;
	}>();
	function oncontextmenu(e: MouseEvent) {
		const p = placeOf(e.target as Element);
		if (!p) return;
		e.preventDefault();
		selectUnder(e.target as Element);
		menu = { x: e.clientX, y: e.clientY, ...p };
	}
	/** Finds the shape a row's or header's Expand all and Collapse all act on: what it holds, drawn or not. */
	function shapeAt(box: Box, row: string | undefined) {
		if (row === undefined) return box.shape;
		const r = box.rows.find((x) => x.key === row);
		if (!r || r.back !== undefined) return undefined;
		return (
			r.closed ?? (r.child === undefined ? undefined : boxes[r.child].shape)
		);
	}
	const menuItems = $derived.by((): MenuItem[] => {
		if (!menu) return [];
		const { box, row, el } = menu;
		const pattern = pathPattern(rowPattern(boxes, box, row));
		const shape = shapeAt(box, row);
		return [
			{ title: pattern },
			...(markPaths
				? [
						{
							label: t('structure.showInText'),
							shortcut: 'Alt+click',
							// The host shows an Alt+click's place in its text: the same click, made here.
							onclick: () => altClick(el)
						}
					]
				: []),
			// The data has no end below a box to expand to: it collapses what is drawn.
			...(shape && mode === 'structure'
				? [
						{
							label: t('structure.expandAll'),
							onclick: () => {
								for (const s of shapesUnder(shape)) drawn.add(s);
							}
						}
					]
				: []),
			...(shape
				? [
						{
							label: t('structure.collapseAll'),
							onclick: () => {
								// A header keeps its own box: what hangs from it goes.
								const under =
									mode === 'data' ? drawnUnder(box, row) : shapesUnder(shape);
								for (const s of under) if (s !== box.shape) open.delete(s);
								if (mode === 'data')
									for (const s of [box.shape, ...under]) usedByOpen.delete(s);
							}
						}
					]
				: []),
			...(asTable(box, row)
				? [
						{
							label: t('structure.openAsTable'),
							onclick: () => openAsTable(box)
						}
					]
				: []),
			{ separator: true },
			{
				label: t('structure.copyPath'),
				onclick: () => {
					copyText(pattern, el);
				}
			}
		];
	});

	/** Holds the table a box's objects are open in. */
	let boxTable = $state.raw<{
		name: string;
		found: Unnested;
		path: Path;
	}>();
	/** Tells whether a box's header offers its objects as a table: a box of the structure that stands for several. */
	const asTable = (box: Box, row: string | undefined) =>
		row === undefined
		&& mode === 'structure'
		&& box.over > 1
		&& (box.shape.kind === 'object'
			|| (box.shape.kind === 'list' ? box.shape.item : box.shape.value).object
				!== undefined);
	function openAsTable(box: Box) {
		const pattern = rowPattern(boxes, box);
		boxTable = {
			name: box.key ?? '',
			found: objectsUnder(value, pattern, {
				top: t('structure.topLevel'),
				titleAt: (list) => optionsAt(s, list)?.title
			}),
			// The list they are the items of, so an option on `$.orders[].status` reaches its column.
			path: pattern.at(-1) === EACH ? pattern.slice(0, -1) : pattern
		};
	}

	/** Says where one reference of the data points: the box it leads to, by name. */
	const refersTo = (name: string) =>
		t('structure.refersTo', { name, count: 0, n: n(0) });
	/** Says where a reference of the data leads, as an option writes the place, or that it leads to another file or nowhere. */
	function targetTip(target: NonNullable<Row['target']>): string {
		if (target.place) return placeLabel(target.place);
		return t(
			refersElsewhere(target.name)
				? 'structure.refersOutsideTitle'
				: 'structure.refersMissingTitle',
			{ count: 1, n: n(1) }
		);
	}

	/** Lists the places that refer to the object a box of the data draws: what its "used by" offers. */
	function referrersOf(box: Box): Place[] {
		if (mode !== 'data' || !box.place) return [];
		return model.referrers(valueAtPlace(value, box.place));
	}
	/** Limits the places a "used by" menu lists. */
	const MAX_USED_BY = 200;
	/** Holds the open "used by" menu: where, and its lines. */
	let usedByMenu = $state.raw<{ x: number; y: number; items: MenuItem[] }>();
	/**
	 * Opens the menu of the places that refer to a box's object, each drawn beside it when picked:
	 * grouped by the pattern they share (`paths › … › get › responses › 200 › …`), the biggest group
	 * first, each place named by what tells it apart in its group.
	 */
	function openUsedBy(e: MouseEvent, box: Box, referrers: Place[]) {
		// Centered under the box, so the places line up with what they refer to.
		const at =
			(e.currentTarget as Element).closest('.au-structure-box')
			?? (e.currentTarget as Element);
		const r = at.getBoundingClientRect();
		const items: MenuItem[] = [
			{
				title: t('structure.usedByHeading', {
					count: referrers.length,
					n: n(referrers.length)
				})
			}
		];
		let lines = 0;
		for (const g of groupPlaces(structure, referrers)) {
			if (lines >= MAX_USED_BY) break;
			items.push({ separator: true });
			if (g.label) items.push({ title: `${g.label} · ${n(g.places.length)}` });
			for (const p of g.places.slice(0, MAX_USED_BY - lines))
				items.push({
					label: p.label,
					onclick: () => inBackground(showReferrer(box, p.place))
				});
			lines += g.places.length;
		}
		usedByMenu = { x: r.left + r.width / 2, y: r.bottom + 4, items };
	}
	/**
	 * Draws a place that refers to a box's object beside it, from its header, and selects the row
	 * that refers; Left comes back. The box drawn is the object holding the reference: the response
	 * whose `schema` is `{ "$ref": … }`, not the reference itself.
	 */
	async function showReferrer(box: Box, p: Place) {
		const own = refOf(valueAtPlace(value, p)) !== undefined;
		const holder = own ? p.slice(0, -1) : p;
		const rowKey = own ? String(p.at(-1)) : '$ref';
		const from = selected;
		if (holder.length)
			usedByOpen.set(box.shape, [...(usedByOpen.get(box.shape) ?? []), holder]);
		await tick();
		const key = JSON.stringify(holder);
		const at = boxes.find((b) => JSON.stringify(b.place) === key);
		if (!at) return;
		if (from) trail.push(from);
		show(at);
		selectAt(
			at,
			at.rows.findIndex((r) => r.key === rowKey)
		);
	}

	/** Lists the shapes of the boxes drawn below a box (or below one of its rows), as they hang now. */
	function drawnUnder(box: Box, row: string | undefined): MergedShape[] {
		const r =
			row === undefined ? undefined : box.rows.findIndex((x) => x.key === row);
		// Made and read in one call: not state.
		// eslint-disable-next-line svelte/prefer-svelte-reactivity
		const under = new Set<number>();
		for (const b of boxes) {
			const f = b.from;
			if (!f) continue;
			if (
				under.has(f.box)
				|| (f.box === box.id && (r === undefined || f.row === r))
			)
				under.add(b.id);
		}
		return [...under].map((id) => boxes[id].shape);
	}

	// Selects a row or a box's header by click, then moves by keyboard: up and down through a box,
	// right along a row's line to the box it leads to, left back.
	const uid = $props.id();
	/** Names a box's header (row -1) or row for the pane's active descendant. */
	const placeId = (box: Box, row: number) => `${uid}-${box.id}-${row}`;
	/** Holds what is selected, by the box's shape and form (a box's place moves as boxes open) and the row's place in it, -1 its header. */
	interface Selected {
		shape: MergedShape;
		form?: string;
		row: number;
	}
	let selected = $state.raw<Selected>();
	/** Holds where Right came from, for Left to go back to. */
	let trail: Selected[] = [];
	const boxOf = (s: Selected | undefined) =>
		s && boxes.find((b) => b.shape === s.shape && b.form === s.form);
	const selectedBox = $derived(boxOf(selected));
	const isSelected = (box: Box, row: number) =>
		selectedBox === box && selected!.row === row;

	/** Selects a box's header or row, and pans the drawing just enough to show it. */
	function selectAt(box: Box, row: number) {
		selected = { shape: box.shape, form: box.form, row };
		const top = row < 0 ? 0 : box.rows[row].top;
		const tall = row < 0 ? HEADER_HEIGHT : box.rows[row].height;
		const margin = 24;
		const nudge = (at: number, size: number, room: number) =>
			at < margin
				? margin - at
				: Math.min(0, Math.max(room - margin - (at + size), margin - at));
		const x = nudge(dx + box.x * scale, BOX_WIDTH * scale, paneWidth);
		const y = nudge(dy + (box.y + top) * scale, tall * scale, paneHeight);
		if (!x && !y) return;
		moved = true;
		dx += x;
		dy += y;
	}
	/** Selects what a click lands on: a row or header, else nothing. */
	function selectUnder(target: Element) {
		trail = [];
		const at = target.closest<HTMLElement>('[data-index]');
		const box = at && boxes[Number(at.dataset.box)];
		selected = box
			? { shape: box.shape, form: box.form, row: Number(at.dataset.index) }
			: undefined;
	}
	/** Selects the header of the box a row leads to, opening it first where it is put away; Left comes back. */
	async function follow(row: Row) {
		const from = selected!;
		const refs = refsOf(row);
		if (refs) return followRef(refs, from);
		let to = row.back ?? row.child;
		if (row.closed) {
			const shape = row.closed;
			open.add(shape);
			await tick();
			to = boxes.find((b) => b.shape === shape && b.form === undefined)?.id;
		}
		if (to === undefined) return;
		trail.push(from);
		selectAt(boxes[to], -1);
	}
	/** Goes back where Right came from, else to the row that leads into the box. */
	function back(box: Box) {
		const last = boxOf(trail.at(-1));
		const was = trail.pop();
		if (last && was) selectAt(last, was.row);
		else if (box.from) selectAt(boxes[box.from.box], box.from.row);
	}
	/**
	 * Opens the way to the box most of a row's references point to, selects it (or its row, for a
	 * plain field) and brings it into view; Left comes back to `from`.
	 */
	async function followRef(refs: RefTargets, from: Selected | undefined) {
		const to = refs.to[0];
		if (!to) return;
		await goTo(to.match);
		const shape = to.match.path.at(-1);
		const box = boxes.find((b) => b.shape === shape && b.form === undefined);
		if (!box) return;
		if (from) trail.push(from);
		const row = to.match.row;
		selectAt(
			box,
			row === undefined ? -1 : box.rows.findIndex((r) => r.key === row)
		);
	}

	/** Holds each reference row's targets by its pattern, worked out once per document. */
	const refCache = $derived.by(() => {
		void [value, structure];
		// Filled as rows ask, read in the same pass: not state.
		return new Map<string, RefTargets | undefined>();
	});
	/** Finds where a row's references point, for a row whose values are references. */
	function refsOf(row: Row): RefTargets | undefined {
		if (!row.refs) return undefined;
		const key = pathPattern(row.refs);
		if (!refCache.has(key))
			refCache.set(key, refTargets(value, structure, row.refs));
		return refCache.get(key);
	}
	/** Says where a row's references point: the box most do, and how many others. */
	function refText(refs: RefTargets): string {
		const [first, ...rest] = refs.to;
		if (!first)
			return t(
				refs.files ? 'structure.refersOutside' : 'structure.refersMissing'
			);
		return t('structure.refersTo', {
			name: first.name,
			count: rest.length,
			n: n(rest.length)
		});
	}
	/** Tells where else they point, how many go to other files and how many to nowhere, for the row's tooltip. */
	function refTip(refs: RefTargets): string {
		const parts = [
			refs.to.length
				? t('structure.refersToTitle', {
						names: refs.to.map((x) => x.name).join(', ')
					})
				: undefined,
			refs.files
				? t('structure.refersOutsideTitle', {
						count: refs.files,
						n: n(refs.files)
					})
				: undefined,
			refs.broken
				? t('structure.refersMissingTitle', {
						count: refs.broken,
						n: n(refs.broken)
					})
				: undefined
		];
		return parts.filter(Boolean).join(' ');
	}

	/** Opens or puts away what a row holds, as its button does; a reference row goes where it points. */
	function toggle(row: Row) {
		const refs = refsOf(row);
		if (refs) {
			inBackground(followRef(refs, selected));
			return;
		}
		const shape =
			row.closed
			?? (row.child === undefined ? undefined : boxes[row.child].shape);
		if (!shape) return;
		if (row.closed) open.add(shape);
		else open.delete(shape);
	}
	function onkeydown(e: KeyboardEvent) {
		const box = selectedBox;
		if (!box) {
			if (!e.key.startsWith('Arrow') || !boxes.length) return;
			e.preventDefault();
			selectAt(boxes[0], -1);
			return;
		}
		const r = selected!.row;
		const row = r < 0 ? undefined : box.rows[r];
		const el = pane?.querySelector<HTMLElement>(
			`#${CSS.escape(placeId(box, r))}`
		);
		const keys: Record<string, (() => unknown) | undefined> = {
			ArrowUp: () => selectAt(box, Math.max(-1, r - 1)),
			ArrowDown: () => selectAt(box, Math.min(box.rows.length - 1, r + 1)),
			Home: () => selectAt(box, -1),
			End: () => selectAt(box, box.rows.length - 1),
			ArrowRight: row && (() => inBackground(follow(row))),
			ArrowLeft: () => back(box),
			Enter: row && (() => (e.altKey ? altClick(el) : toggle(row))),
			' ': row && (() => toggle(row)),
			Escape: () => (selected = undefined),
			ContextMenu: () => openMenuOn(el),
			F10: e.shiftKey ? () => openMenuOn(el) : undefined
		};
		const act = keys[e.key];
		if (!act) return;
		e.preventDefault();
		e.stopPropagation();
		// A row's button had the keyboard: the drawing takes it, the selection showing where it is.
		if (document.activeElement !== pane) pane?.focus({ preventScroll: true });
		act();
	}
	/** Makes the Alt+click the host shows in its text, on a row or header. */
	function altClick(el: HTMLElement | null | undefined) {
		if (!markPaths || !el) return;
		markPlace(el)?.dispatchEvent(
			new MouseEvent('click', { bubbles: true, altKey: true })
		);
	}
	/** Opens a row's or header's menu under it, as a right-click there would. */
	function openMenuOn(el: HTMLElement | null | undefined) {
		const p = el && placeOf(el);
		if (!p) return;
		const r = el.getBoundingClientRect();
		menu = { x: r.left, y: r.bottom, ...p };
	}

	/** Draws a line from a row's right edge to the child box's header, curved. */
	function edge(child: Box): string {
		const parent = boxes[child.from!.box];
		// What refers to a box hangs from its header ("used by"); anything else from its row.
		const row = parent.rows[child.from!.row] as Row | undefined;
		const x1 = parent.x + BOX_WIDTH;
		const y1 = parent.y + (row ? row.top + ROW_HEIGHT / 2 : HEADER_HEIGHT / 2);
		// Placed below its parent: out of the handle, then down into the child's top.
		if (child.below) {
			const xa = x1 + EDGE_RADIUS * 2;
			return (
				`M${x1},${y1} H${xa - EDGE_RADIUS} Q${xa},${y1} ${xa},${y1 + EDGE_RADIUS}`
				+ ` V${child.y}`
			);
		}
		const x2 = child.x;
		const y2 = child.y + HEADER_HEIGHT / 2;
		const dy = y2 - y1;
		if (Math.abs(dy) < 1) return `M${x1},${y1} H${x2}`;
		// Across, down or up halfway, across again: right angles, their corners rounded.
		const mid = (x1 + x2) / 2;
		const r = Math.min(EDGE_RADIUS, Math.abs(dy) / 2);
		const s = Math.sign(dy);
		return (
			`M${x1},${y1} H${mid - r} Q${mid},${y1} ${mid},${y1 + s * r}`
			+ ` V${y2 - s * r} Q${mid},${y2} ${mid + r},${y2} H${x2}`
		);
	}
	/**
	 * Picks a box's color from the chart palette by its key, so boxes of one name share one (every
	 * `details` alike) in any theme, the color-blind safe one too. The top box has none.
	 */
	function boxTint(box: Box): string | undefined {
		if (box.key === undefined) return undefined;
		let h = 0;
		for (const ch of box.key) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
		return `var(${slotVar(h % MAX_SERIES)})`;
	}
	/** Sets how round a line's corners are. */
	const EDGE_RADIUS = 10;
	/** Sets the size of the handle a line leaves a row from. */
	const HANDLE = 16;
</script>

<!-- How many matches the row or header stands for: a field's name, and its values in every row. -->
{#snippet hitCount(hits: number)}
	<span
		class="au-structure-hits hits"
		use:tooltip={t('find.count', { count: hits, n: n(hits) })}
	>
		{n(hits)}
	</span>
{/snippet}

<!-- A field's few values as chips, colored as the preview colors them; with the schema over the
     structure, the values it allows that the data doesn't hold faded, any it doesn't allow marked. -->
{#snippet chipList(list: readonly ChipSpec[])}
	{#each list as c (c.text)}
		<span
			class="chip"
			class:unused={c.unused}
			class:stray={c.stray}
			use:tooltip={chipTip(c)}
		>
			<Chip
				text={c.text}
				tone={c.tone}
			/>
		</span>
	{/each}
{/snippet}

<!-- Where a reference points: an arrow and the name of what it leads to, and how many other places, if any; the control's label says it in words. -->
{#snippet pointsTo(name: string, more = 0)}
	<IconRefersTo
		class="icon ref-icon"
		aria-hidden="true"
	/>{name}{#if more}<span class="more">+{n(more)}</span>{/if}
{/snippet}

<!-- How many values the row or header stands for break the schema: its check's errors there. -->
{#snippet breakCount(count: number)}
	<span
		class="au-structure-breaks breaks"
		use:tooltip={t('structure.breaks', { count, n: n(count) })}
	>
		✕ {n(count)}
	</span>
{/snippet}

<div class="au-structure structure">
	<!-- Its own icons: it can show without the preview, which brings them. -->
	<IconSprite />
	{#if menu}
		<!-- In the top layer: where it sits in the view doesn't matter. -->
		<ContextMenu
			x={menu.x}
			y={menu.y}
			items={menuItems}
			onclose={() => (menu = undefined)}
		/>
	{/if}
	{#if boxTable}
		<BoxTable
			{...boxTable}
			onclose={() => (boxTable = undefined)}
		/>
	{/if}
	{#if goToAt}
		<GoToMenu
			x={goToAt.x}
			y={goToAt.y}
			{targets}
			atTop={start.length === 0}
			format={n}
			onpick={(place) => inBackground(goToPlace(place))}
			onclose={() => (goToAt = undefined)}
		/>
	{/if}
	{#if usedByMenu}
		<ContextMenu
			x={usedByMenu.x}
			y={usedByMenu.y}
			items={usedByMenu.items}
			centered
			onclose={() => (usedByMenu = undefined)}
		/>
	{/if}
	<!-- The drawing takes the keyboard as a whole, its selected row its active descendant: an
	     application, which Svelte doesn't count as interactive. -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<div
		bind:this={pane}
		bind:clientWidth={paneWidth}
		bind:clientHeight={paneHeight}
		class="pane"
		role="application"
		tabindex="0"
		aria-label={t('structure.drawing')}
		aria-activedescendant={selectedBox && placeId(selectedBox, selected!.row)}
		{onkeydown}
		{onwheel}
		{onpointerdown}
		{onpointermove}
		{oncontextmenu}
		onpointerup={() => (drag = undefined)}
	>
		<div
			class="drawing"
			style:transform="translate({dx}px, {dy}px) scale({scale})"
			style:width="{width}px"
			style:height="{height}px"
		>
			<svg
				class="edges"
				{width}
				{height}
				aria-hidden="true"
			>
				{#each boxes as box (box.id)}
					{#if box.from}
						<path
							d={edge(box)}
							class="edge"
							class:form={box.form !== undefined}
							class:used-by={box.usedBy}
							stroke-width="1.5"
						/>
					{/if}
				{/each}
			</svg>
			{#each boxes as box (box.id)}
				{@const headHits = hitsAt(box, '')}
				{@const forms = kindsOf(box)}
				{@const headBreaks = breaksAt(box, '')}
				{@const referrers = referrersOf(box)}
				<div
					class:form={box.form !== undefined}
					class="au-structure-box box"
					class:au-structure-flash={flashed === box.id}
					style:left="{box.x}px"
					style:top="{box.y}px"
					style:width="{BOX_WIDTH}px"
					style:height="{box.height}px"
				>
					<div
						class="head {tint(box, '', 'subtle')}"
						class:selected={isSelected(box, -1)}
						id={placeId(box, -1)}
						data-box={box.id}
						data-index="-1"
						style:--box-tint={boxTint(box)}
						style:height="{HEADER_HEIGHT}px"
						style:line-height="{HEADER_HEIGHT}px"
					>
						<span class="key">
							{box.key ?? '$'}
						</span>
						{#if headHits}
							{@render hitCount(headHits)}
						{/if}
						<span
							class="aside"
							class:end={!headHits}
							use:tooltip={box.form === undefined
								? undefined
								: t('structure.formNotInDataTitle')}
						>
							{box.form === undefined
								? headline(box)
								: t('structure.formNotInData', { name: box.form })}
						</span>
						{#if referrers.length}
							<!-- What refers to this object: a menu of those places, each drawn beside it when picked. -->
							{@const said = t('structure.usedByTitle', {
								count: referrers.length,
								n: n(referrers.length)
							})}
							<button
								class="link aside used-by"
								aria-label={said}
								use:tooltip={said}
								onclick={(e) => openUsedBy(e, box, referrers)}
							>
								<IconUsedBy
									class="icon ref-icon"
									aria-hidden="true"
								/>{n(referrers.length)}
							</button>
						{/if}
						{#if forms}
							<span
								class="aside schema-note"
								use:tooltip={forms.tip}
							>
								{forms.text}
							</span>
						{/if}
						{#if headBreaks}
							{@render breakCount(headBreaks)}
						{/if}
					</div>
					{#each box.rows as row, r (r)}
						{@const share = row.absent ? undefined : fill(row.field, box.over)}
						{@const hits = hitsAt(box, row.key)}
						{@const rowBreaks = breaksAt(box, row.key)}
						{@const note = schemaNote(box, row)}
						{@const gap = requiredGap(box, row)}
						{@const refs = refsOf(row)}
						<div
							class="row {tint(box, row.key, '')}"
							class:absent={row.absent}
							class:selected={isSelected(box, r)}
							id={placeId(box, r)}
							data-box={box.id}
							data-index={r}
							data-row={row.key}
							style:height="{row.height}px"
						>
							<div
								class="line"
								class:wraps={!!row.chips && !row.chipsBelow && !row.key}
								style:height="{row.chipsBelow ? ROW_HEIGHT : row.height}px"
								style:line-height="{ROW_HEIGHT}px"
							>
								{#if row.key}
									<span class="name">
										<FieldIcon
											kind={refs || row.target
												? 'link'
												: mergedFieldKind(row.key, row.field, s.format)}
										/>{row.key}
									</span>
								{/if}
								{#if refs?.to.length}
									<!-- References: goes to the box they point to, as Right does. -->
									<button
										class="link jump"
										aria-label={refText(refs)}
										use:tooltip={refTip(refs)}
										onclick={() => inBackground(followRef(refs, selected))}
									>
										{@render pointsTo(refs.to[0].name, refs.to.length - 1)}
									</button>
								{:else if refs}
									<span
										class="values"
										use:tooltip={refTip(refs)}
									>
										{refText(refs)}
									</span>
								{:else if row.back !== undefined}
									{@const target = boxes[row.back]}
									<!-- Recursion: points to the box it repeats, and brings it into view. -->
									<button
										class="link jump"
										aria-label={row.target && refersTo(row.target.name)}
										use:tooltip={row.target
											? targetTip(row.target)
											: summary(row.field, row.key || box.key)}
										onclick={() => show(target)}
									>
										{#if row.target}
											{@render pointsTo(row.target.name)}
										{:else}
											{t('structure.sameAs', { name: target.key ?? '$' })}
										{/if}
									</button>
								{:else if row.closed || row.child !== undefined}
									{@const shape = row.closed ?? boxes[row.child!].shape}
									<!-- Draws the box it leads to, or puts it and what hangs from it away; the handle on the box's edge does the same. -->
									<button
										class="link jump"
										aria-expanded={!row.closed}
										aria-label={row.target && refersTo(row.target.name)}
										use:tooltip={row.target
											? targetTip(row.target)
											: summary(row.field, row.key || box.key)}
										onclick={() =>
											row.closed ? open.add(shape) : open.delete(shape)}
									>
										{#if row.target}
											{@render pointsTo(row.target.name)}
										{:else}
											{summary(row.field, row.key || box.key)}
										{/if}
									</button>
								{:else if row.target}
									<!-- A reference to another file, or to a place this one doesn't have: named, leading nowhere. -->
									<span
										class="values"
										use:tooltip={targetTip(row.target)}
									>
										{row.target.name}
									</span>
								{:else if row.absent && box.form === undefined}
									<span
										class="values"
										use:tooltip={t('structure.notInDataTitle')}
									>
										{t('structure.notInData')}
									</span>
								{:else if row.chips && !row.chipsBelow}
									<span class="chips">{@render chipList(row.chips)}</span>
								{:else if !row.chips}
									<span
										class="values {valueClass(row.field)}"
										use:tooltip={summary(row.field, row.key || box.key)}
									>
										{summary(row.field, row.key || box.key)}
									</span>
								{/if}
								{#if hits}
									{@render hitCount(hits)}
								{/if}
								{#if note}
									<span
										class="aside schema-note"
										class:warn={note.warn}
										class:end={!hits}
										use:tooltip={note.tip}
									>
										{note.text}
									</span>
								{/if}
								{#if rowBreaks}
									{@render breakCount(rowBreaks)}
								{/if}
								{#if share}
									<span
										class="aside share"
										class:end={!hits && !note && !rowBreaks}
										class:warn={!!gap}
										use:tooltip={gap}
									>
										{share}
									</span>
								{/if}
							</div>
							{#if row.chips && row.chipsBelow}
								<div class="chips below">{@render chipList(row.chips)}</div>
							{/if}
						</div>
					{/each}
					{#if box.hidden}
						<button
							class="link more"
							style:height="{ROW_HEIGHT}px"
							onclick={() => openAllRows.add(box.shape)}
						>
							{t('structure.moreFields', {
								count: box.hidden,
								n: n(box.hidden)
							})}
						</button>
					{/if}
				</div>
			{/each}
			<!-- The handle a row's line leaves from, on its box's edge: opens or puts away what it holds, as
			     the row's own button does (which the keyboard reaches). -->
			{#each boxes as box (box.id)}
				{#each box.rows as row, r (r)}
					{#if row.back === undefined && (row.closed || row.child !== undefined)}
						{@const shape = row.closed ?? boxes[row.child!].shape}
						<button
							class="handle"
							class:closed={!!row.closed}
							tabindex="-1"
							aria-hidden="true"
							style:left="{box.x + BOX_WIDTH - HANDLE / 2}px"
							style:top="{box.y + row.top + ROW_HEIGHT / 2 - HANDLE / 2}px"
							onclick={() =>
								row.closed ? open.add(shape) : open.delete(shape)}
						>
							{row.closed ? '+' : '−'}
						</button>
					{/if}
				{/each}
			{/each}
		</div>
	</div>
	{#if !shared}<div
			class="au-structure-search search"
			role="search"
		>
			<DocumentFindBox
				{find}
				label={t('structure.search')}
				{status}
				canStep={tally.rows.length > 0}
				onstep={(by) => inBackground(go((at ?? (by > 0 ? -1 : 0)) + by))}
			/>
		</div>{/if}

	{#if mapShown}
		<!-- A pointer's shortcut over the drawing; search and the buttons do it by keyboard. -->
		<svg
			class="au-structure-map map"
			width={width * mapScale + 8}
			height={height * mapScale + 8}
			aria-hidden="true"
			onpointerdown={onmappointer}
			onpointermove={onmappointer}
		>
			<g transform="translate(4 4)">
				{#each boxes as box (box.id)}
					<rect
						x={box.x * mapScale}
						y={box.y * mapScale}
						width={BOX_WIDTH * mapScale}
						height={Math.max(1, box.height * mapScale)}
						class="spot"
						class:hit={tally.byBox.has(box.shape)}
					/>
				{/each}
				<rect
					x={(-dx / scale) * mapScale}
					y={(-dy / scale) * mapScale}
					width={(paneWidth / scale) * mapScale}
					height={(paneHeight / scale) * mapScale}
					class="view"
					stroke-width="1"
				/>
			</g>
		</svg>
	{/if}
	<div class="zoom">
		{#if mode === 'structure' && readInPart(structure)}
			<!-- Focusable, so a keyboard reaches the tooltip that says what reading in part leaves out. -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<span
				class="read-in-part"
				tabindex="0"
				use:tooltip={t('structure.readInPartTitle', {
					n: n(SAMPLE_SIZE),
					count: SAMPLE_SIZE
				})}
			>
				{t('structure.readInPart', { n: n(SAMPLE_SIZE), count: SAMPLE_SIZE })}
			</span>
		{/if}
		<!-- Which diagram: one box per kind of object, or the objects themselves. -->
		<div
			class="modes"
			role="group"
			aria-label={t('structure.modes')}
		>
			{#each ['structure', 'data'] as const as m (m)}
				<button
					class="zoom-button mode"
					aria-pressed={mode === m}
					use:tooltip={t(
						m === 'structure'
							? 'structure.modeStructureTitle'
							: 'structure.modeDataTitle'
					)}
					onclick={() => {
						mode = m;
						selected = undefined;
						trail = [];
					}}
				>
					{t(
						m === 'structure' ? 'structure.modeStructure' : 'structure.modeData'
					)}
				</button>
			{/each}
		</div>
		{#if targets.length}
			<!-- Starts the data diagram at an object something refers to, picked by name. -->
			<button
				class="zoom-button go-to"
				aria-haspopup="dialog"
				aria-expanded={!!goToAt}
				use:tooltip={t('structure.goToTitle')}
				onclick={(e) => {
					const r = e.currentTarget.getBoundingClientRect();
					goToAt = goToAt ? undefined : { x: r.left, y: r.top };
				}}
			>
				{t('structure.goTo')}
			</button>
		{/if}
		{#if hasSchema && mode === 'structure'}
			<button
				class="zoom-button schema-toggle"
				aria-pressed={overlay}
				use:tooltip={t('structure.schemaToggleTitle')}
				onclick={() => (overlay = !overlay)}
			>
				{t('structure.schemaToggle')}
			</button>
		{/if}
		<button
			class="zoom-button"
			aria-label={t('structure.zoomOut')}
			onclick={() => center(1 / 1.25)}
		>
			<IconMinus
				class="icon"
				aria-hidden="true"
			/>
		</button>
		<button
			class="zoom-button"
			aria-label={t('structure.zoomIn')}
			onclick={() => center(1.25)}
		>
			<IconPlus
				class="icon"
				aria-hidden="true"
			/>
		</button>
		<button
			class="zoom-button"
			aria-label={t('structure.fit')}
			use:tooltip={t('structure.fit')}
			onclick={fit}
		>
			<IconFit
				class="icon"
				aria-hidden="true"
			/>
		</button>
	</div>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.structure {
			position: relative;
			height: 100%;
			min-height: 0;
			overflow: hidden;
			background-color: var(--color-canvas);
			user-select: none;
		}
		.pane {
			position: absolute;
			inset: 0;
			cursor: grab;
			&:active {
				cursor: grabbing;
			}
		}
		.drawing {
			position: absolute;
			top: 0;
			left: 0;
			transform-origin: top left;
		}
		.edges {
			position: absolute;
			inset: 0;
			overflow: visible;
			pointer-events: none;
		}
		.edge {
			fill: none;
			stroke: var(--color-line-strong);
			/* To a form of a `oneOf` no value takes: drawn, but not there. */
			&.form {
				stroke-dasharray: 4 4;
			}
			/* From an object to a place that refers to it: the reference runs the other way. */
			&.used-by {
				stroke-dasharray: 2 3;
			}
		}
		.box.form {
			border-style: dashed;
			opacity: 0.6;
		}
		/* What floats over the drawing: the boxes, the search, the overview map. */
		.box,
		.search,
		.map {
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-surface);
			box-shadow: var(--shadow-sm);
		}
		.box {
			position: absolute;
			overflow: hidden;
			font-family: var(--font-mono);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
		.head,
		.line {
			display: flex;
			align-items: baseline;
			gap: 0.5rem;
			padding-inline: 0.75rem;
		}
		.head {
			border-bottom: 1px solid var(--color-line);
		}
		.row + .row {
			border-top: 1px solid var(--color-line-faint);
		}
		/* A list's own values as chips, wrapping from the row's top. */
		.line.wraps {
			align-items: flex-start;
			padding-top: 0.125rem;
		}
		/* A row's or header's background: its own, another match, the match in view. A header's own
		   is its box's color (boxTint), mixed into the surface so it sits in any theme. */
		.subtle {
			background-color: color-mix(
				in oklab,
				var(--box-tint, var(--color-subtle)) 16%,
				var(--color-surface)
			);
			& .key {
				color: color-mix(
					in oklab,
					var(--box-tint, var(--color-key)) 70%,
					var(--color-ink)
				);
			}
		}
		.match {
			box-shadow: inset 3px 0 0 var(--color-accent-solid);
		}
		.current {
			background-color: var(--color-accent-soft);
			box-shadow: inset 0 0 0 2px var(--color-accent-solid);
		}
		/* Selected by click or keyboard: outlined, its background left to what it marks. */
		.selected {
			outline: 2px solid var(--color-accent);
			outline-offset: -2px;
		}
		/* The drawing's own ring only while nothing in it shows where the keyboard is. */
		.pane:focus-visible:not(:has(.selected)) {
			outline: 2px solid var(--color-accent);
			outline-offset: -2px;
		}
		/* Pointed at from another pane: marked, without the outline a find's match in view has. */
		.pointed {
			background-color: var(--color-accent-soft);
		}
		.key {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-weight: 600;
			color: var(--color-key);
		}
		.hits {
			margin-left: auto;
			flex-shrink: 0;
			padding-inline: 0.375rem;
			border-radius: calc(infinity * 1px);
			background-color: var(--color-accent-soft);
			font-family: var(--font-sans);
			line-height: 1rem;
			font-variant-numeric: tabular-nums;
			color: var(--color-key);
		}
		.aside {
			flex-shrink: 0;
			font-family: var(--font-sans);
			color: var(--color-ink-soft);
		}
		.share {
			font-variant-numeric: tabular-nums;
		}
		/* What the schema says beside what the data holds: quiet, but warns where the two part. */
		.schema-note {
			font-variant-numeric: tabular-nums;
			color: var(--color-muted);
		}
		.warn {
			color: var(--color-warn);
		}
		.breaks {
			flex-shrink: 0;
			padding-inline: 0.375rem;
			border-radius: calc(infinity * 1px);
			font-family: var(--font-sans);
			line-height: 1rem;
			font-variant-numeric: tabular-nums;
			color: var(--color-warn);
			box-shadow: inset 0 0 0 1px var(--color-warn);
		}
		/* A field the schema names that no object here has. */
		.absent {
			opacity: 0.55;
			font-style: italic;
		}
		/* The two diagrams, side by side as one control. */
		.modes {
			display: flex;
			& .mode + .mode {
				margin-left: -1px;
			}
		}
		.schema-toggle,
		.go-to,
		.mode {
			padding-inline: 0.625rem;
			font-size: var(--text-xs);
			/* Pressed stays pressed under the pointer: over the zoom buttons' hover. */
			&.zoom-button[aria-pressed='true'] {
				background-color: var(--color-accent-soft);
				color: var(--color-key);
			}
		}
		.end {
			margin-left: auto;
		}
		.name {
			flex-shrink: 0;
			color: var(--color-key);
		}
		/* A row's values colored as code colors them. */
		.values.number {
			color: var(--color-syntax-number);
		}
		.values.boolean {
			color: var(--color-syntax-boolean);
		}
		.values.date {
			color: var(--color-syntax-type);
		}
		.values.string {
			color: var(--color-syntax-string);
		}
		/* A field's few values as chips: after its name, or on lines of their own below it. */
		.chips {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.25rem;
			min-width: 0;
			font-family: var(--font-sans);
			line-height: 1.25rem;
			--inline-height: 1.25rem;
			--line-cap: 1cap;
			&.below {
				row-gap: 0.25rem;
				padding: 0 0.75rem 0.25rem calc(0.75rem + 16px);
			}
		}
		/* After a name, on the row's one line: what doesn't fit is cut, never spilled onto the next row. */
		.line:not(.wraps) .chips {
			flex-wrap: nowrap;
			overflow: hidden;
		}
		.chip {
			display: inline-flex;
			&.unused {
				opacity: 0.4;
			}
			&.stray {
				border-radius: 9999px;
				box-shadow: 0 0 0 1.5px var(--color-warn);
			}
		}
		/* Where a row's line leaves its box: open (−) or put away (+). */
		.handle {
			position: absolute;
			display: grid;
			place-items: center;
			width: 16px;
			height: 16px;
			padding: 0;
			border: 1px solid var(--color-line-strong);
			border-radius: 9999px;
			background-color: var(--color-surface);
			font-family: var(--font-sans);
			font-size: 0.75rem;
			line-height: 1;
			color: var(--color-ink-soft);
			cursor: pointer;
			&.closed {
				border-color: var(--color-accent-solid);
				color: var(--color-key);
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.jump,
		.values {
			min-width: 0;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			text-align: left;
		}
		.values {
			color: var(--color-ink-soft);
		}
		.more {
			width: 100%;
			padding-inline: 0.5rem;
			text-align: left;
			font-family: var(--font-sans);
		}
		.search {
			position: absolute;
			top: 0.5rem;
			left: 0.5rem;
			width: 24rem;
			max-width: calc(100% - 1rem);
			padding: 0.25rem;
		}
		.map {
			position: absolute;
			bottom: 0.5rem;
			left: 0.5rem;
			background-color: color-mix(
				in oklab,
				var(--color-surface) 90%,
				transparent
			);
			cursor: pointer;
		}
		.spot {
			fill: var(--color-line-strong);
			&.hit {
				fill: var(--color-accent-solid);
			}
		}
		.view {
			fill: color-mix(in oklab, var(--color-accent-solid) 10%, transparent);
			stroke: var(--color-accent-solid);
		}
		.zoom {
			position: absolute;
			right: 0.5rem;
			bottom: 0.5rem;
			display: flex;
			gap: 0.25rem;
		}
		/* The buttons over the diagram, and the tag among them, in one frame. */
		.zoom-button,
		.read-in-part {
			border: 1px solid var(--color-line);
			border-radius: var(--radius-md);
			background-color: var(--color-surface);
			color: var(--color-ink-soft);
		}
		.zoom-button {
			padding: 0.375rem;
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-subtle);
				}
			}
		}
		.zoom-button :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		/* Says the figures come from the first items of long lists. */
		.read-in-part {
			align-self: center;
			margin-right: 0.25rem;
			padding: 0.125rem 0.5rem;
			font-size: 0.75rem;
		}
		/* The arrow of "refers to" and "used by": the size of the text, before it. */
		.structure :global(.ref-icon) {
			/* In the line of text, not above it: the reset makes an svg a block. */
			display: inline-block;
			width: 0.875rem;
			height: 0.875rem;
			margin-inline-end: 0.25rem;
			vertical-align: -0.125rem;
		}
		.more {
			margin-inline-start: 0.375rem;
			color: var(--color-muted);
		}
		.au-structure-flash {
			animation: au-structure-flash 1.6s ease-out;
		}
		@keyframes au-structure-flash {
			from {
				box-shadow: 0 0 0 3px var(--color-accent-solid);
			}
		}
	}
</style>
