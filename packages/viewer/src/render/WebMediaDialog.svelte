<script lang="ts">
	import { onMount } from 'svelte';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import type { MediaKind, WebMediaAnswer } from './web-media';

	/**
	 * Asks before an image, sound or video loads from the web: what loading it tells its site,
	 * then this one, always (where the host keeps the choice), or nothing.
	 */
	let {
		host,
		kind,
		canAlways,
		onanswer
	}: {
		host: string;
		kind: MediaKind;
		/** The host keeps the choice, so "Always" is offered. */
		canAlways: boolean;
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
	class="au-web-media dialog"
	aria-labelledby={title}
	onclose={() => answer('no')}
>
	<h2
		id={title}
		class="title"
	>
		{t('webMedia.title', { host })}
	</h2>
	<p class="body">{t('webMedia.body', { host, kind })}</p>
	<div class="answers">
		<button
			class="primary-button once"
			onclick={() => answer('once')}
		>
			{t('webMedia.once', { kind })}
		</button>
		{#if canAlways}
			<button
				class="secondary-button"
				onclick={() => answer('always')}
			>
				{t('webMedia.always')}
			</button>
			<p class="always-note">{t('webMedia.alwaysNote')}</p>
		{/if}
		<button
			class="cancel"
			onclick={() => answer('no')}
		>
			{t('webMedia.cancel')}
		</button>
	</div>
</dialog>

<style>
	@layer reset, base, components;
	@layer components {
		.dialog {
			margin: auto;
			width: min(26rem, calc(100vw - 2rem));
			padding: 1rem;
			border: 1px solid var(--color-line);
			border-radius: var(--radius-lg);
			background-color: var(--color-surface);
			font-size: var(--text-sm);
			line-height: var(--text-sm--line-height);
			color: var(--color-ink);
			box-shadow: var(--shadow-xl);
			&::backdrop {
				background-color: color-mix(
					in oklab,
					var(--color-black) 40%,
					transparent
				);
			}
		}
		.title {
			margin-bottom: 0.5rem;
			font-size: var(--text-base);
			line-height: var(--text-base--line-height);
			font-weight: 600;
		}
		.body {
			margin-bottom: 1rem;
			color: var(--color-ink-soft);
		}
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
		.always-note {
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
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
