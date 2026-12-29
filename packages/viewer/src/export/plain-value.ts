// Writes a value of an exported page's plain copy (plain-page.ts): the first of the ways to show it that text
// can (viewsOf), its fields and items written the same way in turn.
import { entriesInOrder } from '@arbitrary-ui/core/infer/values/key-order';
import type { FieldOptions, Path } from '@arbitrary-ui/core/infer/aui';
import { stringify } from '@arbitrary-ui/core/infer/json';
import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
import { unifiedDiff } from '@arbitrary-ui/core/infer/text-diff';
import { keyLabel, prefixNeeded } from '@arbitrary-ui/core/infer/keys';
import { MarkdownDoc } from '@arbitrary-ui/core/infer/markdown';
import { cutText } from '@arbitrary-ui/core/infer/shorten';
import { splitLeftOut } from '@arbitrary-ui/core/infer/unnest';
import {
	shapeFor,
	summarize,
	unwrap,
	type Shape
} from '@arbitrary-ui/core/infer/shape';
import { axisTable } from '@arbitrary-ui/core/infer/shapes/axes';
import { escapeHtml } from '@arbitrary-ui/core/infer/values/escape-html';
import {
	shapeView,
	viewsOf,
	type ValueView
} from '@arbitrary-ui/core/infer/views';
import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import {
	gridNumberFormat,
	optionsAt,
	rootOptionsOf,
	type RenderSettings
} from '../render/context';
import { hiddenFieldsOf } from '../render/hidden-fields';
import { plainDiff, plainPivot } from './plain-comparison';
import { plainMarkdown } from './plain-markdown';
import { count, plainTable } from './plain-table';
import {
	aside,
	inlineText,
	linked,
	said,
	type LeftOut,
	type PlainWriter
} from './plain-writer';

/** Limits the items of a list and the fields of an object. */
const LINES = 100;
/** Limits how deep values are written in each other. */
const MAX_DEPTH = 16;
/** Limits a text outside tables, and a value written as JSON. */
const LONG_TEXT = 20_000;

/** Holds a value and where it sits, as Value.svelte takes them. */
export interface PlainValue {
	value: unknown;
	path: Path;
	key?: string;
	parent?: unknown;
	/** Holds its options where the caller settled them. */
	options?: FieldOptions;
	depth?: number;
}

/** Cuts a long text, marked where it goes on. */
function cut(text: string, out: Set<LeftOut>): string {
	if (text.length <= LONG_TEXT) return text;
	out.add('goesOn');
	return `${cutText(text, LONG_TEXT)}…`;
}

/** Says how many of a list's items or an object's fields are written, where it isn't all. */
const shortened = (total: number) =>
	total > LINES
		? aside(
				t('app.partShown', {
					count: LINES,
					n: count(LINES),
					total: count(total)
				})
			)
		: '';

/** Writes a value as the text it is in the data. */
function written(w: PlainWriter, value: unknown): string {
	const out = new Set<LeftOut>();
	const text = typeof value === 'string' ? value : stringify(value, 2);
	return w.take(`<pre>${escapeHtml(cut(text, out))}</pre>`) + said(out);
}

/** Writes an object's fields: each name, and its value beside or under it. */
function objectHtml(
	w: PlainWriter,
	s: RenderSettings,
	{ value, path, depth = 0 }: PlainValue & { value: Record<string, unknown> }
): string {
	const keepPrefix = prefixNeeded(Object.keys(value));
	const hidden = hiddenFieldsOf(s, value, path).length;
	const fields = entriesInOrder(value).flatMap(([key, v]) => {
		const at = [...path, key];
		const options = optionsAt(s, at);
		// A .NET `$id` only exists for `$ref`s to find.
		if (options?.hidden || (key === '$id' && s.ids.has(String(v)))) return [];
		return [{ key, value: v, path: at, options }];
	});
	const lines = fields.slice(0, LINES).map((f) => {
		const label = keyLabel(
			f.key,
			s.format,
			f.options?.label,
			keepPrefix.has(f.key)
		);
		const name = w.take(`<dt>${escapeHtml(label)}</dt>`);
		return name
			? `${name}<dd>${plainValue(w, s, { ...f, parent: value, depth: depth + 1 })}</dd>`
			: '';
	});
	// Said as the page says it under the object, or in its place where nothing else is left.
	const said =
		hidden
		&& t(fields.length ? 'value.hiddenFields' : 'value.allFieldsHidden', {
			count: hidden,
			n: count(hidden)
		});
	return `<dl>${lines.join('')}</dl>${shortened(fields.length)}${said ? aside(said) : ''}`;
}

