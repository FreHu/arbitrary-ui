// What DateField's keys do to its day, apart from the field itself.
import { addDays } from '@arbitrary-ui/core/infer/values/typed-date';

/**
 * Finds the day Up or Down steps to: a day on from the day typed, else the nearest end of the
 * column's days (Up the earliest, Down the latest), else today. Returns undefined for any other key.
 */
export function steppedDay(
	key: string,
	read: string | undefined,
	ends: { min?: string; max?: string; today: string }
): string | undefined {
	if (key !== 'ArrowUp' && key !== 'ArrowDown') return undefined;
	const by = key === 'ArrowUp' ? 1 : -1;
	return read
		? addDays(read, by)
		: ((by > 0 ? ends.min : ends.max) ?? ends.today);
}
