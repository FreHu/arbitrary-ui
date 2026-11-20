# Pictures plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/core.ts`: file type - all a host without viewer needs.
- `src/viewer.ts`: plugin for viewer: gallery view + its icon. single picture still shown by viewer as image beside data.
- `src/infer/gallery.ts`: which field holds picture, order, table's rows.
- `src/render/Gallery.svelte`: gallery. `src/render/PictureImage.svelte`: one picture from data or folder.
- `src/i18n/`: its words.
- `src/infer/exif-testing.ts`: builds pictures with EXIF in specs.
- `src/infer/picture-format.ts`: what headers say. `src/infer/picture.ts`: document, with EXIF from exifr.
- `src/exifr.d.ts`: exifr's types without Node's (its own reference Node's `Buffer`).
