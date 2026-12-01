// No imports, so plain Node scripts can import it.

/** Escapes text so it can go into HTML or XML content or a double-quoted attribute. */
export const escapeHtml = (s: string) =>
	s
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');
