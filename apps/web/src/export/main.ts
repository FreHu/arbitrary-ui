// The renderer of an exported page: reads the document the page carries and shows it.
import { parseJson } from '@arbitrary-ui/core/infer/json';
import ValueViewer from '@arbitrary-ui/viewer/ValueViewer.svelte';
import { mount } from 'svelte';
import {
	DOC_ID,
	withNonFinite,
	type ExportedDoc
} from '@arbitrary-ui/viewer/export/page';
import './export.css';
import '@arbitrary-ui/shipped/install';

const { value, nonFinite, ...settings } = parseJson(
	document.getElementById(DOC_ID)!.textContent
) as ExportedDoc;
mount(ValueViewer, {
	target: document.getElementById('app')!,
	props: { value: withNonFinite(value, nonFinite), settings }
});
