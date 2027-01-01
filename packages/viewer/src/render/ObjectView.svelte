<script lang="ts">
	import { entriesInOrder } from '@arbitrary-ui/core/infer/values/key-order';
	import { tooltip } from './tooltip.svelte.ts';
	import { hiddenText } from './HiddenText.svelte';
	import IconChevronRight from '~icons/lucide/chevron-right';
	import IconHash from '~icons/lucide/hash';
	import {
		headingLevel,
		type FieldOptions,
		type Path,
		optionsAt
	} from '@arbitrary-ui/core/infer/aui';
	import { detectCode } from '@arbitrary-ui/core/infer/values/code';
	import { keyLabel, prefixNeeded } from '@arbitrary-ui/core/infer/keys';
	import {
		fieldsSummary,
		isPrimitive,
		isShortNumberList,
		shapeFor,
		summarize,
		UNSUMMARIZED,
		unwrap
	} from '@arbitrary-ui/core/infer/shape';
	import { isPlainObject } from '@arbitrary-ui/core/infer/guards';
	import { keyTooltip, nestedJson } from '@arbitrary-ui/core/infer/values';
	import { untrack } from 'svelte';
	import {
		invalidTitle,
		keyMarkAt,
		keyMarkClass,
		missingTitle,
		objectInvalidTitle,
		pathAttr,
		revealBelow,
		variantAt,
		inTable,
		isTableTotals,
		samePath,
		tableOfRows,
		tablesUnder,
		settings
	} from './context';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { formatCount } from '@arbitrary-ui/core/i18n/intl';
	import JsonDocument from './JsonDocument.svelte';
	import { changeable } from './Changeable.svelte';
	import { FieldEdits } from './field-edits.svelte';
	import FieldIcon from './FieldIcon.svelte';
	import HiddenFields from './HiddenFields.svelte';
	import { hiddenFieldsOf, showField } from './hidden-fields';
	import { everyRowPattern } from './view-edits';
	import { fieldKind } from './field-kinds';
	import Value from './Value.svelte';
	import VariantTabs from './VariantTabs.svelte';
	import TableTabs from './TableTabs.svelte';
	import { openBranch } from './variants';
	import { objectLayouts } from '../plugins';
	import { own, setOwn } from '@arbitrary-ui/core/infer/record';

	let {
		value,
		path = [],
		depth = 0,
		options = {}
	}: {
		value: Record<string, unknown>;
		path?: Path;
		depth?: number;
		/** Holds the options of fields the data hasn't, over those found by path: a group's item has a formula's. */
		options?: Record<string, FieldOptions>;
	} = $props();

	const s = settings();
	const inATable = inTable();
	/**
	 * Opens the menu of the field at `at` when its name or value is right-clicked, unless something inside
	 * it opened its own already: a field of an object in it, a table in it. The innermost field wins.
	 * It lists this object's hidden fields, and those of the object the field holds (`held`).
	 * A native listener, so it runs before a table cell's around it, which then sees the menu taken.
	 */
	const fieldMenuOn = (at: Path, held: unknown, beside?: boolean) =>
		menuOn(() => {
			const inside = hiddenFieldsOf(s, unwrap(held), at);
			return s.fieldMenu?.bind(undefined, at, {
				beside,
				hidden: [
					{ at, fields: inside },
					{ at: path, fields: hidden }
				]
			});
		});
	/** Opens the object's own menu beside its fields, only for what it hides: to bring that back. */
	const objectMenu = menuOn(() =>
		hidden.length && canShow
			? s.fieldMenu?.bind(undefined, path, {
					object: true,
					hidden: [{ at: path, fields: hidden }]
				})
			: undefined
	);
	/** Attaches a menu to an element: `opener` gives what opens it, asked on each right-click; none, the click passes on. */
	function menuOn(
		opener: () => ((at: { x: number; y: number }) => void) | undefined
	) {
		return (el: HTMLElement) => {
			const open = (e: MouseEvent) => {
				const show = e.defaultPrevented ? undefined : opener();
				if (!show) return;
				e.preventDefault();
				show({ x: e.clientX, y: e.clientY });
			};
			el.addEventListener('contextmenu', open);
			return () => el.removeEventListener('contextmenu', open);
		};
	}
	/** Holds the document's own missing fields: nested objects show theirs on their title instead. */
	const rootMissing = $derived(path.length ? undefined : missingTitle(s, path));
	/** Holds a host's note on the document itself, such as a page with no title: no key to mark, so a line says it. */
	const rootNote = $derived(path.length ? undefined : keyMarkAt(s, path)?.text);
	/** Holds the forms a schema's `oneOf` offers this object: tabs above its fields. */
	const variant = $derived(variantAt(s, path));
	const open = $derived(variant && openBranch(variant));
	const uid = $props.id();
	const tabId = (i: number) => `${uid}-form-${i}`;
	// Starts here, inside this object: a plugin's context reaches its fields.
	const layouts = objectLayouts();

	/** Fields that render on one line go in the grid; structures get their own section. */
	function isInline(
		v: unknown,
		key: string,
		fieldOptions: FieldOptions | undefined
	): boolean {
		if (
			typeof v === 'string'
			&& nestedJson(v) !== undefined
			&& fieldOptions?.format !== 'text'
		)
			return false;
		if (isPrimitive(v)) return true;
		const shape = shapeFor(v, key, fieldOptions?.view);
		return ['empty', 'chips', 'numbers', 'tuples', 'ref', 'money'].includes(
			shape.kind
		);
	}

	/** Tells whether a value is lists of numbers side by side, each of which is changed by itself (NumberLists). */
	const holdsLists = (v: unknown) =>
		Array.isArray(v) && v.length > 0 && v.every(isShortNumberList);
	const isCode = (v: unknown) => typeof v === 'string' && !!detectCode(v);
	/** Builds the tooltip on hover over a field's name: what it means, when options or a schema say, then its key, then its mark's text. */
	const fieldTip = (f: Field, key: string | undefined) =>
		[f.fieldOptions?.description, key, markOf(f)?.text]
			.filter(Boolean)
			.join('\n') || undefined;
	/** Joins what a value's tooltip says, a line each; none, no tooltip. */
	const linesOf = (...lines: (string | undefined)[]) =>
		lines.filter(Boolean).join('\n') || undefined;
	/** Finds the mark on the field's key, or on a folded level's on the way to it: a repeated key, a host's note. */
	function markOf(f: Field) {
		for (let i = path.length + 1; i <= f.path.length; i++) {
			const mark = keyMarkAt(s, f.path.slice(0, i));
			if (mark) return mark;
		}
		return undefined;
	}

	interface Field {
		/** Holds this object's own key for the field; identifies it here. */
		id: string;
		/** Holds the key of what renders: the last one when single-key levels were folded. */
		key: string;
		value: unknown;
		fieldOptions: FieldOptions | undefined;
		label: string;
		/** Lists folded levels, outermost first: `Analytics › Actions › On view`. */
		labels: string[];
		path: Path;
	}

	/** Limits how many levels one heading holds; more don't read as a heading anyway. */
	const FOLDED = 8;

	/**
	 * An object whose only field is another object adds a level and nothing else, so its section
	 * merges into the child's: one heading `Analytics › Actions › On view` instead of three.
	 * At most FOLDED levels: past that the next section folds again, one level deeper, so a
	 * pathological chain reaches Value's depth guard instead of one heading 20,000 levels long.
	 */
	function fold(f: Field): Field {
		while (f.labels.length < FOLDED) {
			const v = unwrap(f.value);
			if (
				!isPlainObject(v)
				|| shapeFor(v, f.key, f.fieldOptions?.view).kind !== 'object'
			)
				return f;
			// A CSV's totals show in its table's footer: no field of the section's.
			const keys = Object.keys(v).filter(
				(k) => !isTableTotals(s, [...f.path, k])
			);
			if (keys.length !== 1) return f;
			const [k] = keys;
			const childPath = [...f.path, k];
			const fieldOptions = optionsAt(s, childPath);
			if (fieldOptions?.hidden || isInline(v[k], k, fieldOptions)) return f;
			const label = keyLabel(k, s.format, fieldOptions?.label);
			f = {
				...f,
				key: k,
				value: v[k],
				fieldOptions,
				label,
				labels: [...f.labels, label],
				path: childPath
			};
		}
		return f;
	}

	const STEP = 200;
	let limit = $state(STEP);
	/** Holds the keys whose namespace prefix their label keeps, as a sibling has the same name without it. */
	const keepPrefix = $derived(prefixNeeded(Object.keys(value)));
	const fields = $derived.by(() => {
		const out: Field[] = [];
		for (const [k, v] of entriesInOrder(value)) {
			const written = optionsAt(s, [...path, k]);
			const fieldOptions = own(options, k)
				? { ...written, ...own(options, k) }
				: written;
			if (fieldOptions?.hidden) continue;
			// A CSV's totals show as its table's footer, not as a list of their own.
			if (isTableTotals(s, [...path, k])) continue;
			// A .NET `$id` only exists for `$ref`s to find; links name it as `#1`.
			if (k === '$id' && s.ids.has(String(v))) continue;
			const label = keyLabel(
				k,
				s.format,
				fieldOptions?.label,
				keepPrefix.has(k)
			);
			out.push({
				id: k,
				key: k,
				value: v,
				fieldOptions,
				label,
				labels: [label],
				path: [...path, k]
			});
		}
		return out;
	});
	/** Lists the fields the options hide, by the name each would show. */
	const hidden = $derived.by(() => hiddenFieldsOf(s, value, path));
	/** Tells whether the reader can bring a hidden field back: only where the host can save it. */
	const canShow = $derived(!!s.fieldMenu && !!s.choices);
	/**
	 * Marks an object that shows once for each item of a list, in a table or a list view: a line on
	 * hidden fields would repeat in every one, so the menus alone bring them back.
	 */
	const repeats = $derived(
		(depth > 0 || inATable) && everyRowPattern(path).includes('[]')
	);
	/** Shows the line that lists the hidden fields. */
	const hiddenLine = $derived(hidden.length > 0 && canShow && !repeats);
	const shown = $derived(fields.slice(0, limit));
	const inlineAll = $derived(
		shown.filter((f) => isInline(f.value, f.key, f.fieldOptions))
	);
	/** Holds how the plugins lay out the one-line fields: rows of their own, a column beside them. */
	const layout = $derived.by(() => {
		const fields = inlineAll.map((f) => ({ key: f.key, value: f.value }));
		const wholeRow: string[] = [];
		let aside: string | undefined;
		for (const lay of layouts) {
			const l = lay({
				value,
				path,
				fields
			});
			if (l.wholeRow) wholeRow.push(...l.wholeRow);
			aside ??= l.aside;
		}
		return { wholeRow, aside };
	});
	/** Puts a column of its own right of the fields where the object is wide enough, else under them. */
	const aside = $derived(
		layout.aside === undefined
			? undefined
			: inlineAll.find((f) => f.key === layout.aside)
	);
	const inline = $derived(inlineAll.filter((f) => f !== aside));

	/** Changes the one-line fields' values in place; a section's are its own object's, list's or table's. */
	const edits = new FieldEdits(s, () =>
		[...inline, ...(aside ? [aside] : [])].map((f) => ({
			id: f.key,
			path: f.path,
			value: f.value,
			key: f.key,
			parent: value,
			options: f.fieldOptions,
			label: f.label
		}))
	);

	/**
	 * Holds a CSV's tables when this object holds two or more and nothing else: one shows at a time,
	 * picked from a row of tabs, the biggest first.
	 */
	const tabs = $derived.by(() => {
		const under = tablesUnder(s, path);
		return under
			&& fields.length === under.length
			&& fields.every((f) => under.some((p) => samePath(p.at, f.path)))
			? under
			: undefined;
	});
	/** Holds the table the reader picked; none, the biggest shows. */
	let picked = $state<string>();
	const tab = $derived.by(() => {
		if (!tabs) return undefined;
		const keys = tabs.map((p) => String(p.at.at(-1)));
		if (picked !== undefined && keys.includes(picked)) return picked;
		// A table of rows before a part of names and values (IBKR's `Statement`), however many it has.
		const weight = (i: number) =>
			(tabs[i].rows ? Number.MAX_SAFE_INTEGER / 2 : 0) + tabs[i].size;
		let biggest = 0;
		tabs.forEach((_, i) => {
			if (weight(i) > weight(biggest)) biggest = i;
		});
		return keys[biggest];
	});
	const nested = $derived(
		shown
			.filter((f) => !isInline(f.value, f.key, f.fieldOptions))
			.filter((f) => tab === undefined || f.id === tab)
			.map(fold)
	);

	/**
	 * An object that is one section and nothing else opens it: there's nothing else to read
	 * here, so a closed one would cost a click for no choice. Each level decides for itself,
	 * so a chain of them opens down to where there's a choice; the cap keeps hostile nesting cheap.
	 */
	const onlySection = $derived(
		fields.length === 1 && nested.length === 1 && depth < 40
	);

	/**
	 * Gives a section's value its options: a CSV's table shows as a table even with one row, so its
	 * footer has a place for the file's totals, unless the options pick another view.
	 */
	const sectionOptions = (f: Field): FieldOptions | undefined =>
		f.fieldOptions?.view === undefined && tableOfRows(s, f.path)
			? { ...f.fieldOptions, view: 'table' }
			: f.fieldOptions;

	/** Collapsed sections render nothing, so deep or huge data costs only what is open. */
	const toggled = $state<Record<string, boolean>>({});
	const isOpen = (f: Field) =>
		own(toggled, f.id)
		?? (f.fieldOptions?.collapsed === undefined
			? depth < 2
				|| onlySection
				// A CSV's table opens as a table, the one its tab shows too.
				|| f.id === tab
				|| !!tableOfRows(s, f.path)
			: !f.fieldOptions.collapsed);

	// A path to reveal through one of these fields: show it, and open its section.
	$effect(() => {
		const rest = revealBelow(s.reveal, path);
		if (!rest?.length) return;
		untrack(() => {
			const i = fields.findIndex((f) => f.id === String(rest[0]));
			if (i < 0) return;
			if (i >= limit) limit = Math.ceil((i + 1) / STEP) * STEP;
			const f = fields[i];
			// Inside another table than the one shown: its tab shows it.
			if (tabs) picked = f.id;
			if (!isInline(f.value, f.key, f.fieldOptions))
				setOwn(toggled, f.id, true);
		});
	});

	/** Holds the sections whose list shows each item's position, turned on from the section's header. */
	const indexed = $state<Record<string, boolean>>({});
	/** Tells whether a list's items' positions can mean something: several of them, not plain text (bullets). */
	function numberable(f: Field): boolean {
		const v = unwrap(f.value);
		return (
			Array.isArray(v)
			&& v.length > 1
			&& !v.every((item) => typeof item === 'string')
			&& shapeFor(v, f.key, f.fieldOptions?.view).kind === 'list'
		);
	}
