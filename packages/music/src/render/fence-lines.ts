import { siteOf } from '@arbitrary-ui/core/infer/values/links';
import { lyricsFile, shaderFile, songFile, webSong } from '../infer/sounds';
import { stem } from './song-files';

/** Holds what a ```music block's lines name, sorted by what each is. */
export interface FenceLines {
	/** Holds the songs, in the folder or on the web, in the block's order. */
	paths: string[];
	/** Holds the songs that are links to the web. */
	web: string[];
	/** Holds the `.lrc` files. */
	lrcs: string[];
	/** Holds the lines that are neither a song, lyrics nor a shader. */
	skipped: string[];
	/** Holds the first shader file, the visualizer the block names. */
	shaderPath: string | undefined;
}

/** Names the sites songs on the web are on, each once. */
export const sitesOf = (urls: string[]) => [
	...new Set(urls.map((u) => siteOf(u) ?? u))
];

/** Splits a block's text into the songs, lyrics and shader it names, and what it skips. */
export function fenceLines(code: string): FenceLines {
	const lines = code
		.split('\n')
		.map((l) => l.trim())
		.filter(Boolean);
	const isSong = (l: string) => !!(songFile(l) ?? webSong(l));
	const paths = lines.filter(isSong);
	const web = paths.filter((l) => webSong(l));
	return {
		paths,
		web,
		lrcs: lines.filter((l) => lyricsFile(l)),
		skipped: lines.filter(
			(l) => !isSong(l) && !lyricsFile(l) && !shaderFile(l)
		),
		shaderPath: lines.find((l) => shaderFile(l))
	};
}

/** Finds a song's lyrics the block names: by the song's name, or the only ones beside the only song. */
export function namedLyrics(
	{ paths, lrcs }: Pick<FenceLines, 'paths' | 'lrcs'>,
	path: string
): string | undefined {
	const named = lrcs.find((l) => stem(l) === stem(path));
	if (named) return named;
	return paths.length === 1 && lrcs.length === 1 ? lrcs[0] : undefined;
}

/** Names a song by its tags' title, else by its file without the extension. */
export function songTitle(
	tagTitle: string | undefined,
	path: string | undefined
): string | undefined {
	return (
		tagTitle
		?? path
			?.split('/')
			.at(-1)
			?.replace(/\.\w+$/, '')
	);
}
