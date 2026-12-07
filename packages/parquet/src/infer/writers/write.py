# Writes one table of awkward types with several Parquet writers, each file beside its expected rows
# (<file>.expected.json) as pyarrow reads them back: what a viewer has to agree with. The writers are
# the ones people's files come from: DuckDB, Polars, delta-rs (Delta Lake's Python package), and
# pyarrow set up as Spark writes (INT96 timestamps, the older list layout) and with every encoding.
#
# Run by hand, rarely: python write.py <this folder>, with duckdb, polars, deltalake and pyarrow
# installed (a virtual environment). Not part of the build.
import datetime as dt, decimal, glob, json, math, os, shutil, struct, sys, tempfile
import duckdb, polars as pl, pyarrow as pa, pyarrow.parquet as pq
from deltalake import write_deltalake

out = sys.argv[1]

# Five rows; the last is empty in every column that can be.
TABLE = """
select * from (values
 (1, 'Brno', 12.5::decimal(9,2), 1234567.8901::decimal(18,4), 12345678901234567890.1234567890::decimal(38,10),
  1.5::float, 2.25::double, 'žluťoučký kůň', '\\x00\\xff'::blob, date '2026-01-02', time '13:45:30.123',
  timestamp '2026-01-02 03:04:05.678', timestamptz '2026-01-02 03:04:05.678+00',
  true, [1, 2, 3], [{'a': 1, 'b': 'x'}, {'a': 2, 'b': null}], {'x': 1, 'tags': ['p', 'q']},
  map {'k1': 1, 'k2': 2}, [[1, 2], [3]], 'a1b2c3d4-0000-4000-8000-000000000001'::uuid,
  42::utinyint, 18446744073709551615::ubigint, 170141183460469231731687303715884105727::hugeint),
 (2, 'Praha', -0.01::decimal(9,2), 0::decimal(18,4), -1::decimal(38,10),
  'nan'::float, 'inf'::double, '', 'hi'::blob, date '1815-12-10', time '00:00:00',
  timestamp '1969-12-31 23:59:59.999', timestamptz '2262-04-11 23:47:16+00',
  false, [], [], {'x': null, 'tags': []},
  map {}, [[], [null]], 'a1b2c3d4-0000-4000-8000-000000000002'::uuid,
  0::utinyint, 0::ubigint, -170141183460469231731687303715884105727::hugeint),
 (3, 'Košice', 9999999.99::decimal(9,2), -99999999999999.9999::decimal(18,4), 0.0000000001::decimal(38,10),
  '-inf'::float, -0.0::double, repeat('long ', 200), ''::blob, date '9999-12-31', time '23:59:59.999999',
  timestamp '0001-01-01 00:00:00', timestamptz '1970-01-01 00:00:00+00',
  true, [null], [{'a': null, 'b': 'z'}], {'x': 3, 'tags': null},
  map {'k': null}, null, null,
  255::utinyint, 9007199254740993::ubigint, 0::hugeint),
 (4, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null),
) t(id, city, dec9, dec18, dec38, f32, f64, text, bytes, day, clock, naive, instant,
    flag, ints, pairs, nested, attrs, grid, uid, u8, u64, huge)
"""


def iso_duration(months, days, ms):
    """Writes an interval as ISO 8601, as table.ts's duration() does: P1M2DT3H."""
    h, m, s = ms // 3_600_000, ms // 60_000 % 60, ms % 60_000 / 1000
    s = int(s) if s == int(s) else s
    date = (f'{months}M' if months else '') + (f'{days}D' if days else '')
    time = (f'{h}H' if h else '') + (f'{m}M' if m else '') + (f'{s}S' if s else '')
    iso = 'P' + date + ('T' + time if time else '')
    return 'PT0S' if iso == 'P' else iso


def as_text(v):
    """Reads bytes as UTF-8 text, or returns None when they aren't text or hold control characters."""
    try:
        s = v.decode('utf-8')
    except UnicodeDecodeError:
        return None
    return None if any(ord(c) < 9 or 13 < ord(c) < 32 for c in s) else s


