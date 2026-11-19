// Runs a visualizer written as a fragment shader, in Shadertoy's terms: `mainImage(out vec4, in vec2)`
// reading `iTime`, `iResolution` and the sound as `iChannel0`. It runs on the GPU, where it can
// read only what it's handed and write only pixels: no page, no files, no network.

/** Holds the width of the sound as Shadertoy hands it: 512 × 2, the spectrum in the top row, the waveform under it. */
export const SOUND_WIDTH = 512;

const HEADER = `#version 300 es
precision highp float;
uniform vec3 iResolution;
uniform float iTime;
uniform float iTimeDelta;
uniform int iFrame;
uniform vec4 iMouse;
uniform vec4 iDate;
uniform sampler2D iChannel0;
uniform vec3 iChannelResolution[4];
out vec4 auiColor;
`;
// After the header, the shader's own lines count from 1 again, so errors name its lines.
const FOOTER = `
void main() {
	vec4 c = vec4(0.0, 0.0, 0.0, 1.0);
	mainImage(c, gl_FragCoord.xy);
	auiColor = vec4(c.rgb, 1.0);
}
`;
const VERTEX = `#version 300 es
void main() {
	vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
	gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/** Past this many pixels a frame is drawn smaller and stretched: full screen costs what 720p does. */
const MAX_PIXELS = 1280 * 720;

export type ShaderProblem =
	{ kind: 'compile'; log: string } | { kind: 'unavailable' } | { kind: 'lost' };

/** Runs a shader drawing on a canvas, fed the sound each frame. */
export class ShaderRun {
	readonly problem: ShaderProblem | undefined;
	#gl: WebGL2RenderingContext | undefined;
	#program: WebGLProgram | undefined;
	#texture: WebGLTexture | undefined;
	#sound = new Uint8Array(SOUND_WIDTH * 2);
	#bins: Uint8Array<ArrayBuffer>;
	#wave: Uint8Array<ArrayBuffer>;
	#time = 0;
	#frame = 0;
	#u: Record<string, WebGLUniformLocation | null> = {};
	readonly canvas: HTMLCanvasElement;
	private analyser: AnalyserNode;

	constructor(canvas: HTMLCanvasElement, code: string, analyser: AnalyserNode) {
		this.canvas = canvas;
		this.analyser = analyser;
		this.#bins = new Uint8Array(analyser.frequencyBinCount);
		this.#wave = new Uint8Array(analyser.fftSize);
		this.problem = this.#start(code);
	}

	#start(code: string): ShaderProblem | undefined {
		const gl = this.canvas.getContext('webgl2', {
			antialias: false,
			depth: false,
			preserveDrawingBuffer: true
		});
		if (!gl) return { kind: 'unavailable' };
		this.#gl = gl;
		const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX);
		const fragment = compile(
			gl,
			gl.FRAGMENT_SHADER,
			`${HEADER}#line 1\n${code}\n${FOOTER}`
		);
		if (typeof fragment === 'string') return { kind: 'compile', log: fragment };
		if (typeof vertex === 'string') return { kind: 'compile', log: vertex };
		const program = gl.createProgram();
		gl.attachShader(program, vertex);
		gl.attachShader(program, fragment);
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS))
			return { kind: 'compile', log: gl.getProgramInfoLog(program) ?? '' };
		this.#program = program;
		gl.useProgram(program);
		for (const name of [
			'iResolution',
			'iTime',
			'iTimeDelta',
			'iFrame',
			'iMouse',
			'iDate',
			'iChannel0',
			'iChannelResolution'
		])
			this.#u[name] = gl.getUniformLocation(program, name);
		this.#texture = gl.createTexture();
		gl.bindTexture(gl.TEXTURE_2D, this.#texture);
		gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
		for (const [p, v] of [
			[gl.TEXTURE_MIN_FILTER, gl.LINEAR],
			[gl.TEXTURE_MAG_FILTER, gl.LINEAR],
			[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
			[gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]
		])
			gl.texParameteri(gl.TEXTURE_2D, p, v);
		gl.uniform1i(this.#u.iChannel0, 0);
		gl.uniform3fv(
			this.#u.iChannelResolution,
			new Float32Array([SOUND_WIDTH, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0])
		);
		gl.uniform4f(this.#u.iMouse, 0, 0, 0, 0);
		return undefined;
	}

	/** Sizes the drawing to the canvas's box, no larger than {@link MAX_PIXELS}. */
	fit() {
		const c = this.canvas;
		const dpr = devicePixelRatio || 1;
		const w = c.clientWidth * dpr;
		const h = c.clientHeight * dpr;
		const shrink = Math.min(1, Math.sqrt(MAX_PIXELS / Math.max(1, w * h)));
		c.width = Math.max(1, Math.round(w * shrink));
		c.height = Math.max(1, Math.round(h * shrink));
	}

	/** Draws one frame, `seconds` after the last. */
	draw(seconds: number) {
		const gl = this.#gl;
		if (!gl || !this.#program || gl.isContextLost()) return;
		this.#readSound();
		this.#time += seconds;
		const u = this.#u;
		gl.viewport(0, 0, this.canvas.width, this.canvas.height);
		gl.uniform3f(u.iResolution, this.canvas.width, this.canvas.height, 1);
		gl.uniform1f(u.iTime, this.#time);
		gl.uniform1f(u.iTimeDelta, seconds);
		gl.uniform1i(u.iFrame, this.#frame++);
		const d = new Date();
		gl.uniform4f(
			u.iDate,
			d.getFullYear(),
			d.getMonth(),
			d.getDate(),
			d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()
		);
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.#texture!);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.R8,
			SOUND_WIDTH,
			2,
			0,
			gl.RED,
			gl.UNSIGNED_BYTE,
			this.#sound
		);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	}

	/** Reads the spectrum squeezed into 512 columns (the loudest of each run of bins), the waveform's first 512 samples. */
	#readSound() {
		const a = this.analyser;
		a.getByteFrequencyData(this.#bins);
		a.getByteTimeDomainData(this.#wave);
		const per = this.#bins.length / SOUND_WIDTH;
		for (let x = 0; x < SOUND_WIDTH; x++) {
			let most = 0;
			const to = Math.floor((x + 1) * per);
			for (let i = Math.floor(x * per); i < to; i++)
				most = Math.max(most, this.#bins[i]);
			this.#sound[x] = most;
			this.#sound[SOUND_WIDTH + x] = this.#wave[x];
		}
	}

	dispose() {
		const gl = this.#gl;
		if (!gl) return;
		if (this.#program) gl.deleteProgram(this.#program);
		if (this.#texture) gl.deleteTexture(this.#texture);
	}
}

function compile(
	gl: WebGL2RenderingContext,
	type: number,
	source: string
): WebGLShader | string {
	const s = gl.createShader(type)!;
	gl.shaderSource(s, source);
	gl.compileShader(s);
	if (gl.getShaderParameter(s, gl.COMPILE_STATUS)) return s;
	const log = gl.getShaderInfoLog(s) ?? '';
	gl.deleteShader(s);
	return log;
}
