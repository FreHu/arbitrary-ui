# Pictures

A plugin for Arbitrary UI ([what plugins are](../../docs/plugins.md)). A picture file opens as the picture, together with what its file says about it.

## Picture files

It opens `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`, `.heic`, `.heif`, `.tif`, `.tiff` and `.bmp` files. The picture is fitted to the pane, and a click shows it at its own size. Below it you see:

- **The file:** format, file size, size in pixels, bit depth, colors (RGB, with alpha, grayscale, palette, CMYK), the frames of an animation, and the DPI it asks to be printed at.
- **From its EXIF:**
  - when it was taken
  - the camera and lens
  - exposure, aperture, ISO, focal length and flash
  - the software that last saved it
  - its artist, copyright and description
  - its color profile
- **Where it was taken**, when the file holds GPS: latitude, longitude and altitude, as numbers. Nothing is looked up on a map.
- **The text a PNG carries**, such as comments, titles, or an AI image tool's prompt and settings (`parameters`, or a ComfyUI `prompt` or `workflow`, shown as the structure it is).

The time it was taken includes the time zone offset when the camera wrote one. Without an offset it stays the camera's local time, because EXIF doesn't say which zone that is.

Nothing is written back to the file.

The headers are read according to each format's spec. EXIF, XMP, ICC and IPTC are read by [exifr](https://github.com/MikeKovarik/exifr) (MIT), using its full browser build.

In VS Code, **Open With… → Arbitrary UI** on a picture opens it this way. VS Code's own image preview stays the default.

## A folder of pictures

In the web app, a folder that holds two or more pictures offers **Gallery** among its modes, beside Details and Tree. The pictures open together as a gallery, in the order of their names.

- **Thumbnails** are ordered by name or by date taken, with pictures without a date last. They are read from the files themselves as they scroll into view. Nothing is fetched from the web.
- **A click** shows one picture large, over the page, with all its details. The arrow keys step to the previous and next picture, and Esc closes it.
- **A table below** lists each picture's name, date taken, camera, size, dimensions and location (as numbers, no map). Its search and filters narrow the thumbnails.
- **A picture that doesn't show** says why in its tooltip: not in the folder, unreadable, damaged, or a format the browser can't show. A HEIC or TIFF file shows the small preview its EXIF carries instead, when it has one.

A folder's table in the web app can also show **Dimensions**, **Taken** and **Camera** for its pictures. These columns are hidden at first; you show them from the column list. They are read from each picture's first 256 KB.

Any data whose rows each hold a picture shows this way under `"view": "gallery"`. The picture can be a path in the opened folder or one in the data.
