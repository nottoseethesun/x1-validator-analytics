# Publish to npm

The package this repo publishes on npm's registry, the service
`npm install` takes packages from, as `x1-validator-analytics`: what it
holds, how a version of it reaches the registry, and its system test,
which runs only when asked. With no clone of the repo,
`npm install --global x1-validator-analytics` installs its commands
([Install](../README.md#install)), and `npm install x1-validator-analytics`,
in a project of your own, its modules, which
[`docs/run-programmatically.md`](run-programmatically.md) shows at work.
From version 1.1.0 on, a version is staged on npm by a workflow of the
repo, and published once the owner approves it, as crypto-price-fetchers,
the owner's repo of code his projects share, is; version 1.0.0, the
first, which held the modules alone, was published from the owner's
computer with `npm publish`. The tools and terms this doc names without
introducing them are in [`docs/glossary.md`](glossary.md).

---

## Table of Contents

- [The Package](#the-package)
  - [What It Ships](#what-it-ships)
  - [Its Dependencies](#its-dependencies)
- [The Workflow That Stages a Version](#the-workflow-that-stages-a-version)
- [The Setup on npm](#the-setup-on-npm)
- [A Release](#a-release)
- [A Version Taken Back](#a-version-taken-back)
- [The System Test](#the-system-test)

---

## The Package

The package holds what the repo gives a user, and leaves out what only
the repo's development uses, such as the tests, the settings of the lint
and the workflows, and what only a clone of an earlier version needs,
the migrate program and `tools/migration/`. That is the owner's rule of
2026-12-16: "everything that the github project offers, should be in the
npm package". It holds:

- the start file of each program of `bin/end-user/`, which `bin`, in
  `package.json`, names as a command: `x1-validator-fetch-total-earnings`,
  the script, and `x1-validator-analytics-api-keys`, the key manager of
  crypto-price-fetchers, run for this project
  ([The Commands](architecture.md#the-commands));
- the modules its `exports` name, which a program of one's own imports
  by the package's name, such as `x1-validator-analytics/rewards/epochs`
  ([The Modules](architecture.md#the-modules));
- every module of the repo's own that the start files and those modules
  import;
- `config-example.json`, the shipped defaults, which the script and the
  key manager read beside their code
  ([Configure](../README.md#configure));
- `bin/unlock-api-keys.sh`, which a terminal sources to keep the key
  store's password ([The Unlock Script](engineering.md#the-unlock-script));
- the docs, the files of `docs/`.

A user's settings and keys are no part of the package:
[The User's Files](architecture.md#the-users-files) says where they are
kept, and why. npm publishes what `npm pack` makes of the repo: an
archive of the files the package ships, with its `package.json`, which
says what the package is and what it needs. The package has no `main`,
since a program imports each module by its own name, and no `private`,
a field that makes npm refuse to publish or stage a package.

### What It Ships

`files`, in `package.json`, names what the package ships of the repo's
own, each file by its path, and `docs/` as a folder. npm adds
`package.json`, `README.md` and `LICENSE` to every package, whatever
`files` says, and never ships `.git`, `node_modules` or
`package-lock.json`. The repo's `.gitignore` does not narrow what
`files` names: a folder in `files` ships every file in it, files of the
owner's that git ignores among them. So `files` names files one by one,
and a folder only where git keeps every file in it, as it does `docs/`.

`test/package-files.test.js` holds the package to these rules, from the
files `npm pack --dry-run` lists. It fails when:

- a program of `bin/end-user/` is not a command, or its start file does
  not open with `#!/usr/bin/env node`, or git does not keep it runnable;
- the package would ship a file git does not keep, or any file but its
  commands' start files, the modules its `exports` name, the files of
  the repo's own they import, `config-example.json`,
  `bin/unlock-api-keys.sh` and the docs;
- `package.json` has a script npm runs as it installs or packs a
  package: `preinstall`, `install` and `postinstall`, which npm runs as
  it installs it, so installing it runs none of its code; or `prepare`,
  `prepack` and `postpack`, which npm runs each time it packs the repo,
  as the workflow that stages a version does, so husky's hook, which
  belongs in a working copy alone, is installed by `prelint` instead
  ([Lint](engineering.md#lint));
- a module its `exports` name no longer gives a name it gave in version
  1.0.0, which only a new major version may drop (step 1 of
  [A Release](#a-release)).

`npm pack --dry-run` lists every file the package would ship, and its
size, and publishes nothing.

### Its Dependencies

Each dependency comes from npm's registry, by a range of its versions
([npm 12](engineering.md#npm-12)). npm installs a package's
`dependencies` for whoever installs it, and its `devDependencies` only in
its own working copy, so the code the package ships imports only what
`dependencies` names, which `test/package-files.test.js` checks. No
package the package installs has an install script, so a project that
installs it allows none in `allowScripts`;
[the system test](#the-system-test) checks it with
`npm install-scripts ls`.

---

## The Workflow That Stages a Version

`.github/workflows/publish.yml` runs when the owner publishes a release
on GitHub. It stages the release's version on npm, where no one can
install it until the owner approves it. Its job, `stage-on-npm`:

1. checks out the release's commit, keeping no credentials in it
   (`persist-credentials: false`);
2. sets up Node 26, the version `NODE_VERSION` names, with npm's
   registry and no cache (`package-manager-cache: false`), so the job,
   which can stage a version, runs only packages `npm ci` downloads from
   npm's registry, and never a cache another workflow could have written;
3. installs npm 12, the major version `NPM_VERSION` names;
4. stops with an error when the release's tag is not the version
   `package.json` holds;
5. ends with success, staging nothing, when npm has published the version
   already, as `npm view` finds it; `npm view` does not find a version
   that waits staged, and the job's try to stage it again fails;
6. installs the repo's packages with `npm ci`, as CI does, and runs the
   gate, `npm run check`
   ([The Gate](engineering.md#the-gate-npm-run-check));
7. stages the version with `npm stage publish --provenance`, so npm keeps
   its provenance, a signed statement of the repository, workflow and
   commit that built it.

The workflow holds no npm token: it is given no permission by default
(`permissions: {}`), and its job asks for two, to read the repo
(`contents: read`) and to ask GitHub for the token npm's trusted
publishing takes (`id-token: write`). The job runs in the GitHub
environment named `npm`, which npm's trust in the workflow names, so a
token GitHub gives a job outside it is refused; GitHub makes the
environment the first time a job names it. The job stops at 20 minutes
(`timeout-minutes`), where the gate takes under two. Each action it uses
is named by its commit, with its release in a comment, as zizmor asks of
every workflow
([CI and Branch Protection](engineering.md#ci-and-branch-protection)).

---

## The Setup on npm

The owner sets the package up once, on his computer, logged in to npm,
after the change that adds `publish.yml` reaches `main`. npm sets a
package's trust only once the package exists, as this one has since
1.0.0. npm's account must ask for a second factor at login, which
`npm trust` and `npm stage approve` need.

1. Log in, in a browser that `npm login` opens; `npm whoami` names the
   account this computer is logged in to:

   ```bash
   npm login
   ```

2. With `npm trust`, npm's command that names the workflow npm trusts to
   stage or publish a package, let `publish.yml`, run in the environment
   `npm`, stage a version, and do nothing more; then list the trust to
   check it:

   ```bash
   npm trust github x1-validator-analytics --file publish.yml --repo nottoseethesun/x1-validator-analytics --env npm --allow-stage-publish --yes
   npm trust list x1-validator-analytics
   ```

   `--allow-stage-publish` without `--allow-publish` lets the workflow
   stage a version and never publish one, and npm keeps one trust for a
   package, so no other workflow or environment is trusted. `--yes`
   takes npm's question of whether to go on as answered.

3. On the package's page on npm's site, in its settings, under
   publishing access, choose the option that requires two-factor
   authentication and disallows tokens, which npm's documentation of
   `npm stage` calls "Require two-factor authentication and disallow
   tokens (recommended)", so no token publishes a version. Trusted
   publishing goes on working.

A command that needs the second factor opens npm's sign-in in the
browser and waits for it, so it runs in a terminal of the owner's own:
run through a program that cannot wait, such as an agent's shell, it
stops with `EOTP`. One that asks for a one-time password instead takes
it as `--otp=<code>`, which a passkey does not give.

---

## A Release

Each version from 1.1.0 on reaches npm in two halves: `publish.yml`
stages it, and the owner's approval publishes it.

1. On a branch, raise the version by semantic versioning, which npm
   follows: the third number for a fix, the second for a new export,
   option or command, and the first for a change after which an import
   or a call of a program of one's own no longer works as before.
   `npm version patch`, `minor` or `major`, with `--no-git-tag-version`,
   raises it in `package.json` and in `package-lock.json`, which keeps it
   too, and makes no commit or tag. The change reaches `main` by
   [the eight steps](engineering.md#the-eight-steps-to-main).
2. Optionally, run [the system test](#the-system-test).
3. The owner publishes a release on GitHub whose tag is that version,
   with no `v`, such as `1.1.0`, at the commit of `main` that holds it.
   With `gh`, GitHub's command line, run in a clone on `main`, brought up
   to date, which asks for the release's notes:

   ```bash
   gh release create 1.1.0 --target "$(git rev-parse HEAD)" --title 1.1.0
   ```

4. `publish.yml` stages the version, after the gate passes on the
   release's commit. The gate's audits there read the advisories known
   that day, so one published since the commit reached `main` fails the
   job, which then stages nothing. Running the job again helps only when
   the failure has passed, such as an outage of npm's registry. Otherwise
   the fix reaches `main` by the eight steps and goes out as the next
   version, by a new release, since the failed release's tag names the
   commit without the fix.
5. The owner approves it, logged in to npm, by the id `npm stage list`
   gives:

   ```bash
   npm stage list x1-validator-analytics
   npm stage approve <stage-id>
   ```

6. `npm view x1-validator-analytics version` prints the new version, and
   the package's page on npm's site shows its provenance.

The registry takes each version once: a version, once published, is
never published again, even after it is unpublished, so a fix takes a
new version.

---

## A Version Taken Back

`npm deprecate x1-validator-analytics@<version> "<why>"` marks a version
as one not to use: npm shows the message at each install of it, and
still installs it. `npm unpublish x1-validator-analytics@<version>`
deletes the version, within the limits of npm's policy on taking
versions back; its number is never used again. A fix is published as a
new version, and the faulty one deprecated. A version that waits staged
is never installed: `npm stage reject <stage-id>`, which asks for the
second factor, deletes it, and frees its number.

---

## The System Test

`test/system/lxd-package.test.js` installs the package as a person
would, on a fresh computer: a new container of LXD, launched from
Ubuntu 24.04's image, with nothing installed but what Ubuntu installs.
In it, the test copies in a release of Node of this computer's major
version, npm of the major version CI installs, and the repo's files, and
runs the gate there, after `npm ci`. Then it installs the package
`npm pack` makes in two ways:

- as the commands of the computer, by `npm install --global`, as the
  container's user, whose npm keeps what it installs with `--global` in
  `~/.npm-global`, with its folder of commands on the path. In a folder
  of the user's own, each command `bin` names answers `--help`;
  `bin/unlock-api-keys.sh`, sourced by bash from the installed package's
  folder, answers `--help`, and keeps a password, piped in, for the key
  manager, whose `check-password` names its own command; and none of
  them writes anything in the package's folder;
- in a new project, every other package from npm's registry and none
  with an install script waiting on its review, as
  `npm install-scripts ls` shows; there it runs the examples of
  [`docs/run-programmatically.md`](run-programmatically.md) that ask
  nothing outside the computer, A Window of Time and Rows, the Summary
  and the Reports, each of which must print what the doc shows.

When the registry holds the package, a second container installs the
version the registry gives as `latest`, by
`npm install x1-validator-analytics` in a new project, makes the same
checks, checks that the version installed is `latest`, runs the same
examples, and checks that each command that version's `bin` names, none
before 1.1.0, answers `--help`. The test's `after` hooks delete each
container. A run stopped by hand, as by Ctrl-C, never reaches them, and
leaves its container, which `lxc list` shows, named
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
