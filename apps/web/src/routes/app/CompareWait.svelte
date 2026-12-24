<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import Banner from './Banner.svelte';

	/**
	 * Waits, above the document, for what to compare it with: the next text or file opened, however it is.
	 * The keyboard starts on Paste, so Ctrl+V works from there too.
	 */
	let {
		onpaste,
		onpick,
		oncancel
	}: {
		onpaste: () => void;
		onpick: () => void;
		oncancel: () => void;
	} = $props();

	const focused = (button: HTMLButtonElement) => button.focus();
</script>

<Banner
	tone="note"
	class="waits"
>
	<div class="ask">
		<span class="words">{t('app.compareWithWhat')}</span>
		<div class="ways">
			<button
				{@attach focused}
				onclick={onpaste}
			>
				{t('app.paste')}
			</button>
			<button onclick={onpick}>{t('app.openFiles')}</button>
			<button onclick={oncancel}>{t('common.cancel')}</button>
		</div>
	</div>
</Banner>

<style>
	@layer reset, base, components;
	@layer components {
		/* On a phone the buttons go under the words. */
		.ask {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.375rem 0.75rem;
		}
		.words {
			flex: 1 1 16rem;
		}
		.ways {
			display: flex;
			gap: 1rem;
			& button {
				@media (hover: hover) {
					&:hover {
						text-decoration-line: underline;
					}
				}
				@media (pointer: coarse) {
					padding-block: 0.375rem;
				}
			}
		}
	}
</style>
