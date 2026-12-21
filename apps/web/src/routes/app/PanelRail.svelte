<!-- Shows the rail of panel toggles beside the main area: a click shows that panel beside the page, a
     click on the lit one closes it. On a phone it is a bar along the bottom. -->
<script lang="ts">
	import IconFolder from '~icons/lucide/folder';
	import IconCode from '~icons/lucide/code';
	import IconListTree from '~icons/lucide/list-tree';
	import IconFileText from '~icons/lucide/file-text';
	import IconKeyboard from '~icons/lucide/keyboard';
	import IconSlidersHorizontal from '~icons/lucide/sliders-horizontal';
	import type { PlainKey } from '@arbitrary-ui/core/i18n/index';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { chordText } from '@arbitrary-ui/viewer/render/key-list';
	import { PANEL_KINDS, type PanelKind } from './panel-layout.ts';

	let {
		kinds,
		open,
		ontoggle,
		onkeys,
		settingsOpen,
		onsettings
	}: {
		/** Lists the panels to offer, in order: the preview only beside the structure. */
		kinds: PanelKind[];
		/** Names the panel that shows, lit on the rail. */
		open: PanelKind | undefined;
		ontoggle: (kind: PanelKind) => void;
		/** Opens the list of keys, as `?` does. */
		onkeys: () => void;
		/** Says the settings page shows: its button is lit. */
		settingsOpen: boolean;
		/** Opens the settings page, or closes it where it shows. */
		onsettings: () => void;
	} = $props();

	const LABEL: Record<PanelKind, PlainKey> = {
		files: 'common.files',
		editor: 'app.paneEditor',
		outline: 'app.paneOutline',
		preview: 'app.preview'
	};
	const ICON = {
		files: IconFolder,
		editor: IconCode,
		outline: IconListTree,
		preview: IconFileText
	};
</script>

<nav
	class="rail screen-only"
	aria-label={t('app.panels')}
>
	{#each kinds as kind (kind)}
		{const Icon = $derived(ICON[kind])}
		<button
			class="toggle"
			aria-pressed={open === kind}
			aria-label={t(LABEL[kind])}
			{@attach tooltip(() =>
				t('app.panelToggle', {
					name: t(LABEL[kind]),
					key: chordText(`Alt+${PANEL_KINDS.indexOf(kind) + 1}`)
				})
			)}
			onclick={() => ontoggle(kind)}
		>
			<Icon aria-hidden="true" />
		</button>
	{/each}
	<!-- At the foot of the rail: the settings, then the list of keys. -->
	<button
		class="toggle settings"
		aria-pressed={settingsOpen}
		aria-label={t('common.settings')}
		{@attach tooltip(() => t('common.settings'))}
		onclick={onsettings}
	>
		<IconSlidersHorizontal aria-hidden="true" />
	</button>
	<button
		class="toggle"
		aria-label={t('keys.title')}
		{@attach tooltip(() => t('keys.title'))}
		onclick={onkeys}
	>
		<IconKeyboard aria-hidden="true" />
	</button>
</nav>

<style>
	@layer reset, base, components;
	@layer components {
		.rail {
			display: flex;
			flex-direction: column;
			align-items: center;
			gap: 0.25rem;
			padding: 0.5rem 0;
			width: 2.75rem;
			flex: none;
			border-right: 1px solid var(--color-line);
			background-color: var(--color-surface);
			/* A phone: a bar along the bottom, the main area above it. */
			@media (width < 48rem) {
				order: 2;
				flex-direction: row;
				justify-content: space-around;
				width: auto;
				padding: 0.25rem;
				border-right: 0;
				border-top: 1px solid var(--color-line);
			}
		}
		.toggle {
			position: relative;
			display: grid;
			place-items: center;
			width: 2.25rem;
			height: 2.25rem;
			border-radius: var(--radius-md);
			color: var(--color-muted);
			:global(svg) {
				width: 1.125rem;
				height: 1.125rem;
			}
			@media (hover: hover) {
				&:hover {
					background-color: var(--color-tint);
					color: var(--color-ink);
				}
			}
			&[aria-pressed='true'] {
				background-color: var(--color-tint);
				color: var(--color-ink);
				/* The lit panel's mark, on the side the panel opens from. */
				&::before {
					content: '';
					position: absolute;
					inset-block: 0.5rem;
					left: -0.25rem;
					width: 3px;
					border-radius: 2px;
					background-color: var(--color-accent);
					@media (width < 48rem) {
						inset-block: auto;
						top: -0.25rem;
						inset-inline: 0.5rem;
						left: 0.5rem;
						width: auto;
						height: 3px;
					}
				}
			}
		}
		/* The settings and the keys sit at the foot, apart from the panels. */
		.settings {
			margin-top: auto;
			@media (width < 48rem) {
				margin-top: 0;
			}
		}
	}
</style>
