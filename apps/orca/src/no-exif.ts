// Stands in for exifr (vite.config.ts): it reads image files' bytes, and Orca gives the editor text only.
const unreachable = () => {
	throw new Error('Orca never gives the editor an image file to read.');
};

export default { parse: unreachable, thumbnail: unreachable };
