# Writes the fixtures beside this file: Parquet columns that hold pictures and sounds as their bytes.
# Hugging Face's `datasets` stores an Image or Audio feature as a struct of `bytes` and `path`, the
# shape most Parquet files with media come in; other writers put the file's bytes in a plain binary
# column. The pictures and sounds are made here, so no one's data is checked in.
# Run once by hand: python write.py <this folder>. Needs pyarrow and Pillow. Not part of the build.
import io, json, math, struct, sys, wave
import pyarrow as pa, pyarrow.parquet as pq
from PIL import Image

out = sys.argv[1]


def picture(color, size=(16, 12), fmt='PNG'):
    """Draws a small picture: a color with a darker diagonal, so a reader sees it isn't blank."""
    img = Image.new('RGB', size, color)
    dark = tuple(c // 2 for c in color)
    for i in range(min(size)):
        img.putpixel((i, i), dark)
    buf = io.BytesIO()
    img.save(buf, fmt)
    return buf.getvalue()


def tone(hz, seconds=0.25, rate=8000):
    """Writes a short sine tone as a mono 16-bit WAV file."""
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        frames = b''.join(
            struct.pack('<h', int(12000 * math.sin(2 * math.pi * hz * n / rate)))
            for n in range(int(seconds * rate))
        )
        w.writeframes(frames)
    return buf.getvalue()


media = pa.struct([('bytes', pa.binary()), ('path', pa.string())])

# An image dataset as `datasets` writes it: the picture's bytes and the name it was loaded from, and
# in the schema's `huggingface` metadata each column's feature, the class names of `label` among them.
features = {'image': {'_type': 'Image'}, 'label': {'names': ['red', 'green', 'blue'], '_type': 'ClassLabel'}}
images = pa.table({
    'image': pa.array([
        {'bytes': picture((220, 60, 60)), 'path': 'red.png'},
        {'bytes': picture((60, 160, 60), fmt='JPEG'), 'path': 'green.jpg'},
        {'bytes': picture((60, 90, 220), fmt='GIF'), 'path': 'blue.gif'},
    ], media),
    'label': pa.array([0, 1, 2], pa.int64()),
})
images = images.replace_schema_metadata({'huggingface': json.dumps({'info': {'features': features}})})
pq.write_table(images, f'{out}/hf-images.parquet')

# A speech dataset as `datasets` writes it: the sound's bytes, its name, and what it says.
pq.write_table(pa.table({
    'audio': pa.array([
        {'bytes': tone(440), 'path': 'a4.wav'},
        {'bytes': tone(660), 'path': 'e5.wav'},
    ], media),
    'sentence': ['a low tone', 'a higher tone'],
}), f'{out}/hf-audio.parquet')

# Bytes in plain binary columns: a picture, a sound, bytes that are neither, and text with no text label.
pq.write_table(pa.table({
    'thumb': pa.array([picture((240, 200, 40)), None], pa.binary()),
    'clip': pa.array([tone(330), None], pa.binary()),
    'digest': pa.array([bytes(range(0, 32)), bytes(range(32, 64))], pa.binary()),
    'note': pa.array([b'plain text in bytes', b'more text'], pa.binary()),
}), f'{out}/raw-bytes.parquet')
