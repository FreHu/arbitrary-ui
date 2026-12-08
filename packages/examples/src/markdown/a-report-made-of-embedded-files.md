# Release check

Three agents checked the release candidate. Each wrote its findings to its own file in [a-report-made-of-embedded-files/](a-report-made-of-embedded-files/), and this report only lists them. A link titled `embed`, alone on its line, shows the file it points at in its place. GitHub and other viewers show it as a plain link to the file.

## Build

The build agent timed each step of a clean build.

[Build steps](a-report-made-of-embedded-files/build-steps.csv "embed")

## Tests

The test agent ran every suite twice and kept the slower run.

[Test suites](a-report-made-of-embedded-files/test-suites.json "embed")

## Notes

[Reviewer's notes](a-report-made-of-embedded-files/reviewer-notes.md "embed")
