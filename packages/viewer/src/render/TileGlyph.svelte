<script
	lang="ts"
	module
>
	import type { TileIcon } from '@arbitrary-ui/core/infer/aui';

	/**
	 * Gives each kind its color: a variable a theme can set, one kind's (--tile-folder) or every
	 * kind's at once (--tile-all, the Raw theme's ink), else a file manager's usual one. Folders
	 * amber, data orange, code violet, tables green.
	 */
	const HUE: Record<TileIcon, string> = {
		folder: 'var(--tile-folder, var(--tile-all, #e0a01e))',
		'folder-plus': 'var(--tile-folder, var(--tile-all, #e0a01e))',
		file: 'var(--tile-file, var(--tile-all, #8a8f98))',
		'file-plus': 'var(--tile-file, var(--tile-all, #8a8f98))',
		'file-text': 'var(--tile-text, var(--tile-all, #4f7fd1))',
		'file-json': 'var(--tile-data, var(--tile-all, #e0742a))',
		'file-code': 'var(--tile-code, var(--tile-all, #7a5fd6))',
		table: 'var(--tile-table, var(--tile-all, #2f9e6b))',
		image: 'var(--tile-image, var(--tile-all, #d65f95))',
		music: 'var(--tile-music, var(--tile-all, #9a55c8))',
		video: 'var(--tile-video, var(--tile-all, #d84a48))',
		archive: 'var(--tile-archive, var(--tile-all, #a7773e))',
		'book-open': 'var(--tile-book, var(--tile-all, #3f86c9))',
		clipboard: 'var(--tile-text, var(--tile-all, #4f7fd1))',
		settings: 'var(--tile-settings, var(--tile-all, #6f7f96))',
		sparkles: 'var(--tile-news, var(--tile-all, #c98a1e))',
		alert: 'var(--color-bad)',
		lock: 'var(--tile-file, var(--tile-all, #8a8f98))'
	};
</script>

<script lang="ts">
	/**
	 * Draws a tile's icon like a file manager's: the shape filled with a light tint of its kind's
	 * color under a firmer outline in it, and a mark inside that says what it holds. Drawn on a
	 * 48-unit grid for the 32-96px tiles show it at; sized and placed by `class`.
	 */
	let { name, class: className }: { name: TileIcon; class?: string } = $props();

	const hue = $derived(HUE[name]);
	const isFolder = $derived(name === 'folder' || name === 'folder-plus');
	const isFile = $derived(
		name.startsWith('file')
			|| name === 'table'
			|| name === 'image'
			|| name === 'music'
			|| name === 'video'
			|| name === 'archive'
	);
</script>

<svg
	class={className}
	viewBox="0 0 48 48"
	aria-hidden="true"
	style:--hue={hue}
