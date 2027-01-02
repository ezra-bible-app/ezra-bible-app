# Contributing to Ezra Bible App

Thank you for your interest in contributing to Ezra Bible App. Contributions include bug reports, feature discussions, pull requests, and translations.

- **Bug reports:** Include your operating system or platform, steps to reproduce the issue, and a screenshot when useful.
- **Enhancements:** Start a discussion before opening an issue so user needs and requirements can be clarified.
- **Code contributions:** Submit a pull request. Contributions are reviewed for quality and style before they are merged.
- **Translations:** Add the locale, preserve product and SWORD-related names, and submit a pull request for review.
- **Development:** Recompile Pug templates after editing them, and run the relevant unit or acceptance tests. Android production builds use Browserify and have additional constraints.

Use Node.js 24.24.0 for development, as pinned in `.nvmrc` and used by most CI
jobs. The 32-bit Windows package job and Ubuntu 24 screenshot job use Node.js
22.22.2 because the native dependency build currently fails with Node 24 in
those environments.

To create a fresh database from migrations and the original Bible books seed,
run `npm run create-db -- /path/to/new/ezra.sqlite`. The target file must not
already exist. If creation fails after the file is created, it may be incomplete.
This command does not modify the bundled database or an existing user database.

`sanitize-html` is pinned to 2.17.5 because later releases use an ESM-only
`htmlparser2` that Browserify cannot bundle and require Node.js 22.12 or later.
This temporary pin has known security advisories, including advisories against
its parser dependencies. The reported sanitizer XSS cases require options
outside the current app allowlists; do not broaden those allowlists without
reviewing the advisories. Revisit the pin when the Cordova bundler and
supported Node.js versions can use a patched release; verify `npm run bundle`
and the sanitizer tests before upgrading.

For local Strong's installation testing, close the app and run `npm run uninstall-strongs` to remove the Strong's Greek and Hebrew module files and configuration from `~/.sword`. This does not remove modules installed elsewhere.

See the [Contributing to Ezra Bible App wiki page](https://github.com/ezra-bible-app/ezra-bible-app/wiki/Contributing-to-Ezra-Bible-App) for the full contribution guidelines, translation workflow, development hints, and testing instructions.
