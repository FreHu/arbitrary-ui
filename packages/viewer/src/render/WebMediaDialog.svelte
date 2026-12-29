<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		domainEntries,
		type SiteChoices
	} from '@arbitrary-ui/core/infer/web-sites';
	import type { WebMediaAnswer } from './web-media';
	import BuiltAddresses from './BuiltAddresses.svelte';

	/**
	 * Asks before an image, sound or video loads from the web: what loading it tells its site, then
	 * this one, its site or domain from now on (where the host keeps the list), or nothing.
	 */
	let {
		host,
		site,
		choices,
		onPage,
		built,
		onanswer
	}: {
		/** Names the site or sites asked about. */
		host: string;
		/** Names the site of the sound or the images asked for. */
		site: string;
		/** Offers to keep allowing the site, and its domain: unset where the host keeps no list. */
		choices?: SiteChoices;
		/** Counts the site's images waiting on the page (`n` formatted), when the question is about those. */
		onPage?: { count: number; n: string };
		/** Lists the addresses waiting that hold values of the file, when the question is about those. */
		built?: readonly string[];
		onanswer: (a: WebMediaAnswer) => void;
	} = $props();

	const title = $props.id();
	let dialog = $state<HTMLDialogElement>();
	let answered = false;
	const answer = (a: WebMediaAnswer) => {
		if (answered) return;
		answered = true;
		dialog?.close();
		onanswer(a);
	};
	onMount(() => dialog?.showModal());
</script>

<!-- A modal in the top layer: above sticky headers, popups and a maximized table. Esc cancels. -->
<dialog
	bind:this={dialog}
	class="au-web-media modal question"
	aria-labelledby={title}
	onclose={() => answer('no')}
>
	<h2
		id={title}
		class="question-title"
	>
		{t('webMedia.title', { host })}
	</h2>
	<p class="question-body">
		{t('webMedia.privacy')}
		{onPage === undefined
			? t('webMedia.body', { host: site })
			: t('webMedia.siteBody', { host: site, ...onPage })}
	</p>
	{#if built}
		<div class="question-body"><BuiltAddresses addresses={built} /></div>
	{/if}
	<div class="answers">
		<button
			class="primary-button once"
			onclick={() => answer('once')}
		>
			{#if built}
				{t('webMedia.builtOnce')}
			{:else if onPage}
				{t('webMedia.onPage', { count: onPage.count })}
			{:else}
				{t('webMedia.once')}
			{/if}
		</button>
		{#if choices}
			<button
				class="secondary-button"
				onclick={() => answer([choices.site])}
			>
				{t('webMedia.alwaysSite', { site: choices.site })}
			</button>
			{#if choices.domain}
				<button
					class="secondary-button"
					onclick={() => answer(domainEntries(choices.domain!))}
				>
					{t('webMedia.alwaysDomain', { domain: choices.domain })}
				</button>
			{/if}
			<p class="small-note">{t('webMedia.alwaysNote')}</p>
		{/if}
		<button
			class="cancel"
			onclick={() => answer('no')}
		>
			{t('common.cancel')}
		</button>
	</div>
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.answers {
			display: flex;
			flex-direction: column;
			gap: 0.5rem;
		}
		.once {
			@media (hover: hover) {
				&:hover {
					opacity: 0.9;
				}
			}
		}
		.cancel {
			align-self: flex-end;
			padding: 0.375rem 0.75rem;
			border-radius: var(--radius-md);
			color: var(--color-ink-soft);
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
				}
			}
		}
	}
</style>
