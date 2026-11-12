<script lang="ts">
	import { tooltip } from '@arbitrary-ui/viewer/render/tooltip';
	import { t } from '@arbitrary-ui/core/i18n/language.svelte';
	import {
		ENCODINGS,
		sampleLine,
		type ReadFile
	} from '@arbitrary-ui/core/input/decode';
	import Banner from './Banner.svelte';

	/**
	 * Files that weren't UTF-8: what each was read as, a line where a wrong guess shows, and the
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

	const percent = new Intl.NumberFormat(undefined, { style: 'percent' });
	const SELECT =
		'rounded border border-warn-line bg-surface px-1 py-0.5 text-ink';
</script>

<Banner
	tone="warn"
	class="flex flex-col gap-1.5"
>
	{#each files as f (f.name)}
		{@const d = f.decoded}
		{@const likely = d.candidates ?? []}
		{@const sample = sampleLine(d.text)}
		<div class="flex flex-wrap items-center gap-x-2 gap-y-1">
			<label class="flex items-center gap-1.5">
				{t(d.by === 'chosen' ? 'encoding.chosen' : 'encoding.guessed', {
					file: f.name
				})}
				<select
					class={SELECT}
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
				class="truncate font-mono text-ink-soft"
				use:tooltip={t('encoding.sampleTitle')}
			>
				{sample}
			</div>
		{/if}
	{/each}
</Banner>
