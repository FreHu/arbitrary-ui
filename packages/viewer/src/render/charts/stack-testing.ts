import type { Stack } from '@arbitrary-ui/core/infer/shapes/bars';

/** Groups `labels` with a series per entry of `series`, its values in the groups' order. */
export function stackOf(
	labels: string[],
	series: Record<string, number[]>
): Stack {
	const names = Object.keys(series);
	return {
		series: names.map((label) => ({ key: label, label })),
		bars: labels.map((label, i) => {
			const values = names.map((n) => series[n][i]);
			return {
				label,
				values,
				total: values.reduce((a, b) => a + b, 0)
			};
		}),
		other: false,
		clipped: false,
		notAmounts: false
	};
}
