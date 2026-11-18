import type { HintEdit } from '@arbitrary-ui/core/infer/hints-edit';
import type { RenderSettings } from './context';

/**
 * Offers a view's edits to Save view (RenderSettings.viewEdits) while the component that calls
 * this, during its setup, lives.
 */
export function offerViewEdits(
	settings: Pick<RenderSettings, 'viewEdits'>,
	edits: () => readonly HintEdit[]
) {
	const key = {};
	$effect(() => {
		const registry = settings.viewEdits;
		if (!registry) return;
		registry.set(key, edits());
		return () => registry.delete(key);
	});
}
