# Images

Open a photo, a screenshot or any other image, and you see it with what the file knows about it: when and where it was taken, the camera, its size and colors. A folder of images opens as a gallery, and two images compare.

## Image files

It opens `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`, `.heic`, `.heif`, `.tif`, `.tiff` and `.bmp` files. The image is fitted to the pane, and a click shows it at its own size; the example **Comparing settings files** is one. Below it you see:

- **The file:** format, file size, when it last changed (browsers don't tell when a file was made), size in pixels, bit depth, colors (RGB, with alpha, grayscale, palette, CMYK), how many frames an animation has, and the DPI it asks to be printed at.
- **An animation's frames** (GIF, PNG, WebP): how long one play lasts and how often it plays. The example **Preview following the cursor** has one.
  - **Frame table:** when each frame starts, how long it shows, and the part of the image it redraws.
  - **Filmstrip:** above the table, every frame whole, as it looks when it plays. A click shows one large, and the arrow keys step through them.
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

In VS Code, **Open With… → Arbitrary UI** on an image opens it this way. VS Code's own image preview stays the default.

## A folder of images

In the web app, a folder that holds two or more images offers **Gallery** among its modes, beside Tree, Flat and the icons. The images open together as a gallery, in the order of their names.

- **Thumbnails** are ordered by name or by date, with images without a date last.
  - The date is when an image was taken, else when its file last changed, such as for a screenshot with no EXIF.
  - Nothing is fetched from the web.
  - An animated GIF shows its first frame there and plays when opened.
- **A click** shows one image large, over the page, with all its details. The arrow keys step to the previous and next image, and Esc closes it.
- **A table below** lists each image's name, date taken, when its file last changed, camera, size, dimensions and location (as numbers, no map). A column no image fills starts hidden. Its search and filters narrow the thumbnails.
- **An image that doesn't show** says why in its tooltip: not in the folder, unreadable, damaged, or a format the browser can't show. A HEIC or TIFF file shows the small preview its EXIF carries instead, when it has one.

## Two images

Two images opened together compare instead, such as two screenshots of one page. The example **Landing page light and dark** shows two. Each image sits at its own size from the top left, so two screenshots of one page line up. You pick how they show:

- **Slider** lays one over the other. Drag the handle across, or use the arrow keys: the first image shows on its left, the second on its right.
- **Fade** lays the first over the second, as see-through as its slider sets. Something that moved a little shows twice.
- **Difference** shows only where they differ. Pixels that are the same go black.
- **Highlight** marks every pixel that differs in red over a faded copy, and says how many differ. Edges that only font smoothing changed are gray and not counted.
- **Two colors** shows what stands out in the first image in red and in the second in cyan. What both have stays gray, so you see what went and what came. On a light image what stands out is dark, on a dark one light.

Under them, **a comparison** lists their details side by side and marks the ones that differ, as files opened together do.

In VS Code, **Compare Selected** on two images opens this comparison in place of VS Code's diff, and so does a changed image in Source Control. The extension sets this through `workbench.diffEditorAssociations`, which VS Code reads for diffs only. Opening one image still shows VS Code's own image preview.

A folder's table in the web app can also show **Dimensions**, **Taken** and **Camera** for its images. These columns are hidden at first; you show them from the column list.

Any data whose items each hold an image shows this way under `"view": "gallery"`. The image can be a path in the opened folder or one in the data.
