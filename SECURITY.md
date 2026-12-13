# Security

Arbitrary UI promises that your data stays on your machine. [docs/security.md](docs/security.md) says what each part can read and what leaves your machine, with the file that does it.

## Reporting a vulnerability

Write to **security@arbitrary.one**, not to a public issue.

- Say which part it is in: the web app, the VS Code extension, the browser extension, the command line or the `<arbitrary-ui>` tag.
- Name the version, the steps that show it, and what an attacker gains.
- A file that triggers it helps most. Make one up, or strip real data from it first.

You get an answer from a person. Once a fix is released, the changelog names the problem, and you too, if you want to be named.

## What counts

Anything that breaks a promise in [docs/security.md](docs/security.md), for example:

- data from a file reaching the network without you choosing it
- a data file that runs code or reads files beyond the ones you opened
- a way past a host's Content Security Policy, or past the browser extension's permissions
- a license key that verifies without being signed

## Versions

Fixes go into the next release. Only the latest release is supported, in every part.
