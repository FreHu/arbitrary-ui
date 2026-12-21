# GitHub pull requests

A page that `arbitrary-ui export` writes opens on a pull request's **Artifacts** tab, where GitHub shows it in a frame that runs its scripts. It draws, sorts and searches there, with no connection and no workers.

## What it adds

- **A test run as a page**: JUnit XML, Jest's and Vitest's JSON, CTRF and TRX open as a test report with no aui file. The run's counts come first, then every test, failures first with their message, then the slowest.
- **Any data file a pull request changes**, as the page anyone can open from the pull request.

## Getting it

The command line makes the page, and GitHub's `gh pr-artifact` extension publishes it:

```sh
npx vitest run --reporter=junit --outputFile=results.xml
npx arbitrary-ui export results.xml -o test-report.html
gh pr-artifact publish <pr> test-report.html --name test-report
```

## Try it

The run below is a JUnit report, as a test runner writes it. It reads as a test report by itself: the two failures first, each with its message under it.

[Test run](github-pull-requests/results.xml 'embed')

**Export > A page** saves it as the file that goes up as the artifact.

## More

The recipe, with a GitHub Actions job: [docs/cli.md](https://github.com/FreHu/arbitrary-ui/blob/main/docs/cli.md#a-test-report-on-a-pull-request).
