# Unicode reference data

Third-party files, checked in as references for the specs: an exception to the rule that data from elsewhere isn't checked in. They're Unicode, Inc.'s, under the Unicode License v3 ([LICENSE.txt](LICENSE.txt)), which allows copying them as long as that notice stays beside them. Nothing here ships.

- `CaseFolding.txt` (Unicode 17.0.0, from https://www.unicode.org/Public/17.0.0/ucd/): what each character folds to when case is ignored. `fold.spec.ts` checks search folding against it.

Take the version the browser and Node implement (`process.versions.unicode`): a newer file names characters an older engine doesn't know.
