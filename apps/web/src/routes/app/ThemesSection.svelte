<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	// The preview's looks: the default, the built-in themes, and each opened folder's own.
	import IconPalette from '~icons/lucide/palette';
	import { swatch, type Theme } from '@arbitrary-ui/viewer/themes/index';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import SidebarSection from './SidebarSection.svelte';

	let {
		groups,
		active = $bindable()
	}: {
		/** Built in first, then a group per folder with themes. */
		groups: { label: string; themes: Theme[] }[];
		/** The chosen theme's id; '' is the default look. */
		active: string;
	} = $props();

	const item =
		'flex w-full min-w-0 items-center gap-2 rounded px-2 py-1 text-left text-xs';
	const itemOff = 'text-ink-soft hover:bg-tint';
	const itemOn = 'bg-accent-soft text-accent';
</script>

{#snippet entry(id: string, name: string, colours: string[], title?: string)}
	<li>
		<button
			class="{item} {active === id ? itemOn : itemOff}"
			aria-pressed={active === id}
			use:tooltip={title}
			onclick={() => (active = id)}
		>
			<span
				class="flex shrink-0 overflow-hidden rounded-sm border border-black/10 dark:border-white/10"
				aria-hidden="true"
			>
				{#each colours as c, i (i)}<span
						class="size-2.5"
						style:background={c}
					></span>{/each}
			</span>
			<span class="truncate">{name}</span>
		</button>
	</li>
{/snippet}

<SidebarSection
	id="themes"
	title={t('sidebar.themes')}
>
	{#snippet icon()}
		<IconPalette
			class="size-3.5"
			aria-hidden="true"
		/>
	{/snippet}
	<ul>
		{@render entry(
			'',
			t('sidebar.defaultLook'),
			swatch(''),
			t('sidebar.defaultLookTitle')
		)}
		{#each groups as g, i (g.label)}
			{#if i > 0}
				<li
					class="truncate px-2 pt-2 pb-0.5 text-[11px] text-muted"
					use:tooltip={g.label}
				>
					{g.label}
				</li>
			{/if}
			{#each g.themes as th (th.id)}
				{@render entry(th.id, th.name, swatch(th.css), th.description)}
			{/each}
		{/each}
	</ul>
</SidebarSection>
