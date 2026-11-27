import type { AuiEdit } from '@arbitrary-ui/core/infer/aui-edit';
import type { RenderSettings } from './context';

/**
 * Offers a view's edits to Save view (RenderSettings.viewEdits) while the component that calls
 * this, during its setup, lives.
 */
export function offerViewEdits(
	settings: Pick<RenderSettings, 'viewEdits'>,
	edits: () => readonly AuiEdit[]
) {
	const key = {};
	$effect(() => {
		const registry = settings.viewEdits;
		if (!registry) return;
		registry.set(key, edits());
		return () => registry.delete(key);
	});
}
