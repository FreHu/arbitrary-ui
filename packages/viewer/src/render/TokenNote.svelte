<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { Token } from '@arbitrary-ui/core/infer/formats/token';
	import type { FormatOptions } from '@arbitrary-ui/core/infer/values';
	import { tokenProof, tokenTime } from '@arbitrary-ui/core/input/token-note';
	import { everyMinute } from './clock.svelte';

	/**
	 * Says above a decoded token whether it has expired, by the reader's clock as they read, and that its
	 * signature isn't checked. Printed too: it says what the data is worth.
	 */
	let { token, format }: { token: Token; format: FormatOptions } = $props();

	const time = $derived.by(() => {
		everyMinute();
		return tokenTime(token, Date.now(), format);
	});
</script>

<p
	class="au-token banner note"
	role="status"
>
	{t('document.token')}
	{time}
	{token.cut ? t('document.tokenCut') : ''}
	{tokenProof(token)}
</p>
