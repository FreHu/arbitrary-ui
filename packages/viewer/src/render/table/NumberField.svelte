<script lang="ts">
	import { numberText } from '@arbitrary-ui/core/infer/values/typed-edit';
	import { settings } from '../context';

	/**
	 * Takes a number as text, with the reader's locale's decimal separator (`1,5` in Czech) or a dot, as
	 * the date fields take days in the locale's order: a native number field follows the browser's
	 * language. `read` reads what is typed, a unit with it. Text it can't read is marked, and is no value: `1h` on
	 * the way to `1h 30 min` never leaves the 1 behind.
	 */
	let {
		value,
		label,
		placeholder,
		read: readTyped,
		onchange
	}: {
		value: number | undefined;
		label: string;
		placeholder?: string;
		read: (typed: string) => number | undefined;
		/** `undefined` once the field is emptied, or holds what can't be read. */
		onchange: (n: number | undefined) => void;
	} = $props();

	const locale = $derived(settings().format.locale);
	let text = $state('');
	/** Remembers the number the text last read as, so a number set from outside rewrites the text. */
	let shown: number | undefined;
	$effect.pre(() => {
		if (value === shown) return;
		shown = value;
		text = value === undefined ? '' : numberText(value, locale);
	});

	const read = $derived(text.trim() ? readTyped(text) : undefined);

	function typed(next: string) {
		text = next;
		const n = next.trim() ? readTyped(next) : undefined;
		shown = n;
		onchange(n);
	}
</script>

<input
	class="form-control popup-field"
	type="text"
	inputmode="decimal"
	autocomplete="off"
	aria-label={label}
	aria-invalid={!!text.trim() && read === undefined}
	{placeholder}
	value={text}
	oninput={(e) => typed(e.currentTarget.value)}
/>
