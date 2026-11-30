# Pictures plugin

What it does for reader: [README.md](README.md). Plugin layout + what a plugin may do: [docs/plugins.md](../../docs/plugins.md). Specs: [docs/testing.md](../../docs/testing.md).

## Where things are

- `src/core.ts`: file type - all a host without viewer needs.
- `src/viewer.ts`: plugin for viewer: gallery view + its icon. single picture still shown by viewer as image beside data.
- `src/infer/gallery.ts`: which field holds picture, order, table's rows.
- `src/render/GalleryView.svelte`: two pictures compare (`PictureCompare.svelte`: its modes, details compared; `picture-diff.ts`: Highlight through pixelmatch, Two colors), more make a gallery (`Gallery.svelte`; `thumbnail.ts` makes its thumbnails).
- `src/render/Gallery.svelte`: gallery. `src/render/PictureImage.svelte`: one picture from data or folder; what it says when it isn't shown: `thumbnail-why.ts`. `src/render/LargeView.svelte`: one picture large over the page (bar, arrow keys, focus back to its thumbnail), for the gallery + the filmstrip.
- `src/i18n/`: its words.
- `src/examples/pictures/`: its examples, put there by hand: a picture and an animation from the VS Code README's `media/` (copies: a package doesn't read an app's files), and a folder of two pictures opened together (compared). screenshots of this product's own pages only: no pictures from other people.
- `src/infer/exif-testing.ts`: builds pictures with EXIF in specs.
- `src/infer/picture-format.ts`: what headers say, an animation's frames among it. `src/infer/frames.ts` + `src/render/FramesView.svelte`: the filmstrip over them (`frame-decoder.ts`: the browser's ImageDecoder). `src/infer/picture.ts`: document, with EXIF from exifr.
- `src/exifr.d.ts`: exifr's types without Node's (its own reference Node's `Buffer`).
