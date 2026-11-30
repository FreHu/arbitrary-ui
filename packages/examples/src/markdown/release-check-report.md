# Release check

Three agents checked the release candidate. Each wrote its findings to its own file in [release-check-report/](release-check-report/), and this report only lists them. A link titled `embed`, alone on its line, shows the file it points at in its place. GitHub and other viewers show it as a plain link to the file.

## Build

The build agent timed each step of a clean build.

[Build steps](release-check-report/build-steps.csv "embed")

## Tests

The test agent ran every suite twice and kept the slower run.

[Test suites](release-check-report/test-suites.json "embed")

## Notes

[Reviewer's notes](release-check-report/reviewer-notes.md "embed")
