// Holds a document as a host might hold it: in deep $state, its objects proxies a worker can't receive.

export function proxied(value: unknown, files: Record<string, string>) {
	const doc = $state({ value, files });
	return doc;
}
