# Publish to npm

How the owner publishes the package x1-validator-analytics to the npm
registry, so that a program of one's own installs its modules with
`npm install x1-validator-analytics`
([`docs/run-programmatically.md`](run-programmatically.md) shows their
use). The script itself runs from a clone of the repo
([Run](../README.md#run)), so the package holds only modules: those the
`exports` of `package.json` name, with every module of the repo they
import, as its `files` lists them, and the files npm puts in every
package, `package.json`, `README.md` and `LICENSE`.
`test/package-files.test.js` holds the package to that list: it fails
when a module an export needs is left out, or another file is put in.
It also fails when a module the `exports` name no longer gives a name it
gave in version 1.0.0, the first published, which only a new major
version may drop (step 1 of [A Release](#a-release)).
The tools and terms this doc names without introducing them are in
[`docs/glossary.md`](glossary.md).

---

## Table of Contents

- [A Release](#a-release)
- [The System Test](#the-system-test)

---

## A Release

A release is made from `main`, once the change it carries, with its
raised version, has reached `main` by
[the eight steps](engineering.md#the-eight-steps-to-main):

1. On the change's branch, before its eight steps, raise the version by
   semantic versioning, which npm follows: the third number for a fix,
   the second for a new export or option, and the first for a change
   after which an import or a call of a program of one's own no longer
   works as before. `npm version patch`, `minor` or `major`, with
   `--no-git-tag-version`, raises it in `package.json` and in
   `package-lock.json`, which keeps it too, and makes no commit or tag.
2. On `main`, brought here, with no change made to it here, since npm
   packs the files as they are on disk, not as git keeps them, run the
   gate, `npm run check`.
3. Optionally, run [the system test](#the-system-test).
4. `npm publish --dry-run` lists the files the package will hold, and
   its version, without publishing it.
5. `npm whoami` names the npm account this computer is logged in to;
   with none, `npm login` logs in. `npm publish` publishes the package.
   When the account has two-factor authentication on, it asks for the
   second factor: by a link to open in a browser when the registry gives
   one, or else for a one-time password typed in the terminal; run
   without a terminal, it fails rather than ask.
6. `npm view x1-validator-analytics version` gives the version the
   registry now holds.

The registry takes each version once: a version, once published, is
never published again, even after it is unpublished, so a fix takes a
new version.

---

## The System Test

`test/system/lxd-package.test.js` installs the package as a person
would, on a fresh computer: a new container of LXD, launched from
Ubuntu 24.04's image, with nothing installed but what Ubuntu installs.
In it, the test copies in a release of Node of this computer's major
version, npm of the major version CI installs, and the repo's files;
runs the gate there, after `npm ci`; installs the package `npm pack`
makes in a new project, every other package from npm's registry and
none with an install script waiting on its review, as
`npm install-scripts ls` shows; and
runs there the examples of
[`docs/run-programmatically.md`](run-programmatically.md) that ask
nothing outside the computer, A Window of Time and Rows, the Summary and
the Reports, each of which must print what the doc shows. When the
registry holds the package, a second container installs the version the
registry gives as `latest`, by `npm install x1-validator-analytics` in a
new project, makes the same checks, checks that the version installed
is `latest`, and runs the same examples. The test's `after` hooks delete
each container. A run stopped by hand, as by Ctrl-C, never reaches them,
and leaves its container, which `lxc list` shows, named
`x1-validator-analytics-test-` or `x1-validator-analytics-registry-test-`
and the number of the test's process; `lxc delete --force <name>`
deletes it. The steps are crypto-price-fetchers'
(`crypto-price-fetchers/lib/lxd-system-test`).

It runs only when the owner asks for it by name, never in
`npm run check` or in CI:

```bash
npm run test:system
```

It asks services outside the computer: Ubuntu's server of images, and
its archive of packages, from which apt, Ubuntu's package manager,
installs libatomic1, a library Node 26's build for Linux needs, in each
container; nodejs.org, for its list of releases of Node each time a
container is set up, and for the release itself unless nvm has
downloaded it; npm's registry; and GitHub, from which the gate downloads
actionlint and zizmor. A step may run for up to 40 minutes, the limit of
the gate's, past the minute every other test has
([Tests](engineering.md#tests)). It needs Linux with LXD installed and
set up, by `lxd init`, which makes the storage and the network its
containers take, and a user LXD lets run containers, such as one in the
group `lxd`. Where `lxc info`, LXD's command line, fails, the test
prints why it cannot run one, and is skipped. The repo's files it copies are
those git sees: every file git keeps, and every new one git does not
ignore, so a file of the owner's that git does not ignore goes into the
container too, until the container is deleted.
