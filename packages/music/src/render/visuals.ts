// Draws pictures of a playing sound, each frame from what an analyser hears, after the music
// players' visualizations: Winamp's spectrum bars, a phosphor oscilloscope, MilkDrop's feedback
// tunnel (each frame is the last one zoomed, turned and faded, with the new sound drawn on top),
// a starfield the beat flies through, and a flock of birds the beat startles. Canvas 2D only,
// nothing to install.

import { LOW_HZ, SOUND_BG } from './sound-frame';

/** Holds what the sound is doing this frame, shared by every picture. */
export class Listener {
	/** Holds the waveform, -1…1. */
	readonly wave: Float32Array<ArrayBuffer>;
	/** Holds the loudness per frequency bin, 0…255. */
	readonly bins: Uint8Array<ArrayBuffer>;
	/** Holds each band's loudness, 0…1. */
	bass = 0;
	mid = 0;
	treble = 0;
	/** Is true when the bass jumped well above its recent level: a kick drum, a downbeat. */
	beat = false;
	/**
	 * Holds how long this frame took, in 60ths of a second: what a picture moves per frame is
	 * multiplied by it, so a 144 Hz screen shows the same speed as a 60 Hz one.
	 */
	step = 1;
	#hzPerBin: number;
	#bassAverage = 0;
	#lastBeat = -Infinity;
	#clock = 0;
	private analyser: AnalyserNode;

	constructor(analyser: AnalyserNode) {
		this.analyser = analyser;
		this.wave = new Float32Array(analyser.fftSize);
		this.bins = new Uint8Array(analyser.frequencyBinCount);
		this.#hzPerBin = analyser.context.sampleRate / analyser.fftSize;
	}

	/** Reads the sound for a frame that took `seconds`. */
	read(seconds: number) {
		this.step = seconds * 60;
		this.#clock += seconds * 1000;
		this.analyser.getFloatTimeDomainData(this.wave);
		this.analyser.getByteFrequencyData(this.bins);
		this.bass = this.band(20, 150);
		this.mid = this.band(150, 2000);
		this.treble = this.band(2000, 12000);
		const keep = 0.94 ** this.step;
		this.#bassAverage = this.#bassAverage * keep + this.bass * (1 - keep);
		this.beat =
			this.bass > 0.3
			&& this.bass > this.#bassAverage * 1.3
			&& this.#clock - this.#lastBeat > 250;
		if (this.beat) this.#lastBeat = this.#clock;
	}