/** Writes a list's items, a line each. */
function listHtml(
	w: PlainWriter,
	s: RenderSettings,
	{ value, path, key, depth = 0 }: PlainValue & { value: unknown[] }
): string {
	const item = (x: unknown, i: number) =>
		plainValue(w, s, {
			value: x,
			key,
			parent: value,
			path: [...path, i],
			depth: depth + 1
		});
	if (value.length === 1) return item(value[0], 0);
	const lines = value.slice(0, LINES).map((x, i) => {
		const html = item(x, i);
		return html && `<li>${html}</li>`;
	});
	return `<ul>${lines.join('')}</ul>${shortened(value.length)}`;
}

/** Writes the value as its shape, which every value has. */
function shapeHtml(
	w: PlainWriter,
	s: RenderSettings,
	p: PlainValue,
	view: Extract<ValueView, { kind: 'shape' }>
): string {
	const { path, key, parent, options, depth = 0 } = p;
	const value = view.split?.rows ?? p.value;
	const shape: Shape =
		view.shape.kind === 'tiles' ? shapeFor(value, key, 'table') : view.shape;
	switch (shape.kind) {
		case 'table': {
			if (view.axes && !shape.pivot) {
				const grid = axisTable(value as number[][], view.axes, (n) =>
					gridNumberFormat(s.format.locale).format(n)
				);
				return plainTable(w, s, { ...grid, path, options });
			}
			if (shape.pivot && isPlainObject(value))
				return plainPivot(w, s, { value, shape, path, options });
			const lists = view.split && options?.unnest;
			const said = lists
				? splitLeftOut(p.value, lists).map(aside).join('')
				: '';
			return said + plainTable(w, s, { ...shape, path, options });
		}
		case 'object':
			return objectHtml(w, s, {
				...p,
				value: value as Record<string, unknown>
			});
		case 'tiles':
		case 'list':
			return listHtml(w, s, { ...p, value: value as unknown[], depth });
		case 'json':
		case 'code':
			return written(w, value);
		case 'primitive':
		case 'money':
		case 'ref':
		case 'empty':
		case 'chips':
		case 'numbers':
		case 'tuples': {
			const out = new Set<LeftOut>();
			const shown = inlineText(w, s, { value, key, parent, options, out });
			if (!shown) return written(w, value);
			const text = cut(shown.text, out);
			const html = w.take(linked({ ...shown, text }));
			return (
				(text.includes('\n') ? `<div class="v">${html}</div>` : html)
				+ said(out)
			);
		}
		default:
			// A new shape has to be written here: the type check fails until it is.
			return shape satisfies never;
	}
}

/** Writes a value, and all it holds, as far as there is room. */
export function plainValue(
	w: PlainWriter,
	s: RenderSettings,
	given: PlainValue
): string {
	const { path, key, parent, depth = 0 } = given;
	if (w.full) return '';
	const options =
		given.options ?? (path.length ? optionsAt(s, path) : rootOptionsOf(s));
	const value = options?.format === 'text' ? given.value : unwrap(given.value);
	if (depth > MAX_DEPTH)
		return w.take(escapeHtml(summarize(value, undefined, s.format.locale)));
	if (value instanceof MarkdownDoc)
		return plainMarkdown({
			w,
			s,
			embeds: w.embeds,
			value: (own, p) => plainValue(w, own, { ...p, depth: depth + 1 }),
			doc: value,
			path
		});
	const p: PlainValue = { ...given, value, options };
	const views = viewsOf(value, {
		key,
		parent,
		fieldOptions: options,
		at: path,
		titleAt: (list) => optionsAt(s, list)?.title
	});
	const [view] = views;
	const data = () => shapeHtml(w, s, p, shapeView(views));
	switch (view.kind) {
		case 'shape':
			return data();
		case 'plugin':
		case 'graph':
		case 'heatmap':
			return aside(t('plain.drawn')) + data();
		case 'diff':
			return plainDiff(w, s, { lists: view.lists, path, options });
		case 'textDiff':
			return written(
				w,
				unifiedDiff(
					view.before[0],
					view.after[0],
					view.before[1],
					view.after[1]
				)
			);
		default:
			// A new way to show a value has to be written here: the type check fails until it is.
			return view satisfies never;
	}
}
