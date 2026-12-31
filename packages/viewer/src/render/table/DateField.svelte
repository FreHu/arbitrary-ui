<script lang="ts">
	import IconCalendar from '~icons/lucide/calendar';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { bucketKey } from '@arbitrary-ui/core/infer/shapes/buckets';
	import {
		readTypedDay,
		dayAsTyped,
		spelledDay
	} from '@arbitrary-ui/core/infer/values/typed-date';
	import { settings } from '../context';
	import { steppedDay } from './date-field';
	import { tooltip } from '../tooltip.svelte.ts';
	import { composing } from '../typing';

	/**
	 * Takes a day as text, in the order the reader's locale writes dates (`25. 11. 2026`), not the
	 * browser's: a native date field follows the browser's language. A month as a word (`3 Mar 2026`,
	 * as the filter's chips write it) and a date with a time read too. Says under it what it read.
	 * Up and Down step a day; the calendar button opens the browser's own calendar, for those who
	 * want one.
	 */
	let {
		value,
		label,
		min,
		max,
		onchange
	}: {
		/** Holds the day, `yyyy-mm-dd`. */
		value: string | undefined;
		label: string;
		min?: string;
		max?: string;
		/** `undefined` once the field is emptied. */
		onchange: (day: string | undefined) => void;
	} = $props();

	const s = settings();
	const locale = $derived(s.format.locale);
	const today = $derived(bucketKey(new Date(), 'day', s.format.timeZone));
	let text = $state('');
	let picker = $state<HTMLInputElement>();
	/** Remembers the day the text last read as, so a day set from outside rewrites the text. */
	let shown: string | undefined;
	$effect.pre(() => {
		if (value === shown) return;
		shown = value;
		text = value ? dayAsTyped(value, locale) : '';
	});

	const read = $derived(
		text.trim()
			? readTypedDay(text, locale, Number(today.slice(0, 4)))
			: undefined
	);

	function set(day: string | undefined) {
		shown = day;
		onchange(day);
	}
	function typed(next: string) {
		text = next;
		if (!next.trim()) set(undefined);
		else if (read) set(read);
	}
	/** Steps a day on Up or Down (steppedDay) and writes it in. */
	function step(e: KeyboardEvent) {
		if (composing(e)) return;
		const day = steppedDay(e.key, read, { min, max, today });
		if (!day) return;
		e.preventDefault();
		text = dayAsTyped(day, locale);
		set(day);
	}
</script>

<div class="date-field">
	<div class="box">
		<input
			class="form-control popup-field"
			type="text"
			inputmode="numeric"
			autocomplete="off"
			aria-label={label}
			aria-invalid={!!text.trim() && !read}
			placeholder={dayAsTyped(today, locale)}
			value={text}
			oninput={(e) => typed(e.currentTarget.value)}
			onkeydown={step}
		/>
		<button
			class="calendar"
			aria-label={t('filter.calendar')}
			{@attach tooltip(() => t('filter.calendar'))}
			onclick={() => picker?.showPicker()}
		>
			<IconCalendar aria-hidden="true" />
		</button>
		<!-- The browser's calendar, opened by the button: never typed in, so its order doesn't matter. -->
		<input
			bind:this={picker}
			class="picker"
			type="date"
			tabindex="-1"
			aria-hidden="true"
			{min}
			{max}
			value={read ?? ''}
			onchange={(e) => {
				const day = e.currentTarget.value;
				if (!day) return;
				text = dayAsTyped(day, locale);
				set(day);
			}}
		/>
	</div>
	<!-- What the text was read as, so 03/04 can't be taken the wrong way unseen. -->
	<span
		class={['said', { wrong: !!text.trim() && !read }]}
		aria-live="polite"
	>
		{#if read}
			{spelledDay(read, locale)}
		{:else if text.trim()}
			{t('filter.notADate')}
		{/if}
	</span>
</div>

<style>
	@layer reset, base, components;
	@layer components {
		.date-field {
			display: flex;
			flex: 1;
			flex-direction: column;
			gap: 0.125rem;
			min-width: 0;
		}
		.box {
			position: relative;
			display: flex;
			& input[type='text'] {
				width: 100%;
				padding-right: 1.75rem;
			}
		}
		.calendar {
			position: absolute;
			inset-block: 0;
			right: 0.25rem;
			display: inline-flex;
			align-items: center;
			padding-inline: 0.25rem;
			color: var(--color-muted);
			& :global(svg) {
				width: 1em;
				height: 1em;
			}
			@media (hover: hover) {
				&:hover {
					color: var(--color-ink);
				}
			}
		}
		/* Only its calendar shows, opened from the button; the field itself takes no room. */
		.picker {
			position: absolute;
			right: 0;
			bottom: 0;
			width: 1px;
			height: 1px;
			opacity: 0;
			pointer-events: none;
		}
		.said {
			min-height: var(--text-xs--line-height);
			font-size: var(--text-xs);
			line-height: var(--text-xs--line-height);
			color: var(--color-muted);
			&.wrong {
				color: var(--color-bad);
			}
		}
	}
</style>
