# Pictures

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)): a picture file opens as the picture, with what its file says about it.

## Picture files

- **Opened** (`.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`, `.heic`, `.heif`, `.tif`, `.tiff`, `.bmp`): the picture, which grows to full size when clicked, and below it:
  - its format, size in pixels, bit depth, colours (RGB, with alpha, grayscale, palette, CMYK), the frames of an animation, and the DPI it asks to be printed at
  - from its EXIF: when it was taken (with the time zone offset when the camera wrote one; without one it stays the camera's local time, as EXIF doesn't say which zone), the camera and lens, exposure, aperture, ISO, focal length, flash, the software that last saved it, its artist, copyright and description, its colour profile
  - where it was taken, as latitude and longitude (and altitude), when the file holds GPS: shown as numbers, nothing is looked up on a map
  - the text a PNG carries: an AI image tool's prompt and settings (`parameters`, a ComfyUI `prompt` or `workflow`, shown as the structure it is), comments, titles
- Nothing is written back to the file.

The headers are read by each format's spec; EXIF, XMP, ICC and IPTC by [exifr](https://github.com/MikeKovarik/exifr) (MIT), its full browser build.

In VS Code, **Open With… → Arbitrary UI** on a picture opens it this way; VS Code's own image preview stays the default.

## Inside

- `src/core.ts`: the file type, all a host without the viewer needs.
- `src/viewer.ts`: the plugin for the viewer. It draws nothing of its own: the document names the file, which the viewer shows as an image beside the data.
- `src/infer/picture-format.ts`: what the headers say; `src/infer/picture.ts`: the document, with EXIF from exifr.
- `src/exifr.d.ts`: exifr's types without Node's (its own reference Node's `Buffer`).