</script>

{#if variant}
	<VariantTabs
		{variant}
		{path}
		panel="{uid}-fields"
		{tabId}
	/>
{/if}
<!-- A container, so the label column folds by the space this object gets, not the screen. -->
<div
	class={['au-object', { 'au-editing': edits.able }]}
	id={variant ? `${uid}-fields` : undefined}
	role={open === undefined ? undefined : 'tabpanel'}
	aria-labelledby={open === undefined ? undefined : tabId(open)}
	{@attach objectMenu}
	{@attach edits.listen}
>
	<!-- The whole document has no title to carry the fields it leaves out: a line says so. -->
	{#if rootMissing}
		<p class="au-invalid au-missing missing">
			{rootMissing}
		</p>
	{/if}
	{#if rootNote}
		<p class="au-key-note note">{rootNote}</p>
	{/if}
	<!-- Nothing left to show, and no line that brings a field back: the object doesn't open empty. -->
	{#if hidden.length && !fields.length && !hiddenLine}
		<p class="all-hidden">
			{t('value.allFieldsHidden', {
				n: formatCount(hidden.length, s.format.locale),
				count: hidden.length
			})}
		</p>
	{/if}
	{#if aside}
		{const asideInvalid = $derived(invalidTitle(s, [...path, aside.key]))}
		{const asideReadonly = $derived(edits.readonly(aside.path, aside.value))}
		<div class="au-beside">
			{@render fieldList()}
			<section
				class="au-aside"
				data-key={aside.key}
				data-path={pathAttr(s, [...path, aside.key])}
				{@attach fieldMenuOn([...path, aside.key], aside.value, true)}
			>
				<h3
					class={[
						'au-label',
						aside.fieldOptions?.labelHidden && 'sr-only',
						keyMarkClass(markOf(aside))
					]}
					{@attach tooltip(() =>
						fieldTip(aside, keyTooltip(aside.key, aside.label))
					)}
				>
					{@render hiddenText(aside.label)}
				</h3>
				<!-- Flagged as an inline field's value is, when it breaks the schema. -->
				<div
					class={{
						'au-invalid': !!asideInvalid,
						'au-changeable': edits.able,
						'au-readonly': !!asideReadonly
					}}
					{@attach tooltip(() => linesOf(asideInvalid, asideReadonly))}
					data-key={aside.key}
					data-change={edits.able ? aside.key : undefined}
				>
					{#snippet asideValue()}
						<Value
							value={aside.value}
							key={aside.key}
							parent={value}
							path={[...path, aside.key]}
							fieldOptions={aside.fieldOptions}
							{depth}
						/>
					{/snippet}
					{@render changeable(
						edits,
						aside.key,
						aside.label,
						aside.value,
						asideReadonly,
						asideValue
					)}
				</div>
			</section>
		</div>
	{:else}
		{@render fieldList()}
	{/if}
	<!-- Above the sections: under a long table in one of them, nobody would find it. -->
	{#if hiddenLine}
		<HiddenFields
			fields={hidden}
			onshow={(key) => showField(s, [...path, key])}
		/>
	{/if}

	{#snippet fieldList()}
		{#if inline.length}
			<!--
				A list, label | value, one field per line; the label column as wide as the longest label
				needs, up to a limit (subgrid keeps it aligned). In a narrow space, label above value.
			-->
			<dl class="au-fields">
				{#each inline as f (f.key)}
					{const whole = $derived(layout.wholeRow.includes(f.key))}
					{const heading = $derived(
						!!headingLevel(f.fieldOptions) || !!f.fieldOptions?.labelHidden
					)}
					{const invalid = $derived(invalidTitle(s, [...path, f.key]))}
					{const lists = $derived(holdsLists(f.value))}
					{const readonly = $derived(
						lists ? undefined : edits.readonly(f.path, f.value)
					)}
					<!-- A value the `text` option makes a heading is its own label, as is one whose label
					     is off: it takes the row, its label left to screen readers. -->
					<div
						class={[
							'au-field',
							{ 'au-field-block': isCode(f.value) || whole || heading }
						]}
						data-key={f.key}
						data-path={pathAttr(s, [...path, f.key])}
						{@attach fieldMenuOn([...path, f.key], f.value, !whole)}
					>
						<dt
							class={[
								'au-label',
								(whole || heading) && 'sr-only',
								keyMarkClass(markOf(f))
							]}
							data-key={f.key}
							{@attach tooltip(() => fieldTip(f, keyTooltip(f.key, f.label)))}
						>
							<FieldIcon
								kind={fieldKind(
									f.key,
									f.value,
									value,
									s.format,
									f.fieldOptions
								)}
							/>{@render hiddenText(f.label)}
						</dt>
						<dd
							class={[
								'au-value',
								{
									'au-invalid': !!invalid,
									'au-changeable': edits.able && !lists,
									'au-readonly': !!readonly
								}
							]}
							{@attach tooltip(() => linesOf(invalid, readonly))}
							data-key={f.key}
							data-change={edits.able && !lists ? f.key : undefined}
						>
							{#snippet shownValue()}
								<Value
									value={f.value}
									key={f.key}
									parent={value}
									path={[...path, f.key]}
									fieldOptions={f.fieldOptions}
									{depth}
								/>
							{/snippet}
							{#if lists}
								{@render shownValue()}
							{:else}
								{@render changeable(
									edits,
									f.key,
									f.label,
									f.value,
									readonly,
									shownValue
								)}
							{/if}
						</dd>
					</div>
				{/each}
			</dl>
		{/if}
	{/snippet}

	{#if tabs && tab !== undefined}
		<TableTabs
			tables={tabs}
			picked={tab}
			panel="{uid}-table"
			onpick={(key) => (picked = key)}
		/>
	{/if}
	{#each nested as f (f.id)}
		{const sectionInvalid = $derived(objectInvalidTitle(s, f.path))}
		<!-- A section over text that holds JSON says so by the icon a field of it would have. -->
		{const asText = $derived(
			typeof f.value === 'string'
				&& fieldKind(f.key, f.value, value, s.format, f.fieldOptions)
		)}
		{#if f.id === tab}
			<!-- The table its tab shows: the tab names it, so no heading of its own. -->
			<div
				id="{uid}-table"
				role="tabpanel"
				data-key={f.id}
				data-path={pathAttr(s, f.path)}
				class="au-table-panel"
				{@attach fieldMenuOn(f.path, f.value)}
			>
				<Value
					value={f.value}
					key={f.key}
					parent={value}
					path={f.path}
					fieldOptions={sectionOptions(f)}
					depth={depth + 1}
				/>
			</div>
		{:else}
			<details
				open={isOpen(f)}
				ontoggle={(e) => (toggled[f.id] = e.currentTarget.open)}
				data-key={f.id}
				data-path={pathAttr(s, f.path)}
				class={['au-section section', { card: depth === 0 }]}
			>
				<!-- A document's own sections are cards; deeper ones hang off a guide line, no box. -->
				<summary
					class={[
						'au-section-title title',
						{
							'au-invalid': !!sectionInvalid,
							deep: depth > 0,
							roomy: isOpen(f) && numberable(f)
						}
					]}
					{@attach tooltip(() => sectionInvalid)}
					{@attach fieldMenuOn(f.path, f.value)}
				>
					<!-- Turned by its own section only: `group-open` would follow any open section around it. -->
					<IconChevronRight
						class="chevron line-icon"
						aria-hidden="true"
					/>
					{#if asText === 'json' || asText === 'cut'}
						<FieldIcon kind={asText} />
					{/if}
					<span
						class={keyMarkClass(markOf(f))}
						{@attach tooltip(() =>
							fieldTip(
								f,
								f.labels.length > 1
									? f.path.slice(path.length).join('.')
									: keyTooltip(f.key, f.label)
							)
						)}
					>
						{#each f.labels as l, i (i)}{#if i}<span class="step">
									›
								</span>{/if}{l}{/each}
					</span>
					<!-- An open section shows its content; the summary only helps while it's collapsed. -->
					{#if !isOpen(f)}
						{const summary = $derived(
							summarize(f.value, f.fieldOptions?.title, s.format.locale)
						)}
						{#if summary !== UNSUMMARIZED}
							<!-- Keys with their values read as the object they are: `{type: string}`. -->
							<span class="gist">
								{summary
								=== fieldsSummary(unwrap(f.value), f.fieldOptions?.title)
									? `{${summary}}`
									: summary}
							</span>
						{/if}
					{/if}
				</summary>
				{#if isOpen(f) && numberable(f)}
					<!-- Over the summary's end, not inside it: a button inside the summary is a control
				     within a control, which screen readers announce as one. -->
					<button
						class={['icon-button positions', { deep: depth > 0 }]}
						aria-pressed={!!indexed[f.id]}
						aria-label={t('value.showPositions')}
						{@attach tooltip(() =>
							indexed[f.id]
								? t('value.hidePositions')
								: t('value.showPositionsTitle')
						)}
						onclick={() => (indexed[f.id] = !indexed[f.id])}
					>
						<IconHash
							class="icon"
							aria-hidden="true"
						/>
					</button>
				{/if}
				{#if isOpen(f)}
					<div class={['au-section-body body', { deep: depth > 0 }]}>
						{#if unwrap(f.value) !== f.value}
							<!-- JSON in a string: a document of its own. -->
							<JsonDocument
								value={unwrap(f.value)}
								key={f.key}
								path={f.path}
								fieldOptions={f.fieldOptions}
								depth={depth + 1}
								indexes={!!indexed[f.id]}
							/>
						{:else}
							<Value
								value={f.value}
								key={f.key}
								parent={value}
								path={f.path}
								fieldOptions={sectionOptions(f)}
								depth={depth + 1}
								indexes={!!indexed[f.id]}
							/>
						{/if}
					</div>
				{/if}
			</details>
		{/if}
	{/each}

	{#if fields.length > limit}
		<button
			class="link more"
			onclick={() => (limit += STEP)}
		>
			{t('value.showMoreFields', {
				shown: String(Math.min(STEP, fields.length - limit)),
				count: fields.length - limit,
				n: String(fields.length - limit)
			})}
		</button>
	{/if}
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.all-hidden {
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-muted);
		}
		.missing {
			margin-bottom: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-bad);
		}
		/* The warning mark leads the line, as the schema's flag leads the missing fields' line. */
		.note {
			display: flex;
			align-items: baseline;
			margin-bottom: 0.5rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-warn-ink);
		}
		.note::after {
			order: -1;
			align-self: center;
			margin-inline: 0 0.4em;
		}
		.section {
			position: relative;
		}
		.card {
			/* Split across sheets: each part closed in its own border, not one box open at the cut. */
			box-decoration-break: clone;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-lg);
			--page-bg: color-mix(
				in oklab,
				var(--color-surface) 60%,
				var(--color-canvas)
			);
			background-color: var(--page-bg);
		}
		.title {
			/* On paper, a section's title starts the sheet its content does. */
			break-after: avoid;
			display: flex;
			align-items: baseline;
			gap: 0.5rem;
			padding: 0.5rem 0.75rem;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			font-weight: 600;
			color: var(--color-ink-soft);
			user-select: none;
			&.roomy {
				padding-right: 2.25rem;
			}
			&.deep {
				padding: 0.125rem 0;
				&.roomy {
					padding-right: 1.75rem;
				}
			}
		}
		.title :global(.chevron) {
			color: var(--color-muted);
		}
		.step {
			margin-inline: 0.375rem;
			font-weight: 400;
			color: var(--color-muted);
		}
		.gist {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			font-weight: 400;
			color: var(--color-muted);
		}
		.positions {
			position: absolute;
			top: 0.375rem;
			right: 0.75rem;
			display: grid;
			place-items: center;
			width: 1.5rem;
			height: 1.5rem;
			padding: 0;
			&.deep {
				top: 0;
				right: 0;
			}
		}
		.positions :global(.icon) {
			width: 0.875rem;
			height: 0.875rem;
		}
		/* Nor at the top edge of the body or anything first in it, which would leave the title and
		   an empty box at the foot of a sheet. */
		@media print {
			.body,
			.body :global(:first-child) {
				break-before: avoid;
			}
		}
		.body {
			min-width: 0;
			padding: 0.75rem;
			border-top: 1px solid var(--color-line-faint);
			&.deep {
				margin: 0.25rem 0 0 0.375rem;
				padding: 0.25rem 0 0.25rem 1rem;
				border-top-width: 0;
				border-left: 1px solid var(--color-line);
			}
		}
		.more {
			align-self: flex-start;
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
		}
	}
</style>
