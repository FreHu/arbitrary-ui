import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker.js?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker.js?worker';
import CssWorker from 'monaco-editor/language/css/css.worker.js?worker';
import { hintsSchema } from '@arbitrary-ui/core/infer/hints-schema';
import { HINTS_URI } from './uris';

self.MonacoEnvironment = {
	getWorker(_id, label) {
		if (label === 'json') return new JsonWorker();
		if (label === 'css') return new CssWorker();
		return new EditorWorker();
	}
};

// Validation and autocomplete for the hints tab.
monaco.json.jsonDefaults.setDiagnosticsOptions({
	validate: true,
	allowComments: true,
	trailingCommas: 'ignore',
	schemas: [
		{
			uri: 'inmemory://arbitrary-ui/hints.schema.json',
			fileMatch: [HINTS_URI],
			schema: hintsSchema()
		}
	]
});

export { monaco };
