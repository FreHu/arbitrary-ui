# Pictures plugin

What it does for the reader is in [README.md](README.md); what a plugin may do in [docs/plugins.md](../../docs/plugins.md).

## Where things are

- `src/core.ts`: the file type, all a host without the viewer needs.
- `src/viewer.ts`: the plugin for the viewer: the gallery view and its icon; a single picture is still shown by the viewer as an image beside the data.
- `src/infer/gallery.ts`: which field holds the picture, the order, the table's rows; `src/render/Gallery.svelte`: the gallery; `src/render/PictureImage.svelte`: one picture from the data or the folder; `src/i18n/`: its words; `src/infer/exif-testing.ts`: builds pictures with EXIF in specs.
- `src/infer/picture-format.ts`: what the headers say; `src/infer/picture.ts`: the document, with EXIF from exifr.
- `src/exifr.d.ts`: exifr's types without Node's (its own reference Node's `Buffer`).

## Testing

- Node specs (`*.spec.ts`): `npx vitest run --project pictures`.
- Rendering specs (`*.svelte.spec.ts`): `npx vitest run --project browser packages/pictures`, under the browser lock when other agents run.
- `src/infer/exif-testing.ts` builds pictures with EXIF for specs.
