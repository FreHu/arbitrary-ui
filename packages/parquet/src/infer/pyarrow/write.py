# Writes the fixtures beside this file with pyarrow, the writer most Parquet files come from: one per
# codec, and one as Parquet 1.0 with INT96 timestamps, as Spark and Hive wrote them.
# Run once by hand: python write.py <this folder>. Not part of the build.
import pyarrow as pa, pyarrow.parquet as pq, datetime as dt, decimal, sys
out = sys.argv[1]
t = pa.table({
 'id': pa.array([1, 2, None], pa.int64()),
 'name': pa.array(['Ada', None, 'Grace']),
 'city': pa.array(['Brno', 'Brno', 'Kosice']).dictionary_encode(),
 'price': pa.array([decimal.Decimal('12.50'), decimal.Decimal('0.99'), None], pa.decimal128(10, 2)),
 'born': pa.array([dt.date(1815, 12, 10), dt.date(1906, 12, 9), None]),
 'at_utc': pa.array([dt.datetime(2026, 1, 2, 3, 4, 5)] * 3, pa.timestamp('us', tz='UTC')),
 'at_local': pa.array([dt.datetime(2026, 1, 2, 3, 4, 5)] * 3, pa.timestamp('ns')),
 'tags': pa.array([['a', 'b'], [], None]),
 'addr': pa.array([{'street': 'Main', 'no': 1}, None, {'street': 'Side', 'no': 2}]),
 'blob': pa.array([b'\x00\xff', b'hi', None]),
 'ratio': pa.array([0.5, float('nan'), float('inf')]),
})
for c in ['NONE', 'SNAPPY', 'GZIP', 'ZSTD', 'BROTLI', 'LZ4']:
  pq.write_table(t, f'{out}/{c.lower()}.parquet', compression=c)
pq.write_table(t, f'{out}/v1.parquet', version='1.0', use_deprecated_int96_timestamps=True, data_page_version='1.0')
# A text column of unique values whose dictionary pyarrow gives up on (a 1 KB limit here, 1 MB by
# default), beside one of four values whose dictionary holds them all.
t = pa.table({'city': [['Brno', 'Praha', 'Kosice', 'Wien'][i % 4] for i in range(2000)], 'note': [f'note {i:05d}' for i in range(2000)]})
pq.write_table(t, f'{out}/gave-up.parquet', dictionary_pagesize_limit=1024)
