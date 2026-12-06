<script lang="ts">
	// Tries the formula box against an example's orders: what the parser made of the text, and what
	// the formula holds. Developer-only, in English.
	import orders from '@arbitrary-ui/examples/tables/orders-with-nested-objects.json';
	import {
		shapeOf,
		shapeOfValues,
		type RecordShape,
		type Shape
	} from '@arbitrary-ui/core/infer/formula/shapes';
	import {
		parseFormula,
		treeText
	} from '@arbitrary-ui/core/infer/formula/syntax';
	import { valueCounts } from '@arbitrary-ui/core/infer/formula/table';
	import FormulaInput from '@arbitrary-ui/viewer/render/formula/FormulaInput.svelte';
	import { compileFormula } from '@arbitrary-ui/core/infer/formula/compile';
	import { computeColumn } from '@arbitrary-ui/core/infer/formula/run';
	import { stringify } from '@arbitrary-ui/core/infer/json';

	const row = shapeOfValues(orders) as RecordShape;
	const items = orders.map((cells, key) => ({ key, cells }));
	const valuesOf = (field: string) => valueCounts(items, field);
	let formula = $state('sum(lineItems[quantity > 1].total)');
	const parsed = $derived(parseFormula(formula));

	// What the formula gives for the first orders, or why it can't run.
	const results = $derived.by(() => {
		const f = compileFormula(formula);
		if ('error' in f) return [`can't run: ${f.error.code}`];
		const run = computeColumn(items.slice(0, 5), f);
		return run.values.map((v, i) => {
			const e = run.errors.get(i);
			return e ? `fails: ${e.code} ${stringify(e.detail)}` : stringify(v);
		});
	});

	function shapeText(s: Shape): string {
		if (s.kind === 'list') return `list of ${shapeText(s.of)}`;
		if (s.kind === 'record')
			return `record {${[...s.fields.keys()].join(', ')}}`;
		return s.kind;
	}

	const STARTS = [
		'sum(lineItems[].total)',
		'lineItems[quantity > 1].count()',
		'all(lineItems[quantity >= 1])',
		'customer.name.lower().trim()',
		'sum(lineItems[].(unitPrice * quantity))',
		'placedAt.addMonths(1)',
		'status = "paid" and payment.amount > 100'
	];
</script>

<main class="lab">
	<h1>Formula lab</h1>
	<p>
		The items of <code>tables/orders-with-nested-objects.json</code>. Type to
		get suggestions, Ctrl+Space to ask for them anywhere.
	</p>
	<FormulaInput
		bind:value={formula}
		{row}
		{valuesOf}
	/>
	<div class="starts">
		{#each STARTS as s (s)}
			<button
				class="tool-button"
				onclick={() => (formula = s)}
			>
				<code>{s}</code>
			</button>
		{/each}
	</div>
	<dl>
		<dt>Tree</dt>
		<dd><code>{treeText(parsed.node)}</code></dd>
		<dt>Gives</dt>
		<dd>
			{#each results as r, i (i)}
				<div><code>{orders[i]?.orderNumber}</code> {r}</div>
			{/each}
		</dd>
		<dt>Holds</dt>
		<dd>{shapeText(shapeOf(parsed.node, { item: row, row }))}</dd>
		<dt>Problems</dt>
		<dd>
			{#each parsed.problems as p, i (i)}
				<div>
					<code>{p.code}</code> at {p.start}–{p.end}
					{p.write ?? ''}
					{p.found ?? ''}
				</div>
			{:else}
				none
			{/each}
		</dd>
		<dt>Fields</dt>
		<dd>{shapeText(row)}</dd>
	</dl>
</main>

<style>
	.lab {
		display: grid;
		gap: 1rem;
		max-width: 48rem;
		margin: 2rem auto;
		padding: 0 1rem;
	}
	.starts {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
	}
	dl {
		display: grid;
		grid-template-columns: max-content 1fr;
		gap: 0.5rem 1rem;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
</style>
