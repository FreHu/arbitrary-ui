import type { Path } from '@arbitrary-ui/core/infer/aui';
import type { RenderSettings } from '../context';
import { SchemaCheck } from '../schema-check.svelte';
import { errorsUnder, variantsUnder } from '../schema-index';

/** Holds a file a markdown document shows in place: its data, and the schema it goes by. */
interface CheckedFile {
	value: unknown;
	schema?: string;
	/** Holds the files the schema's `$ref`s reach, by path from its folder. */
	files?: Record<string, string>;
}

/**
 * Checks a file shown inside a document against its own schema, as the file opened alone is checked, and
 * gives what it finds at the file's place in the document. Make it while a component starts.
 */
export class EmbedCheck {
	readonly #check = new SchemaCheck();
	readonly #s: RenderSettings;
	readonly #path: () => Path;

	constructor(s: RenderSettings, path: () => Path, file: () => CheckedFile) {
		this.#s = s;
		this.#path = path;
		$effect(() => {
			const { value, schema, files } = file();
			this.#check.run(value, schema, files);
		});
		$effect(() => () => this.#check.stop());
	}

	/** Says why the file couldn't be checked (SchemaCheck.unchecked). */
	get unchecked() {
		return this.#check.unchecked;
	}

	/** Gives the settings the file is drawn under: what breaks its schema beside what breaks the document's. */
	settings(): PropertyDescriptorMap {
		const check = this.#check;
		const s = this.#s;
		return {
			schemaErrors: {
				get: () =>
					check.result
						? errorsUnder(check.result, this.#path(), s.schemaErrors)
						: s.schemaErrors
			},
			schemaVariants: {
				get: () =>
					check.variants
						? variantsUnder(check.variants, this.#path(), s.schemaVariants)
						: s.schemaVariants
			}
		};
	}
}
