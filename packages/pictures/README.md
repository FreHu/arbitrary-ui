# Pictures

Open a photo, a screenshot or any other picture, and you see it with what the file knows about it: when and where it was taken, the camera, its size and colors. A folder of pictures opens as a gallery, and two pictures compare.

## Picture files

It opens `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`, `.heic`, `.heif`, `.tif`, `.tiff` and `.bmp` files. The picture is fitted to the pane, and a click shows it at its own size; the example **Comparing settings files** is one. Below it you see:

- **The file:** format, file size, when it last changed (browsers don't tell when a file was made), size in pixels, bit depth, colors (RGB, with alpha, grayscale, palette, CMYK), how many frames an animation has, and the DPI it asks to be printed at.
- **An animation's frames** (GIF, PNG, WebP): how long one play lasts and how often it plays, then each frame in a table: when it starts, how long it shows, and the part of the picture it redraws. Above the table, a filmstrip shows every frame whole, as it looks when it plays. A click shows one large, and the arrow keys step through them. The browser decodes the frames itself, in order, as the strip scrolls near them. The example **Preview following the cursor** has one.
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

In the web app, a folder that holds two or more pictures offers **Gallery** among its modes, beside Tree, Flat and the icons. The pictures open together as a gallery, in the order of their names.

- **Thumbnails** are ordered by name or by date, with pictures without a date last. The date is when a picture was taken, else when its file last changed: a screenshot carries no EXIF, so that is its only date. They are read from the files themselves as they scroll into view, and each is made small once, so scrolling stays smooth. An animated GIF shows its first frame there and plays when opened. Nothing is fetched from the web.
- **A click** shows one picture large, over the page, with all its details. The arrow keys step to the previous and next picture, and Esc closes it.
- **A table below** lists each picture's name, date taken, when its file last changed, camera, size, dimensions and location (as numbers, no map). A column no picture fills starts hidden. Its search and filters narrow the thumbnails.
- **A picture that doesn't show** says why in its tooltip: not in the folder, unreadable, damaged, or a format the browser can't show. A HEIC or TIFF file shows the small preview its EXIF carries instead, when it has one.

## Two pictures

Two pictures opened together compare instead, such as two screenshots of one page. The example **Landing page light and dark** shows two. Each picture sits at its own size from the top left, so two screenshots of one page line up. You pick how they show:

- **Slider** lays one over the other. Drag the handle across, or use the arrow keys: the first picture shows on its left, the second on its right.
- **Fade** lays the first over the second, as see-through as its slider sets. Something that moved a little shows twice.
- **Difference** shows only where they differ. Pixels that are the same go black.
- **Highlight** marks every pixel that differs in red over a faded copy, and says how many differ. Edges that only font smoothing changed are gray and not counted.
- **Two colors** shows what stands out in the first picture in red and in the second in cyan. What both have stays gray, so you see what went and what came. On a light picture what stands out is dark, on a dark one light.

Under them, **a comparison** lists their details side by side and marks the ones that differ, as files opened together do.

Highlight compares the pixels with [pixelmatch](https://github.com/mapbox/pixelmatch) (ISC), loaded when you pick it.

In VS Code, **Compare Selected** on two pictures opens this comparison in place of VS Code's diff, and so does a changed picture in Source Control. The extension sets this through `workbench.diffEditorAssociations`, which VS Code reads for diffs only. Opening one picture still shows VS Code's own image preview.

A folder's table in the web app can also show **Dimensions**, **Taken** and **Camera** for its pictures. These columns are hidden at first; you show them from the column list. They are read from each picture's first 256 KB.

Any data whose rows each hold a picture shows this way under `"view": "gallery"`. The picture can be a path in the opened folder or one in the data.
