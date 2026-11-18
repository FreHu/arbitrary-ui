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
</script>

{#snippet entry(id: string, name: string, colours: string[], title?: string)}
	<li>
		<button
			class="side-item theme"
			class:on={active === id}
			aria-pressed={active === id}
			use:tooltip={title}
			onclick={() => (active = id)}
		>
			<span
				class="colours"
				aria-hidden="true"
			>
				{#each colours as c, i (i)}<span
						class="colour"
						style:background={c}
					></span>{/each}
			</span>
			<span class="name">{name}</span>
		</button>
	</li>
{/snippet}

<SidebarSection
	id="theme-list"
	title={t('sidebar.themes')}
	startsClosed
>
	{#snippet icon()}
		<IconPalette aria-hidden="true" />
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
					class="folder"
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

<style>
	@layer reset, base, components;
	@layer components {
		.theme {
			gap: 0.5rem;
		}
		.colours {
			display: flex;
			flex-shrink: 0;
			overflow: hidden;
			border: 1px solid color-mix(in oklab, var(--color-black) 10%, transparent);
			border-radius: var(--radius-sm);
		}
		:global([data-theme='dark']) .colours {
			border-color: color-mix(in oklab, var(--color-white) 10%, transparent);
		}
		.colour {
			width: 0.625rem;
			height: 0.625rem;
		}
		.name,
		.folder {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.folder {
			padding: 0.5rem 0.5rem 0.125rem;
			font-size: 11px;
			color: var(--color-muted);
		}
	}
</style>
