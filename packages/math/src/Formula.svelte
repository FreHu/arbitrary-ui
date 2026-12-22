<script
	lang="ts"
	module
>
	type Temml = (typeof import('temml'))['default'];
	let temml: Promise<Temml> | undefined;

	/** Temml (about 200 KB) loads with the first formula, not with every page. */
	const loadTemml = () => (temml ??= import('temml').then((m) => m.default));

	/** Holds the dollars each kind of formula is written between (markdown-math.ts). */
	const DOLLARS: Record<string, [string, string]> = {
		math: ['$', '$'],
		'math-ticks': ['$`', '`$'],
		'math-display': ['$$', '$$']
	};
</script>

<script lang="ts">
	import type { FenceProps } from '@arbitrary-ui/viewer/plugins';
	import { t } from './i18n/index';

	/**
	 * Draws a formula as MathML, which the browser lays out and reads aloud itself. A block, or
	 * `$$…$$` in a line, is displayed; `$…$` sits in the line. TeX it can't read shows as written,
	 * its dollars too, marked, in its place; so does all of it while Temml loads.
	 */
	let { code, lang, inline = false }: FenceProps = $props();

	const written = $derived.by(() => {
		// A fenced block of `math` has no dollars.
		if (!inline && lang === 'math') return code;
		const [open, close] = DOLLARS[lang];
		return inline ? open + code + close : `${open}\n${code}\n${close}`;
	});

	function mathml(temml: Temml): string | undefined {
		try {
			return temml.renderToString(code, {
				displayMode: !inline || lang === 'math-display',
				annotate: true,
				throwOnError: true
			});
		} catch {
			return undefined;
		}
	}
</script>

{#await loadTemml()}
	<code>{written}</code>
{:then temml}
	{const drawn = $derived(mathml(temml))}
	{#if drawn !== undefined}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- Temml's MathML: it escapes the TeX, and leaves \href and the like out (trust is off) -->
		{@html drawn}
	{:else}
		<code
			class="unreadable"
			title={t('math.unreadable')}
		>
			{written}
		</code>
	{/if}
{/await}

<style>
	@layer reset, base, components;
	@layer components {
		.unreadable {
			text-decoration: underline wavy var(--color-bad);
			text-underline-offset: 3px;
			white-space: pre-wrap;
		}
	}
</style>
