// Fills a message template from the values beside it, as .NET's loggers write them:
// "Order {OrderId} shipped" with OrderId 1042 is "Order 1042 shipped".
import { stringify } from '../json';

/** Matches a template's hole: `{Name}`, `{@Name}`, `{$Name}`, `{Name:x8}`, `{Name,10}`; `{{` and `}}` are braces. */
const HOLE = /\{\{|\}\}|\{([@$]?)([\w.]+)(,-?\d+)?(:[^}]*)?\}/g;

/**
 * Fills a template's holes from a record's fields, as Serilog renders it. A hole with a format
 * (`{N:x8}`) takes the next of `renderings`, the texts the logger wrote for those, in order. Text goes
 * in as itself, the rest as JSON, an integer past 2^53 in its digits. A hole naming no field stays.
 */
export function fillTemplate(
	template: string,
	record: Record<string, unknown>,
	renderings: unknown
): string {
	const texts = Array.isArray(renderings) ? renderings : [];
	let formatted = 0;
	return template.replace(HOLE, (hole, _how, name: string, _width, format) => {
		if (hole === '{{') return '{';
		if (hole === '}}') return '}';
		if (format !== undefined && formatted < texts.length)
			return String(texts[formatted++]);
		if (!Object.hasOwn(record, name)) return hole;
		const v = record[name];
		return typeof v === 'string' ? v : stringify(v);
	});
}
