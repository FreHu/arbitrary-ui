<script lang="ts">
	import {
		numberText,
		readTypedNumber
	} from '@arbitrary-ui/core/infer/values/typed-edit';
	import { settings } from '../context';

	/**
	 * Takes a number as text, with the reader's locale's decimal separator (`1,5` in Czech) or a dot, as
	 * the date fields take days in the locale's order: a native number field follows the browser's
	 * language. Text that reads as no number leaves the value as it was and is marked.
	 */
	let {
		value,
		label,
		placeholder,
		onchange
	}: {
		value: number | undefined;
		label: string;
		placeholder?: string;
		/** `undefined` once the field is emptied. */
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

	const read = $derived(
		text.trim() ? readTypedNumber(text, locale) : undefined
	);

	function typed(next: string) {
		text = next;
		const n = next.trim() ? readTypedNumber(next, locale) : undefined;
		if (next.trim() && n === undefined) return;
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
