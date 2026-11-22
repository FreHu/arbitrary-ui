import type { HTMLAttributes } from 'svelte/elements';

/** Props every animated picture of a sound takes, on top of its own. */
export type SoundFrameProps = {
	analyser: AnalyserNode;
	/** Moves while true; stopped, the last frame stays. */
	running?: boolean;
	/** Is the whole document: room to see the notes. */
	tall?: boolean;
	/** Fills the screen. */
	full?: boolean;
};

/** What `SoundFrame.svelte` takes beyond the size props: the extra class, the element, the page's attributes. */
export type SoundFrameElement = Pick<SoundFrameProps, 'tall' | 'full'> & {
	class?: string;
	tag?: 'div' | 'figure';
} & Omit<HTMLAttributes<HTMLElement>, 'class' | 'children'>;

/** Holds the dark of the box every picture is drawn in. `SoundFrame.svelte` hands it to the CSS as `--sound-bg`. */
export const SOUND_BG = '#100f0c';
/** Holds the light blue that marks guides and the encoder's cutoff, as `r g b` for `rgb()`. `SoundFrame.svelte` hands it to the CSS as `--sound-accent`. */
export const SOUND_ACCENT = '125 211 252';
/** Returns the accent at `alpha`, for the canvas. */
export const accent = (alpha: number) => `rgb(${SOUND_ACCENT} / ${alpha})`;
/** Starts the log frequency axis of the spectrogram and the bars, low enough to hold a bass note. */
export const LOW_HZ = 40;

/** Caps the time one frame may take, in seconds: a longer gap (hidden tab, throttled frames) is a pause, and catching up would smear one moment wide. */
export const MAX_FRAME_SECONDS = 0.1;
const FIRST_FRAME_SECONDS = 1 / 60;

/** Turns frame timestamps into the seconds each frame took, with a pause clamped to {@link MAX_FRAME_SECONDS}. */
export class FrameClock {
	#last = 0;
	/** Returns the seconds since the last call; the first call is one 60 Hz frame. */
	seconds(now: number): number {
		const gap = this.#last ? (now - this.#last) / 1000 : FIRST_FRAME_SECONDS;
		this.#last = now;
		return Math.min(MAX_FRAME_SECONDS, gap);
	}
}

/** Calls `draw` with the seconds each animation frame took until the returned function is called. */
export function runFrames(draw: (seconds: number) => void): () => void {
	const clock = new FrameClock();
	let frame = 0;
	const tick = (now: number) => {
		draw(clock.seconds(now));
		frame = requestAnimationFrame(tick);
	};
	frame = requestAnimationFrame(tick);
	return () => cancelAnimationFrame(frame);
}

/**
 * Sizes the canvas buffer to `perCssPixel` pixels for each CSS pixel of its box, at least 1 each way and
 * within `maxPixels` in all. The pictures differ on purpose: the spectrogram scrolls a pixel at a time
 * (1), the visualizations pick their own resolution (a coarser one is scaled up smoothly by the browser),
 * the shader draws at the screen's density but is capped, since its cost grows with the pixels.
 */
export function sizeCanvas(
	c: HTMLCanvasElement,
	perCssPixel: number,
	maxPixels = Infinity
) {
	const w = c.clientWidth * perCssPixel;
	const h = c.clientHeight * perCssPixel;
	const shrink = Math.min(1, Math.sqrt(maxPixels / Math.max(1, w * h)));
	c.width = Math.max(1, Math.round(w * shrink));
	c.height = Math.max(1, Math.round(h * shrink));
}

/** Sizes the canvas, clears it to the frame's background and returns its 2D context, or undefined when there's none. */
export function prepare2d(
	c: HTMLCanvasElement,
	perCssPixel: number
): CanvasRenderingContext2D | undefined {
	const g = c.getContext('2d');
	if (!g) return undefined;
	sizeCanvas(c, perCssPixel);
	g.fillStyle = SOUND_BG;
	g.fillRect(0, 0, c.width, c.height);
	return g;
}
