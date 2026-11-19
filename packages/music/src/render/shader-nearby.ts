import { getContext, setContext } from 'svelte';

/** Describes a visualizer a music block names: its file's name and its code (see shader.ts). */
export interface ShaderSource {
	name: string;
	code: string;
}

const KEY = Symbol('shader');

/**
 * Provides a music block's visualizer, for every sound under it: its one song, or each track of its
 * playlist. A getter, as the file is read after the block is drawn.
 */
export const provideShader = (get: () => ShaderSource | undefined) =>
	setContext(KEY, get);

/** Call as the component starts; the getter reads the visualizer once it's there. */
export const shaderNearby = (): (() => ShaderSource | undefined) =>
	getContext<(() => ShaderSource | undefined) | undefined>(KEY)
	?? (() => undefined);
