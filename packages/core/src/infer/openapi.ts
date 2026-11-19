import { isPlainObject } from './guards';
import type { Hint } from './hints';

/**
 * Decides whether a value is an OpenAPI 3.x or Swagger 2.0 document, by the version field its root must have. Its
 * `description`s are CommonMark: the specification says so, so nothing is guessed.
 * https://spec.openapis.org/oas/v3.1.0#rich-text-formatting
 */
export const isOpenApi = (v: unknown): boolean =>
	isPlainObject(v)
	&& ((typeof v.openapi === 'string' && /^3\./.test(v.openapi))
		|| v.swagger === '2.0');

/** Gives a field's hint inside an OpenAPI document: its descriptions as markdown, unless a hint says otherwise. */
export function openApiHint(
	key: string | undefined,
	hint: Hint | undefined
): Hint | undefined {
	return key === 'description' && !hint?.format
		? { ...hint, format: 'markdown' }
		: hint;
}
