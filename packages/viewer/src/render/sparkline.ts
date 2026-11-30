import { t } from '@arbitrary-ui/core/i18n/language.svelte';
import { extentOrZero } from '@arbitrary-ui/core/infer/guards';

/** Sets the drawing's size, in pixels. */
export const SPARK_W = 80;
export const SPARK_H = 20;
/** Sets how many values show on hover: every value, up to a screenful. */
const SHOWN = 60;

/**
 * Works out a sparkline from its values: the line's points, where it ends, the label a screen
 * reader gets and the values the tooltip lists, each formatted by `format`.
 */
export function sparkline(values: number[], format: (n: number) => string) {
	const { min, max } = extentOrZero(values);
	const at = (v: number, i: number) => {
		const x = (i / (values.length - 1)) * (SPARK_W - 4) + 2;
		const y =
			max === min
				? SPARK_H / 2
				: SPARK_H - 2 - ((v - min) / (max - min)) * (SPARK_H - 4);
		return [x, y] as const;
	};
	const last = values.at(-1)!;
	const more = values.length - SHOWN;
	return {
		points: values.map((v, i) => at(v, i).join(',')).join(' '),
		end: at(last, values.length - 1),
		lastText: format(last),
		label: t('value.sparkline', {
			count: values.length,
			first: format(values[0]),
			last: format(last),
			min: format(min),
			max: format(max)
		}),
		listed:
			values.slice(0, SHOWN).map(format).join(', ')
			+ (more > 0 ? `, ${t('value.moreItems', { n: more, count: more })}` : '')
	};
}
