# Writes a VARIANT column as DuckDB writes one (duckdb-variant.parquet), beside its expected rows
# (duckdb-variant.parquet.expected.json) as DuckDB reads them back: pyarrow can't decode VARIANT, so
# DuckDB's own reading is the reference here, unlike write.py's files.
#
# DuckDB shreds a VARIANT by default, from the first row group's shape: the objects' fields (`type`,
# `user`, `at`, and `cart` with its list) go into typed columns, the other rows' values stay in
# `value`. Written with DuckDB 2.0.1, whose shredded groups came out REQUIRED, as the specification
# says (1.5 wrote them OPTIONAL). Kept apart from write.py so a newer DuckDB here doesn't rewrite the
# other writers' files.
#
# Run by hand, rarely: python write-variant.py <this folder>, with duckdb and pyarrow installed (a
# virtual environment). Not part of the build.
import datetime as dt, decimal, json, os, sys
import duckdb, pyarrow.parquet as pq

out = sys.argv[1]
path = os.path.join(out, 'duckdb-variant.parquet')

con = duckdb.connect()
# Times read back as instants in UTC, not in the machine's zone.
con.execute("set TimeZone = 'UTC'")
con.execute("""
create table t as select * from (values
 (1, {'type': 'click', 'user': 'ana', 'at': timestamptz '2026-03-01 10:00:00+00'}::variant),
 (2, {'type': 'view', 'user': 'bo', 'at': timestamptz '2026-03-01 10:05:00+00'}::variant),
 (3, {'type': 'click', 'user': 'cy', 'at': timestamptz '2026-03-01 10:07:30+00'}::variant),
 (4, {'type': 'buy', 'user': 'ana', 'at': timestamptz '2026-03-01 10:09:00+00',
      'cart': {'items': 3, 'skus': ['A-1', 'B-2', 'C-3']}}::variant),
 (5, 12345678901234567890.1234567890::decimal(38,10)::variant),
 (6, timestamptz '2026-03-02 08:00:00+01'::variant),
 (7, '\\x00\\xffhi'::blob::variant),
 (8, 'just text'::variant),
 (9, 42::variant),
 (10, [1::variant, 'two'::variant, 3.5::variant]::variant),
 (11, null::variant)
) as v(id, v)
""")
con.execute(f"copy t to '{path}' (format parquet)")
print('duckdb', duckdb.__version__)
print(pq.read_schema(path))


def plain(v):
	"""Writes a value as the plugin shows it, as write.py's plain() does for the kinds a VARIANT holds."""
	if isinstance(v, bool) or v is None or isinstance(v, str):
		return v
	if isinstance(v, dt.datetime):
		z = 'Z' if v.tzinfo is not None else ''
		if v.tzinfo is not None:
			v = v.astimezone(dt.timezone.utc).replace(tzinfo=None)
		return v.strftime('%Y-%m-%dT%H:%M:%S.') + f'{v.microsecond // 1000:03d}' + z
	if isinstance(v, decimal.Decimal):
		return float(v)
	if isinstance(v, (bytes, bytearray)):
		try:
			return v.decode('utf-8') if v.isascii() and v.decode().isprintable() else v.hex()
		except UnicodeDecodeError:
			return v.hex()
	if isinstance(v, dict):
		return {k: plain(x) for k, x in v.items() if x is not None}
	if isinstance(v, list):
		return [plain(x) for x in v]
	if isinstance(v, int):
		return v if abs(v) <= 2**53 - 1 else f'{v}n'
	return v


rows = con.execute(f"select id, v from read_parquet('{path}') order by id").fetchall()
expected = [{'id': i, **({} if v is None else {'v': plain(v)})} for i, v in rows]
with open(path + '.expected.json', 'w', encoding='utf-8') as f:
	json.dump(expected, f, ensure_ascii=False, indent='\t')
	f.write('\n')
