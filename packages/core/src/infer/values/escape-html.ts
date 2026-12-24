// No imports, so plain Node scripts can import it.

/** Escapes text so it can go into HTML or XML content or a double-quoted attribute. */
export const escapeHtml = (s: string) =>
	s
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;');

/** Undoes what escapeHtml does, which is micromark's escaping too. */
export const unescapeHtml = (s: string) =>
	s
		.replaceAll('&lt;', '<')
		.replaceAll('&gt;', '>')
		.replaceAll('&quot;', '"')
		.replaceAll('&amp;', '&');