	/** Returns the mean loudness from `lo` to `hi` Hz, 0…1. */
	band(lo: number, hi: number): number {
		const from = Math.max(1, Math.floor(lo / this.#hzPerBin));
		const to = Math.min(this.bins.length, Math.ceil(hi / this.#hzPerBin));
		let sum = 0;
		for (let i = from; i < to; i++) sum += this.bins[i];
		return to > from ? sum / (to - from) / 255 : 0;
	}

	/** Returns the loudest bin from `lo` to `hi` Hz, 0…1. */
	peak(lo: number, hi: number): number {
		const from = Math.max(1, Math.floor(lo / this.#hzPerBin));
		const to = Math.max(from + 1, Math.ceil(hi / this.#hzPerBin));
		let most = 0;
		for (let i = from; i < Math.min(to, this.bins.length); i++)
			most = Math.max(most, this.bins[i]);
		return most / 255;
	}
}

export interface Visual {
	/** Holds the canvas pixels per CSS pixel: the feedback pictures draw coarser, which also softens them. */
	readonly scale: number;
	draw(g: CanvasRenderingContext2D, w: number, h: number, l: Listener): void;
}

export const VISUALS = ['bars', 'scope', 'tunnel', 'stars', 'birds'] as const;
export type VisualKind = (typeof VISUALS)[number];

export function createVisual(kind: VisualKind): Visual {
	switch (kind) {
		case 'bars':
			return bars();
		case 'scope':
			return scope();
		case 'tunnel':
			return tunnel();
		case 'stars':
			return stars();
		case 'birds':
			return birds();
	}
}

/** Returns how opaque to paint over the last frame so it fades by `perFrame` each 60th of a second. */
const fade = (perFrame: number, step: number) => 1 - (1 - perFrame) ** step;
const HI = 16000;

/**
 * Writes each band's level on a log frequency axis from 40 Hz to 16 kHz, 0…1, into `level` (one entry a
 * band): up at once with the sound, down slowly, as a spectrum analyser's bars move.
 */
function spectrum(l: Listener, level: Float32Array) {
	const n = level.length;
	for (let i = 0; i < n; i++) {
		const lo = LOW_HZ * (HI / LOW_HZ) ** (i / n);
		const hi = LOW_HZ * (HI / LOW_HZ) ** ((i + 1) / n);
		// Highs are quieter in music: lifted a little so the right half moves too.
		const v = Math.min(1, l.peak(lo, hi) ** 1.8 * (1 + i / n / 2));
		level[i] = Math.max(v, level[i] - 0.03 * l.step);
	}
}

/** Draws Winamp's spectrum: bars on a log frequency axis, lit in LED segments, caps that fall slowly. */
function bars(): Visual {
	const N = 48;
	const level = new Float32Array(N);
	const cap = new Float32Array(N);
	const fall = new Float32Array(N);
	return {
		scale: 1,
		draw(g, w, h, l) {
			g.fillStyle = SOUND_BG;
			g.fillRect(0, 0, w, h);
			const floor = Math.round(h * 0.8);
			const width = w / N;
			const gap = Math.max(1, Math.round(width * 0.2));
			const ramp = g.createLinearGradient(0, floor, 0, 0);
			ramp.addColorStop(0, '#22c55e');
			ramp.addColorStop(0.55, '#eab308');
			ramp.addColorStop(1, '#ef4444');
			spectrum(l, level);
			for (let i = 0; i < N; i++) {
				if (level[i] >= cap[i]) {
					cap[i] = level[i];
					fall[i] = 0;
				} else {
					fall[i] += 0.0008 * l.step;
					cap[i] = Math.max(0, cap[i] - fall[i] * l.step);
				}
				const x = Math.round(i * width);
				const bar = level[i] * (floor - 4);
				g.fillStyle = ramp;
				g.fillRect(x, floor - bar, width - gap, bar);
				// The reflection on the floor below.
				g.globalAlpha = 0.18;
				g.fillRect(x, floor + 2, width - gap, bar * 0.25);
				g.globalAlpha = 1;
				g.fillStyle = '#e7e5e4';
				g.fillRect(x, floor - cap[i] * (floor - 4) - 3, width - gap, 2);
			}
			// Cut into segments, as the LEDs were.
			g.fillStyle = SOUND_BG;
			for (let y = floor - 3; y > 0; y -= 4) g.fillRect(0, y, w, 1);
		}
	};
}

/** Draws an oscilloscope with a phosphor's afterglow, held still on the wave's rising edge. */
function scope(): Visual {
	return {
		scale: 1,
		draw(g, w, h, l) {
			g.fillStyle = `rgba(16, 15, 12, ${fade(0.4, l.step)})`;
			g.fillRect(0, 0, w, h);
			const { wave } = l;
			const span = Math.min(1024, wave.length >> 1);
			let start = 0;
			for (let i = 1; i < wave.length - span; i++)
				if (wave[i - 1] < 0 && wave[i] >= 0) {
					start = i;
					break;
				}
			let loudest = 0.2;
			for (let i = start; i < start + span; i++)
				loudest = Math.max(loudest, Math.abs(wave[i]));
			const hue = 140 - l.treble * 100 + l.bass * 60;
			// A point every two pixels at most: more only costs stroking time.
			const step = Math.max(1, Math.ceil(span / (w / 2)));
			g.beginPath();
			for (let i = 0; i < span; i += step) {
				const x = (i / (span - 1)) * w;
				const y = h / 2 - (wave[start + i] / loudest) * h * 0.4;
				if (i) g.lineTo(x, y);
				else g.moveTo(x, y);
			}
			// The glow: the same line wide and faint under it, cheaper than shadowBlur.
			const width = 1.5 + l.bass * 3;
			g.strokeStyle = `hsl(${hue} 90% 62% / 0.2)`;
			g.lineWidth = width * 2.5;
			g.lineJoin = 'round';
			g.stroke();
			g.strokeStyle = `hsl(${hue} 90% 62%)`;
			g.lineWidth = width;
			g.stroke();
		}
	};
}

/**
 * Draws MilkDrop's trick: the last frame comes back zoomed in, turned and faded, and the sound is drawn
 * over it as a ring, so every ring flies outward as a tunnel. The bass pushes the zoom, the mids
 * the turn; a beat kicks both and shifts the colour.
 */
function tunnel(): Visual {
	const last = document.createElement('canvas');
	const lg = last.getContext('2d')!;
	let hue = Math.random() * 360;
	let spin = 1;
	return {
		scale: 0.5,
		draw(g, w, h, l) {
			if (last.width !== w || last.height !== h) {
				last.width = w;
				last.height = h;
			}
			lg.clearRect(0, 0, w, h);
			lg.drawImage(g.canvas, 0, 0);
			g.fillStyle = '#05040a';
			g.fillRect(0, 0, w, h);
			// A beat's kick is one frame's, at any frame rate; the rest is per 60th of a second.
			const zoom = (1.012 + l.bass * 0.03) ** l.step + (l.beat ? 0.03 : 0);
			g.save();
			g.globalAlpha = 0.94 ** l.step;
			g.translate(w / 2, h / 2);
			g.rotate(spin * (0.003 + l.mid * 0.015) * l.step);
			g.scale(zoom, zoom);
			g.translate(-w / 2, -h / 2);
			g.drawImage(last, 0, 0);
			g.restore();

			if (l.beat) {
				hue += 40 + Math.random() * 60;
				if (Math.random() < 0.2) spin = -spin;
			}
			hue = (hue + (0.4 + l.treble * 3) * l.step) % 360;
			const radius = Math.min(w, h) * (0.12 + l.bass * 0.18);
			// Ellipses on a wide panel, so the tunnel reaches its sides.
			const stretch = Math.min(2.5, Math.max(1, (w / h) * 0.6));
			g.globalCompositeOperation = 'lighter';
			g.lineWidth = 1.5;
			ring(g, w / 2, h / 2, radius, stretch, l.wave, 0, `hsl(${hue} 95% 60%)`);
			ring(
				g,
				w / 2,
				h / 2,
				radius * 0.55,
				stretch,
				l.wave,
				l.wave.length >> 1,
				`hsl(${(hue + 180) % 360} 95% 60%)`
			);
			g.globalCompositeOperation = 'source-over';
		}
	};
}

/** Bends the waveform into a closed ring (an ellipse when stretched) around (cx, cy). */
function ring(
	g: CanvasRenderingContext2D,
	cx: number,
	cy: number,
	radius: number,
	/** Holds the horizontal over vertical radius. */
	stretch: number,
	wave: Float32Array,
	from: number,
	colour: string
) {
	const K = 160;
	const step = Math.max(1, Math.floor((wave.length >> 1) / K));
	g.strokeStyle = colour;
	g.beginPath();
	for (let k = 0; k <= K; k++) {
		// The last point meets the first, so the seam doesn't jump.
		const s = wave[from + (k % K) * step] ?? 0;
		const a = (k / K) * Math.PI * 2;
		const r = radius * (1 + s * 1.4);
		const x = cx + Math.cos(a) * r * stretch;
		const y = cy + Math.sin(a) * r;
		if (k) g.lineTo(x, y);
		else g.moveTo(x, y);
	}
	g.stroke();
}

/** Draws flying through stars: the louder, the faster, a beat a jolt forward; each streak coloured by its direction. */
function stars(): Visual {
	const N = 500;
	const x = new Float32Array(N);
	const y = new Float32Array(N);
	const z = new Float32Array(N);
	const place = (i: number, far: boolean) => {
		x[i] = Math.random() * 2 - 1;
		y[i] = Math.random() * 2 - 1;
		z[i] = far ? 1 : Math.random();
	};
	for (let i = 0; i < N; i++) place(i, false);
	let drift = 0;
	return {
		scale: 1,
		draw(g, w, h, l) {
			g.fillStyle = `rgba(5, 4, 10, ${fade(0.4, l.step)})`;
			g.fillRect(0, 0, w, h);
			const speed =
				(0.0015 + l.mid * 0.006 + l.bass ** 2 * 0.02) * l.step
				+ (l.beat ? 0.015 : 0);
			drift = (drift + (0.2 + l.treble * 2) * l.step) % 360;
			const f = Math.max(w, h) * 0.5;
			const cx = w / 2;
			const cy = h / 2;
			g.lineCap = 'round';
			for (let i = 0; i < N; i++) {
				const before = z[i];
				z[i] -= speed;
				if (z[i] <= 0.02) {
					place(i, true);
					continue;
				}
				const x0 = cx + (x[i] / before) * f;
				const y0 = cy + (y[i] / before) * f;
				const x1 = cx + (x[i] / z[i]) * f;
				const y1 = cy + (y[i] / z[i]) * f;
				if (x1 < 0 || x1 > w || y1 < 0 || y1 > h) {
					place(i, true);
					continue;
				}
				const hue =
					((Math.atan2(y[i], x[i]) * 180) / Math.PI + drift + 360) % 360;
				const near = 1 - z[i];
				g.strokeStyle = `hsl(${hue} 90% ${45 + near * 40}%)`;
				g.lineWidth = 0.5 + near * 2.5;
				g.beginPath();
				g.moveTo(x0, y0);
				g.lineTo(x1, y1);
				g.stroke();
			}
		}
	};
}

/**
 * Draws birds at dusk, a small flock for each band of the spectrum, coloured from red (bass) to violet
 * (highs), after Reynolds' boids: each bird keeps apart from every other, and flies with and
 * toward the birds of its own flock. The spectrum moves them as it moves the bars:
 * - each flock has its place across the sky, low to high frequencies left to right, and flies up
 *   as its band gets louder and sinks as it goes quiet: the bar's height, flown;
 * - in the same frame, with no flying in between, its wings open and its colour brightens with
 *   its band;
 * - a beat sends a ripple through every flock: birds bank as the front passes, turning and
 *   showing more wing; a hard bass hit sends a hawk the nearby birds scatter from.
 */
function birds(): Visual {
	const BANDS = 16;
	const PER_BAND = 28;
	const N = BANDS * PER_BAND;
	const px = new Float32Array(N);
	const py = new Float32Array(N);
	const vx = new Float32Array(N);
	const vy = new Float32Array(N);
	const flap = new Float32Array(N);
	/** Holds how far into a bank each bird is, 0…1: it turns and shows more wing. */
	const bank = new Float32Array(N);
	const level = new Float32Array(BANDS);
	const bandX = new Float32Array(BANDS);
	const bandY = new Float32Array(BANDS);
	/** Finds neighbours through a grid of cells the size of a bird's sight: chains per cell. */
	const next = new Int32Array(N);
	const cells = new Int32Array(9);
	let head = new Int32Array(0);
	let width = 0;
	let height = 0;
	let hawk = {
		x: 0,
		y: 0,
		fear: 0
	};
	let ripples: {
		x: number;
		y: number;
		radius: number;
		strength: number;
		/** Holds which way and how hard the birds it passes turn, in radians a frame. */
		turn: number;
	}[] = [];
	let wander = Math.random() * 100;
	const bandOf = (i: number) => Math.floor(i / PER_BAND);
	const hue = (b: number) => (b / (BANDS - 1)) * 280;
	/** Paints once per size: two gradients over the whole picture each frame cost a frame in two at 6× throttling. */
	const sky = document.createElement('canvas');
	const sun = document.createElement('canvas');
	function paintSky(w: number, h: number) {
		for (const c of [sky, sun]) {
			c.width = w;
			c.height = h;
		}
		const sg = sky.getContext('2d')!;
		const gradient = sg.createLinearGradient(0, 0, 0, h);
		gradient.addColorStop(0, '#0e1226');
		gradient.addColorStop(0.6, '#2c2245');
		gradient.addColorStop(1, '#7a4a52');
		sg.fillStyle = gradient;
		sg.fillRect(0, 0, w, h);
		const ug = sun.getContext('2d')!;
		const x = w * 0.5;
		const y = h * 1.05;
		const glow = ug.createRadialGradient(x, y, 0, x, y, h * 0.6);
		glow.addColorStop(0, 'rgba(255, 190, 130, 0.55)');
		glow.addColorStop(1, 'rgba(255, 190, 130, 0)');
		ug.fillStyle = glow;
		ug.fillRect(0, 0, w, h);
	}
	return {
		scale: 1,
		draw(g, w, h, l) {
			const s = Math.min(w, h) / 300;
			const margin = Math.min(w, h) * 0.1;
			/** Returns where a band's flock lives across the sky. */
			const slot = (b: number) =>
				margin + ((b + 0.5) / BANDS) * (w - 2 * margin);
			if (w !== width || h !== height) {
				width = w;
				height = h;
				for (let i = 0; i < N; i++) {
					const a = Math.random() * Math.PI * 2;
					px[i] = slot(bandOf(i)) + Math.cos(a) * 10 * s;
					py[i] = h * 0.8 + Math.sin(a) * 10 * s;
					vx[i] = Math.cos(a) * s;
					vy[i] = Math.sin(a) * s;
					flap[i] = Math.random() * Math.PI * 2;
				}
				paintSky(w, h);
			}
			spectrum(l, level);

			const near = 7 * s;
			const sight = 20 * s;
			const sight2 = sight * sight;
			const cols = Math.max(1, Math.ceil(w / sight));
			const rows = Math.max(1, Math.ceil(h / sight));
			if (head.length !== cols * rows) head = new Int32Array(cols * rows);
			head.fill(-1);
			const cellOf = (x: number, y: number) =>
				Math.min(cols - 1, Math.max(0, Math.floor(x / sight)))
				+ Math.min(rows - 1, Math.max(0, Math.floor(y / sight))) * cols;
			for (let i = 0; i < N; i++) {
				const c = cellOf(px[i], py[i]);
				next[i] = head[c];
				head[c] = i;
			}
			// Each flock's middle, to steer it as a whole toward its place.
			bandX.fill(0);
			bandY.fill(0);
			for (let i = 0; i < N; i++) {
				bandX[bandOf(i)] += px[i] / PER_BAND;
				bandY[bandOf(i)] += py[i] / PER_BAND;
			}

			if (l.beat) {
				const from = Math.floor(Math.random() * N);
				ripples.push({
					x: px[from],
					y: py[from],
					radius: 0,
					strength: 1,
					turn: (Math.random() < 0.5 ? -1 : 1) * (0.12 + l.bass * 0.15)
				});
				if (ripples.length > 4) ripples.shift();
				if (l.bass > 0.65) {
					const b = Math.floor(Math.random() * 4);
					hawk = {
						x: bandX[b],
						y: bandY[b],
						fear: 1
					};
				}
			}
			const front = 10 * s;
			for (const r of ripples) {
				r.radius += 7 * s * l.step;
				r.strength -= 0.012 * l.step;
			}
			ripples = ripples.filter(
				(r) => r.strength > 0 && r.radius < Math.max(w, h)
			);
			hawk.fear = Math.max(0, hawk.fear - 0.025 * l.step);
			wander += 0.01 * l.step;
			const reach = 60 * s;

			for (let i = 0; i < N; i++) {
				const b = bandOf(i);
				const v = level[b];
				let n = 0;
				let ax = 0;
				let ay = 0;
				let alignX = 0;
				let alignY = 0;
				let midX = 0;
				let midY = 0;
				const cx = Math.min(cols - 1, Math.max(0, Math.floor(px[i] / sight)));
				const cy = Math.min(rows - 1, Math.max(0, Math.floor(py[i] / sight)));
				let around = 0;
				for (let y = Math.max(0, cy - 1); y <= Math.min(rows - 1, cy + 1); y++)
					for (
						let x = Math.max(0, cx - 1);
						x <= Math.min(cols - 1, cx + 1);
						x++
					)
						cells[around++] = x + y * cols;
				for (let k = 0; k < around; k++)
					for (let j = head[cells[k]]; j >= 0; j = next[j]) {
						if (j === i) continue;
						const dx = px[i] - px[j];
						const dy = py[i] - py[j];
						const d2 = dx * dx + dy * dy;
						if (d2 > sight2) continue;
						if (d2 < near * near && d2 > 0) {
							const d = Math.sqrt(d2);
							const push = (near - d) / near / d;
							ax += dx * push * 0.9;
							ay += dy * push * 0.9;
						}
						// Every bird keeps its distance; only its own flock leads it.
						if (bandOf(j) !== b) continue;
						n++;
						alignX += vx[j];
						alignY += vy[j];
						midX += px[j];
						midY += py[j];
					}
				if (n) {
					ax += (alignX / n - vx[i]) * 0.06 + (midX / n - px[i]) * 0.004;
					ay += (alignY / n - vy[i]) * 0.06 + (midY / n - py[i]) * 0.004;
				}
				// The flock toward its place: its slot across the sky, as high as its band is loud,
				// circling there a little so it stays alive while the band holds.
				const goalX = slot(b) + Math.cos(wander + b * 1.7) * 14 * s;
				const goalY =
					h * (0.88 - v * 0.72) + Math.sin(wander * 1.3 + b) * 8 * s;
				ax += (goalX - bandX[b]) * 0.01;
				ay += (goalY - bandY[b]) * 0.02;
				if (hawk.fear > 0) {
					const dx = px[i] - hawk.x;
					const dy = py[i] - hawk.y;
					const d = Math.hypot(dx, dy);
					if (d < reach && d > 0) {
						const flee = (1 - d / reach) * hawk.fear * 0.9 * s;
						ax += (dx / d) * flee;
						ay += (dy / d) * flee;
					}
				}

				vx[i] += ax * l.step;
				vy[i] += ay * l.step;
				let turn = 0;
				for (const r of ripples) {
					const off = Math.abs(Math.hypot(px[i] - r.x, py[i] - r.y) - r.radius);
					if (off < front) {
						turn += r.turn * r.strength;
						bank[i] = Math.max(bank[i], r.strength);
					}
				}
				if (turn) {
					const c = Math.cos(turn * l.step);
					const sn = Math.sin(turn * l.step);
					const x = vx[i];
					vx[i] = x * c - vy[i] * sn;
					vy[i] = x * sn + vy[i] * c;
				}
				bank[i] = Math.max(0, bank[i] - 0.05 * l.step);
				const fastest = s * (0.8 + v * 3.5);
				const speed = Math.hypot(vx[i], vy[i]) || 1;
				const clamped = Math.min(fastest, Math.max(fastest * 0.4, speed));
				vx[i] *= clamped / speed;
				vy[i] *= clamped / speed;
				px[i] += vx[i] * l.step;
				py[i] += vy[i] * l.step;
				flap[i] += (0.08 + v * 0.6) * l.step;
			}

			g.drawImage(sky, 0, 0);
			g.globalAlpha = 0.6 + l.bass * 0.4;
			g.drawImage(sun, 0, 0);
			g.globalAlpha = 1;

			// Each flock in its colour, brighter and wider-winged the louder its band, this frame.
			// Sized to the picture, within bounds: full screen would make them chunky triangles.
			const length = Math.min(5, Math.max(2.5, 3.2 * s));
			for (let b = 0; b < BANDS; b++) {
				const v = level[b];
				g.fillStyle = `hsl(${hue(b)} 85% ${38 + v * 34}%)`;
				g.beginPath();
				for (let i = b * PER_BAND; i < (b + 1) * PER_BAND; i++) {
					const speed = Math.hypot(vx[i], vy[i]) || 1;
					const fx = vx[i] / speed;
					const fy = vy[i] / speed;
					const wing =
						length
						* (0.3 + 0.7 * Math.abs(Math.sin(flap[i])))
						* (0.7 + v * 0.9 + bank[i] * 1.4);
					g.moveTo(px[i] + fx * length, py[i] + fy * length);
					g.lineTo(
						px[i] - fx * length * 0.6 - fy * wing,
						py[i] - fy * length * 0.6 + fx * wing
					);
					g.lineTo(px[i] - fx * length * 0.2, py[i] - fy * length * 0.2);
					g.lineTo(
						px[i] - fx * length * 0.6 + fy * wing,
						py[i] - fy * length * 0.6 - fx * wing
					);
					g.closePath();
				}
				g.fill();
			}
		}
	};
}
