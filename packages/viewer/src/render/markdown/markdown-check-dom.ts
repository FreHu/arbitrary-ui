// Gives the markdown check's worker the one piece of a DOM micromark asks for. Its entity decoder,
// in the build for browsers, makes an element as it loads and decodes `&name;` through it; a worker
// has no DOM and would fail as it starts. Here the element decodes nothing, so every `&name;` reads
// as text: the worker only times the reading, which costs the same, and nothing it reads reaches the
// page. Imported before micromark, so it is there when the decoder loads.
const scope = globalThis as { document?: unknown };
scope.document ??= {
	createElement: () => {
		let html = '';
		return {
			set innerHTML(value: string) {
				html = value;
			},
			get textContent() {
				return html;
			}
		};
	}
};
