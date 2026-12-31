<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip.svelte.ts';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import { sampleLine, type ReadFile } from '@arbitrary-ui/core/input/decode';
	import { ENCODINGS } from '@arbitrary-ui/core/input/text-in';
	import { numberFormat } from '@arbitrary-ui/core/i18n/intl';
	import Banner from './Banner.svelte';

	/**
	 * Lists the files that weren't UTF-8: what each was read as, a line where a wrong guess shows, and the
	 * encodings to read it as instead. A guess is never silent: short texts fool the detector.
	 */
	let {
		files,
		saving,
		onpick
	}: {
		files: ReadFile[];
		/** The file is open from disk, where saving writes it back. */
		saving: boolean;
		onpick: (name: string, encoding: string) => void;
	} = $props();

	const percent = numberFormat(undefined, { style: 'percent' });
</script>

<Banner
	tone="warn"
	class="encoding-notice"
>
	{#each files as f (f.name)}
		{const d = $derived(f.decoded)}
		{const likely = $derived(d.candidates ?? [])}
		{const sample = $derived(sampleLine(d.text))}
		<div class="file">
			<label class="pick">
				{t(d.by === 'chosen' ? 'encoding.chosen' : 'encoding.guessed', {
					file: f.name
				})}
				<select
					class="form-control encoding"
					value={d.encoding}
					onchange={(e) => onpick(f.name, e.currentTarget.value)}
				>
					{#if likely.length}
						<optgroup label={t('encoding.likely')}>
							{#each likely as c (c.encoding)}<option value={c.encoding}>
									{c.lang
										? t('encoding.candidateLang', {
												encoding: c.encoding,
												lang: c.lang,
												confidence: percent.format(c.confidence / 100)
											})
										: t('encoding.candidate', {
												encoding: c.encoding,
												confidence: percent.format(c.confidence / 100)
											})}
								</option>{/each}
						</optgroup>
					{/if}
					<optgroup label={t('encoding.all')}>
						{#each ENCODINGS.filter((e) => !likely.some((c) => c.encoding === e)) as e (e)}<option
								value={e}
							>
								{e}
							</option>{/each}
					</optgroup>
				</select>
			</label>
			{#if saving}<span>{t('encoding.savesAs')}</span>{/if}
		</div>
		{#if sample}
			<div
				class="sample"
				{@attach tooltip(() => t('encoding.sampleTitle'))}
			>
				{sample}
			</div>
		{/if}
	{/each}
</Banner>

<style>
	@layer reset, base, components;
	@layer components {
		/* The banner is Banner's element, so its class has no scope here. */
		:global(.encoding-notice) {
			display: flex;
			flex-direction: column;
			gap: 0.375rem;
		}
		.file {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			gap: 0.25rem 0.5rem;
		}
		.pick {
			display: flex;
			align-items: center;
			gap: 0.375rem;
		}
		.encoding {
			padding: 0.125rem 0.25rem;
			border-color: var(--color-warn-line);
			border-radius: var(--radius-sm);
			color: var(--color-ink);
		}
		.sample {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-family: var(--font-mono);
			color: var(--color-ink-soft);
		}
	}
</style>
