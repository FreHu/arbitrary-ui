// Takes a file's name from its path. Imports nothing, so the scripts load it in plain Node.

/** Returns the last part of a `/`-separated path: `orders.json` for `data/orders.json`. */
export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Returns a file name without its last extension: `orders` for `orders.json`, `a.b` for `a.b.c`. */
export const fileStem = (name: string) => name.replace(/\.[^.]+$/, '');
