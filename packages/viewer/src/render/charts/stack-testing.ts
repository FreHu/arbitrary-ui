import type { Stack } from '@arbitrary-ui/core/infer/shapes/bars';
import {
	bucketLabel,
	periodKey,
	periodSpan,
	type DateBucket
} from '@arbitrary-ui/core/infer/shapes/buckets';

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
		notAmounts: false
	};
}

/**
 * Groups `dates` by `period` with a series per entry of `series`; an undefined date is the group of items
 * without one.
 */
export function stackOver(
	dates: (string | undefined)[],
	period: DateBucket,
	series: Record<string, number[]>
): Stack {
	const times = dates.map((d) => (d === undefined ? undefined : Date.parse(d)));
	const stack = stackOf(
		times.map((time) =>
			time === undefined
				? '(empty)'
				: bucketLabel(periodKey(time, period), period, 'en-US')
		),
		series
	);
	return {
		...stack,
		bars: stack.bars.map((bar, i) => {
			const time = times[i];
			return time === undefined
				? bar
				: { ...bar, span: periodSpan(time, period) };
		})
	};
}
