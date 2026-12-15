# infer/formula

Cut-down JS expressions with paths into nested data (`lines[qty > 5].total`).

- `syntax.ts`: parses into an AST and never throws — syntax errors become problem nodes with spans, missing parts become `missing` nodes, and unclosed trailing constructs are closed so `complete.ts` can still complete partial formulas.
- `functions.ts` + `library.ts`: fixed function list (`x.f(y)` = `f(x, y)`). Whole-list vs per-item calls depend only on that list. New functions go in `functions.ts`, `library.ts`, and specs.
- `shapes.ts`: infers field types from values, including nested records and lists.
- `compile.ts`: compiles the AST into nested closures once (no AST walk at runtime, no `eval`). Rejects static errors (unknown function, catastrophic-backtracking regex); per-item runtime errors throw `FormulaFault`, caught by `run.ts`.
  - `[ ]` on a record goes through its values (`#items`; `itemsOf` in `shapes.ts` for checks and suggestions), so a table keyed by id reads as a list. An index (`x[0]`) and a list function without brackets (`sum(x)`) still need a list.
  - Keep fast paths (`compile.ts` direct number comparison, constant list built once): `filters-vs-formulas.bench.ts` holds formulas to ~1.5x filter speed.
- `values.ts`: days, moments, durations, and money (`typed` parses text/objects on demand; empty propagates like SQL).
  - Formulas read what the table shows (`table.ts` for columns, `compile.ts` `nestedField` for nested fields): amounts beside a currency are money, number columns named as moments (`time`) are moments; summing an empty money list yields zero in the item's currency.
- `added-formulas.ts`: menu-offered formulas (list total/count/span, time since previous row or between dates). `columns` keeps only nested fields and joined lists (`added-columns.ts`).
- `check.ts`: pre-run diagnostics from `shapes.ts` (unknown field, Excel function name, `lines.sku` without `[]`, non-boolean condition, case-only text match) with fixes where clear. Notes warn only; `compile.ts` is what rejects.
