# Pictures

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)): a picture file opens as the picture, with what its file says about it.

## Picture files

- **Opened** (`.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`, `.heic`, `.heif`, `.tif`, `.tiff`, `.bmp`): the picture, fitted to the pane (a click shows it at its own size), and below it:
  - its format, file size, size in pixels, bit depth, colours (RGB, with alpha, grayscale, palette, CMYK), the frames of an animation, and the DPI it asks to be printed at
  - from its EXIF: when it was taken (with the time zone offset when the camera wrote one; without one it stays the camera's local time, as EXIF doesn't say which zone), the camera and lens, exposure, aperture, ISO, focal length, flash, the software that last saved it, its artist, copyright and description, its colour profile
  - where it was taken, as latitude and longitude (and altitude), when the file holds GPS: shown as numbers, nothing is looked up on a map
  - the text a PNG carries: an AI image tool's prompt and settings (`parameters`, a ComfyUI `prompt` or `workflow`, shown as the structure it is), comments, titles
- Nothing is written back to the file.

The headers are read by each format's spec; EXIF, XMP, ICC and IPTC by [exifr](https://github.com/MikeKovarik/exifr) (MIT), its full browser build.

In VS Code, **Open With… → Arbitrary UI** on a picture opens it this way; VS Code's own image preview stays the default.

## A folder of pictures

- A folder holding two or more pictures offers **Show the pictures in “{folder}”** in the web app's sidebar: they open together as a gallery, in the order of their names.
- Thumbnails, ordered by name or by date taken (pictures without a date last), read from the files themselves as they scroll into view; nothing is fetched from the web.
- A click shows one large over the page with all its details; the arrow keys step to the previous and next, Esc closes.
- Below them a table of each picture's name, date taken, camera, size, dimensions and location (as numbers, no map): its search and filters narrow the thumbnails.
- Any data whose rows each hold a picture (a path in the opened folder, or one in the data) shows this way under `"view": "gallery"`.

## Inside

- `src/core.ts`: the file type, all a host without the viewer needs.
- `src/viewer.ts`: the plugin for the viewer: the gallery view and its icon; a single picture is still shown by the viewer as an image beside the data.
- `src/infer/gallery.ts`: which field holds the picture, the order, the table's rows; `src/render/Gallery.svelte`: the gallery; `src/render/PictureImage.svelte`: one picture from the data or the folder; `src/i18n/`: its words; `src/infer/exif-testing.ts`: builds pictures with EXIF in specs.
- `src/infer/picture-format.ts`: what the headers say; `src/infer/picture.ts`: the document, with EXIF from exifr.
- `src/exifr.d.ts`: exifr's types without Node's (its own reference Node's `Buffer`).
