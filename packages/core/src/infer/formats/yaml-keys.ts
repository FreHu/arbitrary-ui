import { isScalar } from 'yaml';

/** Names the property a YAML map key gives its value, as toJS does: a null key as `''`, any other as its text. */
export function yamlKeyName(key: unknown): string {
	const v = isScalar(key) ? key.value : key;
	// eslint-disable-next-line @typescript-eslint/no-base-to-string -- a collection key's node writes itself as YAML
	return v === null ? '' : String(v);
}
