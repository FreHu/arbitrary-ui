# infer/formula

Cut-down JS expressions with paths into nested data (`lines[qty > 5].total`).

- `syntax.ts`: parses into an AST and never throws — syntax errors become problem nodes with spans, missing parts become `missing` nodes, and unclosed trailing constructs are closed so `complete.ts` can still complete partial formulas.
- `functions.ts` + `library.ts`: fixed function list (`x.f(y)` = `f(x, y)`). Whole-list vs per-item calls depend only on that list. New functions go in `functions.ts`, `library.ts`, and specs.
- `shapes.ts`: infers field types from values, including nested records and lists.
- `compile.ts`: compiles the AST into nested closures once (no AST walk at runtime, no `eval`). Rejects static errors (unknown function, catastrophic-backtracking regex); per-item runtime errors throw `FormulaFault`, caught by `run.ts`.
  - `[ ]` on a record goes through its values (`#items`; `itemsOf` in `shapes.ts` for checks and suggestions), so a table keyed by id reads as a list. An index (`x[0]`) and a list function without brackets (`sum(x)`) still need a list.
  - Keep fast paths (`compile.ts` direct number comparison, constant list built once): `filters-vs-formulas.bench.ts` holds formulas to ~1.5x filter speed.
- `values.ts`: days, moments, durations, and money (`typed` parses text/objects on demand; empty propagates like SQL).
  - Formulas read what the table shows (`table.ts` for columns, `compile.ts` `nestedField` for nested fields): amounts beside a currency are money, number columns of epoch seconds or milliseconds named as moments (`time`) are moments; summing an empty money list yields zero in the item's currency.
  - An amount in cents (`amount_minor`, Stripe's) is `Money` with `per: 100`: it counts by the file's number, so `amount > 1500` holds, and `asData` gives it whole, so a column worked out from it shows what its source does. `/ 100` makes it whole itself.
  - `check`, `==` and `<` compare alike: two texts that are no amounts as text (a check also takes `9.50` for `9.5`), digits by `compareDigits` (`text-order.ts`), as a double may not hold them.
  - A cell that shows a date not written in ISO 8601 is a `DateReading` (`shownDateReader` in `values/dates.ts` tells which): the date beside a date or a length and for functions of a day, the file's own number or text for all else, so arithmetic on such numbers gives what it does under a name that says nothing. `dates-as-shown.spec.ts` holds random columns to both.
  - A text its cell shows as an amount is a `Reading`: the amount for what counts, the text for what takes text (`textIn`), so `took > 30s` and `split(took, 'T')` both work. `table.ts` makes them (`cellReader`), for the columns and list fields a formula reads. `+` joins two texts and adds two amounts; `cell-types.spec.ts` holds every kind to it, and to the column's sort order.
- `units.ts`: what each part's numbers count in, worked out before any item runs, from the columns' options and names (`values/column-unit.ts`). Where two units meet, it says how to bring the numbers to the finer one, or that no exact factor is known; `compile.ts` does it, or fails the items. A number that counts time becomes a `Duration` only beside one, or beside a date. Sizes come from `values/unit-table.ts`, the one table of units: no second list.
  - Past `*` or `/` by a column a unit isn't `sure`: `wait / msPerSecond` may be a conversion, so nothing is refused or converted by it. A written step between units (1000, 60) leaves no unit.
  - A percentage written as text counts hundredths (20 for `20%`), so times or divided by it fails until the product is divided by 100 (`percentsIn`, `chainOf`), through a formula's column too (`percents`). The fault suggests a formula only where it gives the right figure.
  - `paths.ts`: the field a part names, and the numbers written in the formula. `kept.ts`: the options a formula's column keeps.
  - `table.ts` turns the results into the formula column's own `sourceUnit`, and a check's into the unit of the column it checks.
- `added-formulas.ts`: menu-offered formulas (list total/count/span, time since previous row or between dates). `columns` keeps only nested fields and joined lists (`added-columns.ts`).
- `pairs.ts`: what typing a bracket or a quote writes, and Backspace in an empty pair (rows in `pairs.spec.ts`). The box applies it (`viewer/src/render/formula/FormulaInput.svelte`).
- `check.ts`: pre-run diagnostics from `shapes.ts` (unknown field, Excel function name, `lines.sku` without `[]`, non-boolean condition, case-only text match) with fixes where clear. Notes warn only; `compile.ts` is what rejects.
