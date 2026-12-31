<script lang="ts">
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		domainEntries,
		type SiteChoices
	} from '@arbitrary-ui/core/infer/web-sites';
	import type { WebMediaAnswer } from './web-media';
	import BuiltAddresses from './BuiltAddresses.svelte';
	import QuestionDialog from './QuestionDialog.svelte';

	/**
	 * Asks before an image, sound or video loads from the web: what loading it tells its site, then
	 * nothing, this one, or its site or domain from now on (where the host keeps the list).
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

	const body = $derived(
		[
			t('webMedia.privacy'),
			onPage === undefined
				? t('webMedia.body', { host: site })
				: t('webMedia.siteBody', { host: site, ...onPage })
		].join(' ')
	);
</script>

{#snippet addresses()}
	<div class="question-body"><BuiltAddresses addresses={built!} /></div>
{/snippet}

<QuestionDialog
	class="au-web-media"
	title={t('webMedia.title', { host })}
	{body}
	details={built && addresses}
	no={t('common.cancel')}
	onanswer={() => onanswer('no')}
>
	{#snippet yes()}
		<button
			class="primary-button"
			onclick={() => onanswer('once')}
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
			<div class="always">
				<button
					class="secondary-button"
					onclick={() => onanswer([choices.site])}
				>
					{t('webMedia.alwaysSite', { site: choices.site })}
				</button>
				{#if choices.domain}
					<button
						class="secondary-button"
						onclick={() => onanswer(domainEntries(choices.domain!))}
					>
						{t('webMedia.alwaysDomain', { domain: choices.domain })}
					</button>
				{/if}
				<p class="small-note">{t('webMedia.alwaysNote')}</p>
			</div>
		{/if}
	{/snippet}
</QuestionDialog>

<style>
	@layer reset, base, components;
	@layer components {
		/* The answers for now fill their row, each from the width of its words, so that every button of
		   this question lines up at both edges. */
		:global(.au-web-media .answers > button) {
			flex: 1 1 auto;
		}

		/* What is remembered stands below the answers for now, each on a line of its own. */
		.always {
			display: flex;
			flex-basis: 100%;
			flex-direction: column;
			gap: 0.5rem;
		}
	}
</style>
