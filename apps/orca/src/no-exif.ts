// Stands in for exifr (vite.config.ts): it reads photos, and the
// plugin opens none (plugin-source.json).
const unreachable = () => {
	throw new Error('The Orca plugin opens no photos to read.');
};

export default { parse: unreachable, thumbnail: unreachable };
