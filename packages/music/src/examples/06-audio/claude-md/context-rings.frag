// Context Rings: a visualizer for "Read Me First", in Shadertoy's terms.
// iChannel0 is the sound: its top row (y 0.25) the spectrum, its bottom row (y 0.75) the waveform.

float spectrum(float x) { return texture(iChannel0, vec2(x, 0.25)).x; }
float wave(float x) { return texture(iChannel0, vec2(x, 0.75)).x - 0.5; }

void mainImage(out vec4 fragColor, in vec2 fragCoord) {
	vec2 uv = (fragCoord - 0.5 * iResolution.xy) / iResolution.y;
	float r = length(uv);
	float a = atan(uv.y, uv.x);

	float bass = spectrum(0.02);
	float mid = spectrum(0.12);

	// Rings that ride outward, spaced wider as the bass hits.
	float rings = sin(r * (28.0 - 12.0 * bass) - iTime * 3.0);
	rings = smoothstep(0.75, 1.0, rings) * smoothstep(0.9, 0.1, r);

	// The spectrum wrapped round the centre, one band per angle.
	float band = spectrum(abs(a) / 3.14159 * 0.5);
	float halo = smoothstep(0.02, 0.0, abs(r - 0.18 - band * 0.22));

	// The waveform as a line across the middle.
	float line = smoothstep(0.012, 0.0, abs(uv.y - wave(fragCoord.x / iResolution.x) * 0.5));

	vec3 warm = vec3(0.95, 0.45, 0.2);
	vec3 cool = vec3(0.25, 0.55, 0.95);
	vec3 colour = mix(cool, warm, bass) * rings * (0.4 + mid)
		+ mix(warm, cool, r * 2.0) * halo
		+ vec3(0.9) * line * 0.6;
	fragColor = vec4(colour, 1.0);
}
