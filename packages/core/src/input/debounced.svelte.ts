/**
 * Calls `apply` with `source()` once it has stopped changing for `delay` ms. Call during
 * component setup, like `$effect`.
 */
export function debounced<T>(
	source: () => T,
	delay: number | ((value: T) => number),
	apply: (value: T) => void
) {
	$effect(() => {
		const v = source();
		const t = setTimeout(
			() => apply(v),
			typeof delay === 'number' ? delay : delay(v)
		);
		return () => clearTimeout(t);
	});
}