>
	{#if isFolder}
		<!-- The tab behind, a shade deeper, then the front. -->
		<path
			class="deep"
			d="M5 11a2 2 0 0 1 2-2h11.2l4 4H41a2 2 0 0 1 2 2v4H5z"
		/>
		<path
			class="body"
			d="M4 17h40v21a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z"
		/>
	{:else if isFile}
		<!-- A page with its corner folded down. -->
		<path
			class="body"
			d="M10 4h19l10 10v28a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1z"
		/>
		<path
			class="deep"
			d="M29 4v8a2 2 0 0 0 2 2h8z"
		/>
	{/if}

	{#if name === 'file-text'}
		<path
			class="mark-line"
			d="M15 22h18M15 28h18M15 34h11"
		/>
	{:else if name === 'file-json'}
		<path
			class="mark-line"
			d="M20 21c-3 0-3 2-3 4s-1 3-3 3c2 0 3 1 3 3s0 4 3 4M28 21c3 0 3 2 3 4s1 3 3 3c-2 0-3 1-3 3s0 4-3 4"
		/>
	{:else if name === 'file-code'}
		<path
			class="mark-line"
			d="M19 23l-5 5 5 5M29 23l5 5-5 5M26 21l-4 14"
		/>
	{:else if name === 'table'}
		<rect
			class="mark"
			x="14"
			y="20"
			width="20"
			height="5"
		/>
		<path
			class="mark-line thin"
			d="M14 20h20v16H14zM14 30.5h20M24 20v16"
		/>
	{:else if name === 'image'}
		<circle
			class="mark"
			cx="29"
			cy="23"
			r="3"
		/>
		<path
			class="mark"
			d="M13 37l7-10 5 6 3-3 7 7z"
		/>
	{:else if name === 'music'}
		<path
			class="mark-line"
			d="M21 34V21l11-3v13"
		/>
		<circle
			class="mark"
			cx="18"
			cy="34"
			r="3.5"
		/>
		<circle
			class="mark"
			cx="29"
			cy="31"
			r="3.5"
		/>
	{:else if name === 'video'}
		<path
			class="mark"
			d="M19 21v15l12-7.5z"
		/>
	{:else if name === 'archive'}
		<path
			class="mark-line thin"
			d="M22 6v4h4v4h-4v4h4v4h-4"
		/>
		<rect
			class="mark"
			x="20"
			y="25"
			width="8"
			height="9"
			rx="1.5"
		/>
	{:else if name === 'book-open'}
		<!-- Two pages fanned from the spine, a line or two of text on each. -->
		<path
			class="body"
			d="M24 13c-4-3-10-4-18-4v28c8 0 14 1 18 4zM24 13c4-3 10-4 18-4v28c-8 0-14 1-18 4z"
		/>
		<path
			class="mark-line thin"
			d="M11 17c3 0 6 .5 9 1.5M11 23c3 0 6 .5 9 1.5M37 17c-3 0-6 .5-9 1.5M37 23c-3 0-6 .5-9 1.5"
		/>
		<path
			class="mark-line"
			d="M24 13v28"
		/>
	{:else if name === 'clipboard'}
		<!-- A board with its clip, a few lines of text on it. -->
		<rect
			class="body"
			x="9"
			y="8"
			width="30"
			height="36"
			rx="3"
		/>
		<rect
			class="deep"
			x="17"
			y="4"
			width="14"
			height="8"
			rx="2"
		/>
		<path
			class="mark-line"
			d="M16 21h16M16 28h16M16 35h10"
		/>
	{:else if name === 'settings'}
		<!-- A panel of three sliders, each knob set at its own place. -->
		<rect
			class="body"
			x="6"
			y="8"
			width="36"
			height="32"
			rx="4"
		/>
		<path
			class="mark-line thin"
			d="M13 16h22M13 24h22M13 32h22"
		/>
		<circle
			class="mark"
			cx="29"
			cy="16"
			r="3"
		/>
		<circle
			class="mark"
			cx="18"
			cy="24"
			r="3"
		/>
		<circle
			class="mark"
			cx="25"
			cy="32"
			r="3"
		/>
	{:else if name === 'sparkles'}
		<!-- A large four-pointed star and a small one beside it, as news is often marked. -->
		<path
			class="body"
			d="M21 7c1.6 8.4 4.6 11.4 13 13-8.4 1.6-11.4 4.6-13 13-1.6-8.4-4.6-11.4-13-13 8.4-1.6 11.4-4.6 13-13z"
		/>
		<path
			class="mark"
			d="M36 28c.8 4 2 5.2 6 6-4 .8-5.2 2-6 6-.8-4-2-5.2-6-6 4-.8 5.2-2 6-6z"
		/>
	{:else if name === 'alert'}
		<circle
			class="body"
			cx="24"
			cy="24"
			r="18"
		/>
		<path
			class="mark-line"
			d="M24 15v11"
		/>
		<circle
			class="mark"
			cx="24"
			cy="32"
			r="2.25"
		/>
	{:else if name === 'lock'}
		<path
			class="mark-line"
			d="M16 22v-5a8 8 0 0 1 16 0v5"
		/>
		<rect
			class="body"
			x="11"
			y="22"
			width="26"
			height="20"
			rx="3"
		/>
		<circle
			class="mark"
			cx="24"
			cy="31"
			r="2.5"
		/>
	{/if}

	{#if name === 'folder-plus' || name === 'file-plus'}
		<!-- What opening adds: a plus on a disc at the corner, in the kind's color. -->
		<circle
			class="badge"
			cx="36"
			cy="36"
			r="10"
		/>
		<path
			class="badge-mark"
			d="M36 31v10M31 36h10"
		/>
	{/if}
</svg>

<style>
	@layer reset, base, components;
	@layer components {
		svg {
			/* The outline and the marks in the kind's color, deepened toward the text so they hold
			   on a light page; the fill a light tint of it over the page. */
			--line: color-mix(in oklab, var(--hue) 78%, var(--color-ink));
			--fill: color-mix(in oklab, var(--hue) 20%, var(--color-canvas));
			--fill-deep: color-mix(in oklab, var(--hue) 45%, var(--color-canvas));
			overflow: visible;
		}
		.body,
		.deep {
			stroke: var(--line);
			stroke-width: 2;
			stroke-linejoin: round;
		}
		.body {
			fill: var(--fill);
		}
		.deep {
			fill: var(--fill-deep);
		}
		.mark {
			fill: var(--line);
		}
		.mark-line {
			fill: none;
			stroke: var(--line);
			stroke-width: 3;
			stroke-linecap: round;
			stroke-linejoin: round;
			&.thin {
				stroke-width: 2;
			}
		}
		.badge {
			fill: var(--line);
			stroke: var(--color-canvas);
			stroke-width: 2.5;
		}
		.badge-mark {
			stroke: var(--color-canvas);
			stroke-width: 3;
			stroke-linecap: round;
		}
	}
</style>
