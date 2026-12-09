# Contribute

kilerstack is young, and help is welcome: bug reports, compatibility gaps, docs and code.

## Ways to help

- **Try it with your app** and report what breaks. A failing `supabase-js` call is the most useful bug report.
- **Pick an issue** labelled [`good first issue`](https://github.com/kilerstack/kilerstack/labels/good%20first%20issue)
  or [`help wanted`](https://github.com/kilerstack/kilerstack/labels/help%20wanted).
- **Improve these docs.** Every page has an "Edit this page on GitHub" link at the bottom.
- **Ask and discuss** in [GitHub Discussions](https://github.com/kilerstack/kilerstack/discussions).

## Start coding

1. Read [CONTRIBUTING.md](https://github.com/kilerstack/kilerstack/blob/main/CONTRIBUTING.md): setup, checks, pull request rules.
2. Read the [developer guide](https://github.com/kilerstack/kilerstack/blob/main/docs/dev.md): package layout,
   instance and port rules, the panel module pattern.
3. Run `gofmt -l .`, `go vet ./...` and `go test ./...`. CI runs them on every pull request.
4. For behaviour changes, add an end-to-end test in `e2e/` with the real `supabase-js`.

## Security

Found a vulnerability? Do not open a public issue. Report it privately:
[Security > Report a vulnerability](https://github.com/kilerstack/kilerstack/security/advisories/new).

## Code of conduct

We follow the [Contributor Covenant 2.1](https://github.com/kilerstack/kilerstack/blob/main/CODE_OF_CONDUCT.md).
