<script lang="ts">
	// Says, under an exported page and on paper, which day its formulas were worked out for: `today()` there
	// is a day gone by. With `moment`, the time too, on the exporter's clock.
	import { t, uiLanguage } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		clockText,
		type FixedClock
	} from '@arbitrary-ui/core/infer/formula/fixed-clock';

	let {
		clock,
		moment,
		locale,
		timeZone
	}: {
		clock: FixedClock;
		moment: boolean;
		locale?: string;
		/** Names the zone the page shows times in; unset, the reader's. */
		timeZone?: string;
	} = $props();
</script>

<p class="au-formulas-as-of">
	{t('document.formulasAsOf', {
		when: clockText(clock, {
			moment,
			locale: locale ?? uiLanguage(),
			timeZone
		})
	})}
</p>