def plain(v, int96=False):
    """Writes a value as the plugin shows it: see table.ts's plain()."""
    if v is None:
        return None
    if isinstance(v, bool):
        return v
    if isinstance(v, dt.datetime):
        z = 'Z' if v.tzinfo is not None or int96 else ''
        if v.tzinfo is not None:
            v = v.astimezone(dt.timezone.utc)
        v = v.replace(tzinfo=None)
        return v.strftime('%Y-%m-%dT%H:%M:%S.') + f'{v.microsecond // 1000:03d}' + z
    if isinstance(v, dt.date):
        return v.isoformat()
    if isinstance(v, dt.time):
        fraction = f'{v.microsecond:06d}'.rstrip('0')
        return v.strftime('%H:%M:%S') + (f'.{fraction}' if fraction else '')
    if isinstance(v, pa.MonthDayNano):
        return iso_duration(v.months, v.days, v.nanoseconds // 1_000_000)
    if isinstance(v, decimal.Decimal):
        return float(v)
    if isinstance(v, float):
        if math.isnan(v):
            return 'NaN'
        if math.isinf(v):
            return 'Infinity' if v > 0 else '-Infinity'
        return v
    if isinstance(v, (bytes, bytearray)):
        s = as_text(v)
        return v.hex() if s is None else s
    if isinstance(v, dict):
        return {k: plain(x, int96) for k, x in v.items() if x is not None}
    if isinstance(v, list):
        if v and all(isinstance(p, tuple) and len(p) == 2 for p in v):
            return {str(k): plain(x, int96) for k, x in v}
        return [plain(x, int96) for x in v]
    if isinstance(v, int):
        return v if abs(v) <= 2**53 - 1 else f'{v}n'
    return str(v)


def expect(path, int96=False):
    # INT96 read in milliseconds: in nanoseconds the years 1 and 9999 overflow.
    table = pq.read_table(path, coerce_int96_timestamp_unit='ms')
    maps = {f.name for f in table.schema if pa.types.is_map(f.type)}
    # pyarrow reads Parquet's INTERVAL as its 12 bytes: months, days, milliseconds.
    intervals = {c.name for c in pq.ParquetFile(path).schema if c.converted_type == 'INTERVAL'}
    pylist = table.to_pylist()
    # A column of bytes reads one way: as text only when every cell is text, else every cell as hex.
    binary = {f.name for f in table.schema if pa.types.is_binary(f.type) or pa.types.is_large_binary(f.type)}
    hexed = {k for k in binary if any(r[k] is not None and as_text(r[k]) is None for r in pylist)}

    def cell(k, v):
        if k in maps and v == []:
            return {}  # An empty map is an object with no keys, not a list.
        if k in intervals:
            return iso_duration(*struct.unpack('<III', v))
        if k in hexed and isinstance(v, (bytes, bytearray)):
            return v.hex()
        return plain(v, int96)

    rows = [{k: cell(k, v) for k, v in r.items() if v is not None} for r in pylist]
    with open(path + '.expected.json', 'w', encoding='utf-8') as f:
        json.dump(rows, f, ensure_ascii=False, indent='\t')
        f.write('\n')


def wrote(name, write, int96=False):
    path = os.path.join(out, name)
    try:
        write(path)
        expect(path, int96)
        print('wrote', name)
    except Exception as e:
        print('SKIPPED', name, type(e).__name__, str(e)[:160])


con = duckdb.connect()
con.execute(f'create table t as {TABLE}')
arrow = con.sql('select * from t').to_arrow_table()
# What Polars and delta-rs take: no hugeint or uuid outside DuckDB, so those go as text.
portable = con.sql(
    'select * exclude (huge, uid, u64), huge::varchar as huge, uid::varchar as uid, u64::varchar as u64 from t'
).to_arrow_table()

wrote('duckdb.parquet', lambda p: con.execute(f"copy t to '{p}' (format parquet, compression zstd)"))
wrote('polars.parquet', lambda p: pl.from_arrow(portable).write_parquet(p, compression='zstd'))


def delta(p):
    with tempfile.TemporaryDirectory() as d:
        # Delta Lake allows no time of day and no unsigned integers.
        write_deltalake(d, portable.drop_columns(['clock', 'u8']))
        shutil.copy(glob.glob(os.path.join(d, '*.parquet'))[0], p)


wrote('delta-rs.parquet', delta)
wrote(
    'spark-like.parquet',
    lambda p: pq.write_table(
        portable,
        p,
        flavor='spark',
        use_deprecated_int96_timestamps=True,
        use_compliant_nested_type=False,
        compression='snappy',
    ),
    int96=True,
)
wrote('page-v2.parquet', lambda p: pq.write_table(portable, p, data_page_version='2.0', compression='lz4'))
flat = portable.select(['id', 'city', 'f32', 'f64', 'text', 'bytes', 'u8'])
wrote(
    'encodings.parquet',
    lambda p: pq.write_table(
        flat,
        p,
        use_dictionary=False,
        column_encoding={
            'id': 'DELTA_BINARY_PACKED',
            'city': 'DELTA_BYTE_ARRAY',
            'text': 'DELTA_LENGTH_BYTE_ARRAY',
            'bytes': 'DELTA_LENGTH_BYTE_ARRAY',
            'f32': 'BYTE_STREAM_SPLIT',
            'f64': 'BYTE_STREAM_SPLIT',
            'u8': 'DELTA_BINARY_PACKED',
        },
    ),
)
# An INTERVAL column, which some readers can't read: the rest of the file should still show.
wrote(
    'duckdb-interval.parquet',
    lambda p: con.execute(
        f"copy (select 1 as id, interval '1 day 2 hours' as span) to '{p}' (format parquet)"
    ),
)
