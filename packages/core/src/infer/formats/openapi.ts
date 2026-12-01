import { isPlainObject } from '../guards';
import type { FieldOptions } from '../aui';

/**
 * Decides whether a value is an OpenAPI 3.x or Swagger 2.0 document, by the version field its root must have. Its
 * `description`s are CommonMark: the specification says so, so nothing is guessed.
 * https://spec.openapis.org/oas/v3.1.0#rich-text-formatting
 */
export const isOpenApi = (v: unknown): boolean =>
	isPlainObject(v)
	&& ((typeof v.openapi === 'string' && /^3\./.test(v.openapi))
		|| v.swagger === '2.0');

/** Gives a field's option inside an OpenAPI document: its descriptions as markdown, unless an option says otherwise. */
export function openApiOptions(
	key: string | undefined,
	fieldOptions: FieldOptions | undefined
): FieldOptions | undefined {
	return key === 'description' && !fieldOptions?.format
		? { ...fieldOptions, format: 'markdown' }
		: fieldOptions;
}
