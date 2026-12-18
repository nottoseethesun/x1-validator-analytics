# x1-validator-analytics — Engineering Reference

The files the script reads and writes, the gates every change passes, the
tests, and CI: the same gates, run on each pull request and each push to `main` by GitHub Actions, the
service of GitHub, the website that hosts the repo. For how the script works, see
[`docs/architecture.md`](architecture.md); for how it decides each
reward's price, see
[`docs/price-determination-rules.md`](price-determination-rules.md); for
every command, those the repo's `package.json` gives npm, the package manager of Node, the program
that runs JavaScript outside a browser, to run and those run with `node`
or `source`, see [`docs/project-commands.md`](project-commands.md).

The repo follows the coding standards of LP Ranger, the owner's bot that
manages his 9mm V3 liquidity positions: its `CLAUDE.md` and
`docs/claude/`, in
[nottoseethesun/lp-ranger](https://github.com/nottoseethesun/lp-ranger).

---

## Table of Contents

- [Quick Start](#quick-start)
- [Files on Disk](#files-on-disk)
- [The Unlock Script](#the-unlock-script)
  - [Usage](#usage)
  - [In zsh, by Hand](#in-zsh-by-hand)
- [The Gate: `npm run check`](#the-gate-npm-run-check)
- [Lint](#lint)
- [Tests](#tests)
  - [Test Files](#test-files)
  - [Test Helpers](#test-helpers)
- [Security Audits](#security-audits)
- [Dead Code Detection](#dead-code-detection)
- [npm 12](#npm-12)
- [CI and Branch Protection](#ci-and-branch-protection)
  - [The Eight Steps to `main`](#the-eight-steps-to-main)
- [Known Bugs](#known-bugs)

---

## Quick Start

The repo supports two major versions of Node: the newest LTS (long-term
support) version, today 26, and the version two majors before it, today
24. Every tool, every test and every npm command runs on both, and CI runs
the gate on each (below).

A working copy needs npm 12, which runs on Node 24 from 24.15 and on
Node 26 ([npm 12](#npm-12)), and the repo's packages. From the repo's top
folder:

```bash
npm install --global npm@12   # npm 12, over the npm Node comes with, once
npm ci
npm run check
```

`npm ci` installs crypto-price-fetchers, the owner's repo of code his
projects share, too, from npm, at the version `package-lock.json` keeps:
no other step installs it
([crypto-price-fetchers](architecture.md#crypto-price-fetchers) says how
a newer one is taken).

---

## Files on Disk

The script and its tests read and write these files. Git, the version-control program that keeps the repo's history, keeps
only the
shipped defaults, `config-example.json`; the owner's `config.json`, the keys and the reports stay on the owner's computer.
The owner's `config.json` and `api-keys.json` are in the folder of the
user's own files, `~/.config/x1-validator-analytics/`, outside the repo
([The User's Files](architecture.md#the-users-files)); git still ignores
each at the repo's top, where a clone of an earlier version kept it,
and a test holds the `.gitignore` to that
([Files Left in a Clone](architecture.md#files-left-in-a-clone)).

| File | In git | What it holds |
| ---- | ------ | ------------- |
| `config.json` | no | The script's settings, over the shipped defaults in `config-example.json`, and the services whose keys the programs send, under `apiKeys`: none today. Checked against its JSON Schema, `SETTINGS_SCHEMA` in `settings/configLoader.js`, before the script takes a setting. |
| `config-example.json` | yes | What `config.json` holds, as the example of its settings, and the script's shipped defaults: every setting it reads. |
| `api-keys.json` | no | Api keys, encrypted with the owner's password, should a service that takes one be added. |
| `output/` | its `.gitignore` alone | The reports a run in the clone writes there, as the examples do: the file `--output` names, and, beside it, the summary and, with `--json`, the JSON files ([A Run](architecture.md#a-run)), and any file in a folder in it, such as `output/csv/` and `output/json/`, where a clone of an earlier version wrote its reports. |
| Any CSV file | no | Rows of data, such as a report, wherever it is in the repo, including a file `--output` names outside `output/`. Git ignores every file whose name ends in `.csv`, whatever the case of its letters, since a CSV file may hold the owner's data and the repo is public. A JSON report outside `output/` is no CSV file, so git sees it. |

A folder git keeps by its `.gitignore` alone holds the owner's own data.
Its `.gitignore` ignores everything in it, at any depth, but itself,
which keeps the folder in the repo, and the repo's top `.gitignore`
names none of it: npm reads a folder's own `.gitignore`, though not the
repo's top one, for the files of a folder `package.json`'s `files`
names, so none of the owner's files could ship, were `output/` named
there. The format check and the secret scan pass over the folder.

---

## The Unlock Script

The key store of crypto-price-fetchers keeps a project's api keys in
`api-keys.json`, in the folder of the user's own files
([The User's Files](architecture.md#the-users-files)), encrypted with one
password, and its key manager,
`bin/end-user/manage-api-keys.js`, which `npm run api-keys` runs, or,
installed from npm, the command `x1-validator-analytics-api-keys`, saves
and lists them.
`bin/unlock-api-keys.sh` asks for the key store's password once, showing
nothing of what is typed, checks that it opens the keys saved, and keeps
it for the terminal in `API_KEYS_PASSWORD`, so a program opens its keys
without asking; the script sends no key today. It runs in bash or zsh,
the default shell of macOS, and with `source`, since a script run as a
program cannot set anything in the terminal that started it; no program
runs it. It is a copy of crypto-price-fetchers' script, which
`test/api-keys.test.js` holds it to, so a change to it is made there. It
finds the repo's top folder as the one above its own, and runs the key
manager there, at `bin/end-user/manage-api-keys.js`. From the repo's top
folder:

```bash
source ./bin/unlock-api-keys.sh
```

### Usage

From any other folder, by the script's path:

```bash
source /path/to/x1-validator-analytics/bin/unlock-api-keys.sh
```

Installed from npm, the package holds the script, which is no command,
since a command runs as a program of its own: the terminal sources it by
its path in the package's folder, which `npm root --global` gives the
folder of, and it runs the package's key manager beside it:

```bash
source "$(npm root --global)/x1-validator-analytics/bin/unlock-api-keys.sh"
```

Its help, which asks nothing and keeps no password:

```bash
source ./bin/unlock-api-keys.sh --help
```

Closing the terminal forgets the password, as does
`unset API_KEYS_PASSWORD`.

### In zsh, by Hand

The script finds the repo's folder by a different line in bash and in
zsh. crypto-price-fetchers' tests source its copy in bash, and, run by
hand, in zsh ([In zsh, by Hand](https://github.com/nottoseethesun/crypto-price-fetchers/blob/main/docs/engineering.md#in-zsh-by-hand), in its
`docs/engineering.md`, says how), in the same place beside its key
manager as here; the tests here run only the script's help, in bash: the
automated tests rely on Node and on programs every computer they run on
has, bash, git and the programs a shell script calls, such as cat,
and zsh is not on every such computer (Debian and Ubuntu, for example, do
not install it), so, by the owner's rule, its steps are run by hand. To
check this copy in zsh, on a computer with zsh, such as a Mac, start zsh,
and from the repo's top folder:

1. Run `source ./bin/unlock-api-keys.sh --help`. It prints its help, and
   asks nothing.
2. Run `zsh ./bin/unlock-api-keys.sh`, which runs it as a program. It
   says "Run it with source, so it can keep the password in this
   terminal:", and `echo $?` prints 1.
3. Run `cd ~`, then source the script by its whole path, as
   `source /path/to/x1-validator-analytics/bin/unlock-api-keys.sh`. Its
   question names the folder the repo is in, as "Password for the api
   keys of x1-validator-analytics:", which shows that zsh's line found
   the folder. Press Enter alone: it says "No password was typed, so none
   is kept.", and `echo $?` prints 1.
4. Source it again, and type any password, which shows nothing typed. No
   key is saved here, since the script sends none today, so any password
   is kept: it says that no key is saved, then "API_KEYS_PASSWORD is set
   for this terminal.", and `echo $?` prints 0. Run
   `unset API_KEYS_PASSWORD` to forget it.

---

## The Gate: `npm run check`

`npm run check` runs every gate, in order, and stops at the first that
fails: the lint, the tests with coverage, then the five security audits. It
must pass before every commit and push, and CI runs it on Node 26, the
newest LTS (long-term support) version, and on Node 24, the oldest the repo
supports.

---

## Lint

The lint checks each file's form before any test runs: the rules the code
follows, its formatting, the workflows, and files nothing uses.
`npm run lint` runs six tools: four npm packages, and actionlint and
zizmor, programs their authors publish for each system, which the
table's fourth and fifth rows explain:

| Tool | Configured in | What it does, and what it holds the repo to |
| ---- | ------------- | ------------------------------------------- |
| ESLint | `eslint.config.js` | Checks JavaScript against rules: LP Ranger's, with no warning allowed: cyclomatic complexity ≤ 17, ≤ 500 lines of code a file (blank lines and comments not counted), lines ≤ 80 characters but strings, template literals, regular expressions, urls and comments, `===`, no unused name, no `var`, `const` where nothing is reassigned, no `Math.random`, no comment that tells Prettier, the formatter in the row below, to skip code, and every import resolved. And `no-or-default`, crypto-price-fetchers' rule against `a \|\| b` whose value is kept, as a default is, when `b` is no boolean: `\|\|` takes its fallback for every falsy value, so a default is written with `??` or an explicit check. |
| markdownlint | `.markdownlint-cli2.jsonc` | Checks the form of Markdown files, with LP Ranger's settings, over every Markdown file. |
| Prettier | `.prettierrc`, `.prettierignore` | Formats code; in check mode, it fails when its formatting would change any JavaScript, JSON or YAML file. |
| actionlint | crypto-price-fetchers' `actionlint/release.js` | Checks the GitHub Actions workflow files, in `.github/workflows/`, for mistakes in their syntax, their expressions and the shell scripts their steps run. The lint runs the official release of actionlint, rhysd's program, through `run-actionlint`, a bin of crypto-price-fetchers: the first run downloads the archive for its system, refuses it unless its SHA-256 is the one crypto-price-fetchers pins, and keeps the program in `node_modules/.cache/actionlint/`, which later runs use. |
| zizmor | crypto-price-fetchers' `zizmor/release.js` | Checks the GitHub Actions workflows, and any action the repo defines, for security problems, and fails on a finding of high severity, such as an action named by a tag, which its owner can move to other code, rather than by a commit. The lint runs the official release of zizmor, zizmorcore's program, through `run-zizmor`, a bin of crypto-price-fetchers, on the repo's top folder with `--min-severity high`: the first run downloads the archive for its system, refuses it unless its SHA-256 is the one crypto-price-fetchers pins, and keeps the program in `node_modules/.cache/zizmor/`, which later runs use. zizmor runs with `--offline`, so it asks GitHub nothing. |
| knip | `knip.json` | Finds files outside `test/` that nothing imports or runs, and fails on any. See [Dead Code Detection](#dead-code-detection). |

husky, a package that runs scripts at git's hooks, runs `npm run lint`
before each commit (`.husky/pre-commit`); this repo's `prelint` script
installs the hook when `npm run lint`, or `npm run check`, first runs. A
`prepare` script, which would install it at `npm install`, is left out:
npm 12, installing the package from the archive `npm pack` makes, lists
it as an install script waiting on review. `npm run format` or `npm run lint:fix`
fixes formatting. No rule is ever switched off in a file, no file is left
out of the lint, and a file over 500 lines is split, not excused.

---

## Tests

The tests are in `test/`, on Node's test runner, and ask nothing outside
the computer: the script runs against a stand-in X1 endpoint and a
stand-in GeckoTerminal, the service it takes prices from, which it asks
through crypto-price-fetchers' client, both served on this computer, in a
temp folder of its own that is removed afterwards, so nothing is written
into the repo. From the repo's top folder, after `npm ci`, `npm test`
runs them all, and `node --test --test-timeout=60000 test/xnt-price.test.js`
one file; `npm run test:coverage` fails below 80% of lines covered, and
`npm run check` runs it after the lint and before the security audits,
as CI does. Code written to check something goes into the tests, so it
is kept and run again rather than written again. The one test outside
`test/*.test.js`, the system test in `test/system/`, installs the package
in a fresh container and asks services outside the computer, so it runs
only when the owner asks for it, by `npm run test:system`, never in the
gate or CI ([The System Test](publish-to-npm.md#the-system-test)).

`npm test` and `npm run test:coverage` pass `--test-timeout=60000` to
Node's test runner, so a test or hook still running after a minute fails,
by name, and the rest of its file runs: on Node 24 and 26, a test whose
promise never settles would otherwise keep its file running until the
run is stopped. The limit is per test, a minute, as in LP Ranger; the
slowest test today takes up to about 5 seconds, on a computer and
on CI. It cannot end a test that
waits for a child process synchronously, as `spawnSync` does, which holds
its file's thread, nor a test file that leaves a timer running, whose
process never exits: [CI and Branch Protection](#ci-and-branch-protection)
says how CI ends those, and a run on a computer waits until it is
stopped. `--test-force-exit`, which would end such a file, is left out,
since it would hide the timer left running.

### Test Files

Five test files run the whole script, `x1-validator-fetch-total-earnings.test.js`, `hour-not-over.test.js`, `refused-settings.test.js`, `run-output.test.js` and `time-window-run.test.js`; each of the others tests one part of it.

| File | What it checks |
| --- | --- |
| `x1-validator-fetch-total-earnings.test.js` | The real script, run in a child process: one row per reward, oldest first, amounts and the XNT running total exact to nine decimal places, each price the close of its own hour's candle in the pool's own rate, values and the USD running total, a reward before GeckoTerminal's first candle left unpriced, with a warning, the failures of epochs 0 to 15 counted as expected, the json export, its summary's date range under `dateRange`, a run with no prices when GeckoTerminal refuses, a verbose run, which prints each epoch's raw answer and the current epoch's first slot, and still finds every reward, an account that began at epoch 20, whose epochs with no reward are counted apart from its failed query, whose share of expected epochs with a reward counts from its first reward, and whose json export names that first reward's epoch, an endpoint that does not answer and one that stops in the middle of its answer, each given up on after `requestTimeoutSeconds`, a block time asked again twice, 2 seconds apart, the run going on when the third request answers, and a chain that gives no block time for a reward in three requests, which stops the run with exit code 1, naming the epoch |
| `hour-not-over.test.js` | The real script, run in a child process against a stand-in chain whose present is two hours ahead of the computer's clock, so its newest reward falls in an hour not over while the script runs: that reward left with empty price and value cells, counted among the rewards without a price, and warned of apart, as a reward a run once the hour is over prices, the other rewards priced, and exit code 0 |
| `refused-settings.test.js` | The real script, given an option or a `config.json` it refuses: a wrong public key or url, or an empty `--output`, refused, naming its option; a `config.json` that is not JSON, named by its path in the folder of the user's own files, a time limit that is no whole number of seconds from 1 to 2147483, an `epochs` that is no whole number above 0, and a key no setting has, and a `timeZone` that is an abbreviation, refused with every problem listed, and an `outputFile`, which version 1.0.0 read, refused, naming it; each with exit code 1, before the chain is asked; and, from a copy of the script with a `config-example.json` of the test's own, `--help` answered with exit code 0, its defaults the copy's shipped ones, when `config.json` is refused, and every run, `--help` among them, stopped with exit code 1, naming the setting, when `config-example.json` leaves one out |
| `run-output.test.js` | The real script, run in a child process: a run whose output's reader stops reading after the first line, as `head -1` does, ending with exit code 1 and no file written; the summary, and with `--json` the JSON files, written beside `--output`, each named from it, and the lines that name them; and, each refused before the chain is asked anything, a run with no `--output`, an `--output` whose folder does not exist or takes no new file, or that is a folder, a link that leads nowhere or a file that cannot be written over, a file beside it that is a folder, for each of the three, or a link that leads nowhere, and an `--output` that ends in `.json`, in any letter case, with `--json`, which a run without `--json` takes, a folder that takes no new file shown with `/proc` where there is one; the progress bar counting out of the epochs there are when `--epochs` asks for more; and `--no-verbose` turning off a `verbose` that `config.json` sets |
| `time-window-run.test.js` | The real script, run in a child process, reading the rewards of a window of time ([The Window](architecture.md#the-window)): the rewards whose blocks became final in a window in UTC kept, the one made at its first second among them, and the one made at its last second, final only after it, left out, with a note; a reward made a second before its start and final within it kept, dated when it became final, with a note, and one final before its start, or made after its end, dropped; every request asking for final blocks; the epochs in it counted, those with no reward or a failed query among them, and not the one whose reward became final after it; a reward made in the hour before the one in which it became final, dated and priced by that later hour; only the window's epochs and the one before them asked, the progress bar counting out of them; the window named in the console, the analytics CSV and both JSON files; days read on this computer's clock, from `TZ`, on `config.json`'s `timeZone`, named in any case, a space around it dropped, over it, and on `--tz` over both; a window after the last epoch completed, with no reward and exit code 0; a run with `--epochs` asking no epoch's end; an epoch whose next one's first slot was skipped, ended at the first block after it; a chain with no block yet in the epoch after the last one completed, which stops, naming the epoch, a run whose window needs that epoch's end, with `--to` or a `--from` after the end of epoch 16, and not one whose `--from` comes no later, that end itself among them; X1's early epochs, whose ends are out of order, each placed by its own time, and a chain younger than 16 epochs; and, each with exit code 1 before the chain is asked, a day the calendar does not have, a zone's abbreviation, `--from` after `--to`, a time typed after its date without quotes, an argument no option takes, `--from` or `--to` with `--epochs`, typed or set in `config.json`, and a window when Node cannot read this computer's zone and none is named |
| `config-loader.test.js` | The settings (`settings/configLoader.js`): the committed `config-example.json` read as the shipped defaults, its GeckoTerminal address held to crypto-price-fetchers' client's, and shipped defaults that leave a setting out refused; `config-example.json`, read as a `config.json`, held to the schema, each setting laid over its shipped default, the shipped defaults, with a notice naming the file, without a `config.json`, the user's `config.json` read from the folder of the user's own files that `XDG_CONFIG_HOME` names, and a key no setting has and values of the wrong kind refused, listing every problem, a time limit Node's timers cannot keep among them; the public keys of `settings/public-key.js`; and `config-example.json` holding only settings a program reads |
| `xnt-price.test.js` | The candles asked of crypto-price-fetchers' GeckoTerminal client, in the pool's own rate of XNT, from a day before the earliest time, a thousand hours at a time, its refusals and the waits after a 429, the check of the pool's pair, each time's price from the close of its candle, a time in the hour not yet over given no price and counted, as is one whose hour ends while the candles are asked, and a time up to about 220 days old priced from the page asked at the edge of the public api's 180 days |
| `time-window.test.js` | The time zones `--tz` and `timeZone` take, by crypto-price-fetchers' `canonicalTimeZone`, which `settings/time-zone.js` gives as its own: a zone named in full, in any case, and UTC, a name the time zone database keeps as another's named as Node lists it, or UTC, a space around a name dropped, and an abbreviation, a name with no slash but UTC, an unknown name and no name refused; this computer's zone, as `TZ` sets it; the kinds of value of a zone and their format, as version 1.0.0 exported them; and the window (`settings/time-window.js`): the forms `--from` and `--to` take, a year of days in UTC and on Chicago's clock, a time in summer, a time the clock skips as it springs forward, one it shows twice as it falls back, Cairo's skipped midnight and doubled hour, Lord Howe Island's half hour shown twice, a year before 100, an end left out, a window whose `--from` comes after its `--to`, or of times the clock skips, refused, as are, when a program of one's own calls `timeWindow`, an end that is no date and time or day the calendar has and a zone not as `canonicalTimeZone` gives it; a window `timeWindow` gives told from any other value (`isTimeWindow`); the moments in a window, a copy of one taken, and any other value refused; and the words that name it, which refuse a window `timeWindow` did not give, and a count of epochs neither null nor, with no window, a whole number above 0 |
| `finality.test.js` | `rewards/finality.js`, against a stand-in connection that answers from memory: the roots that votes name, and a failed transaction's vote, a vote with no root and another program's instruction left out; the newest root that validators holding more than two thirds of the stake have reached, weighed by stake, more than two thirds asked, each validator counted once, by its newest root, and the whole stake counted, the validators that did not vote among it; the newest block made by a moment and the slots final as of it, each block and the stakes asked once, a moment in the current epoch, and one no final block has passed yet, taken as not yet come; a block's parents read when its votes hold no more than two thirds of the stake; when a slot became final, a second, longer read when the first finalizes none; and the stops, naming the block or the slot, when the chain cannot tell |
| `epochs.test.js` | The reading `readEpochRewards` is asked for (`rewards/epochs.js`): a `log` other than `"steps"`, `"progress"` or `"none"`, a `window` that is neither null nor one `timeWindow` gives, such as the ends `timeWindow` takes, and a `maxEpochs` that is neither null nor, with no window, a whole number above 0, each refused with a TypeError that names it, before the chain is asked anything |
| `xnt-amount.test.js` | Writing lamports as XNT with all nine decimal places |
| `rewards.test.js` | The report's rows, the epochs counted by outcome, the summary, which names the epochs the run read, and the analytics metrics, the window second |
| `csv-writer.test.js` | The rewards CSV and the analytics CSV, each starting with a UTF-8 BOM and ending with one newline, after its last row, and the labels of the reward dates and their range |
| `run-programmatically.test.js` | The examples of [`docs/run-programmatically.md`](run-programmatically.md), which the README's Run Programmatically links: the install, then one block of JavaScript for each use, which imports only the subpaths the package's `exports` names, and only names those modules export; each subpath of `exports` imported by the package's name; and each example run as pasted, in a temp folder whose `node_modules` holds the package as a link to the repo: the window of time and the reports, which ask nothing, each printing what the doc shows, the reports' files written at the paths given, and the rewards, from the stand-in X1 endpoint, printing only the example's own lines |
| `package-files.test.js` | The npm package: each program of `bin/end-user/` a command of `package.json`'s `bin`, its start file opening with `#!/usr/bin/env node` and kept runnable by git; no script npm runs as it installs or packs it; the files it ships, as `npm pack --dry-run` lists them, each kept by git: the commands' start files, the modules its `exports` name, every module of the repo's own they import, `config-example.json`, `bin/unlock-api-keys.sh`, the docs, and `package.json`, `README.md` and `LICENSE`, with no other; no package imported by the code it ships that its `dependencies` leave out; and each module its `exports` name, imported by the package's name, giving every name it gave in version 1.0.0 ([The Package](publish-to-npm.md#the-package)) |
| `report-files.test.js` | The files a run writes beside `--output` (`reports/report-files.js`): the summary, the full JSON and the summary as JSON, each in `--output`'s folder, named from its name without its last extension, a name without one, a name alone, a path from a folder above and a full path among them; and the full JSON falling on `--output` only for one that ends in `.json` |
| `system/lxd-package.test.js` | Run only by `npm run test:system`, never in the gate: in a fresh Ubuntu container of LXD, the gate passing in a copy of the repo; the package `npm pack` makes installed by `npm install --global`, each command answering `--help`, the unlock script it installs keeping a password for the key manager, and none writing in the package's folder; and the package installed in a new project, every other package from npm's registry and none with an install script waiting on its review, where the examples of [`docs/run-programmatically.md`](run-programmatically.md) that ask nothing outside run and print what the doc shows; and, once npm's registry holds the package, the same examples from the version it gives as `latest`, in a second container, with each command that version gives answering `--help` ([The System Test](publish-to-npm.md#the-system-test)) |
| `api-keys.test.js` | The keys `config-example.json` lists, none today, read with no `config.json` of the owner's, the key manager, which saves and lists the api keys, run with the folder of the user's own files in a temp folder `XDG_CONFIG_HOME` names, where it makes nothing, and the copy of crypto-price-fetchers' `bin/unlock-api-keys.sh`, the script that keeps the password for a terminal ([The Unlock Script](#the-unlock-script)) |
| `command-line-help.test.js` | Every command line's help, `--help` and `-h`, and its help into a pipe closed before it is written, which must end with exit code 0 and nothing on stderr: the script's, the key manager's, the migrate program's, `bin/unlock-api-keys.sh`'s, run with bash, and those of the bins of crypto-price-fetchers the npm targets run, `run-actionlint` and `run-zizmor`, each with its options, examples and exit codes, by crypto-price-fetchers' checks (`crypto-price-fetchers/lib/command-line-help`), each run with none of the owner's files (`noOwnSettings`, [Test Helpers](#test-helpers)); that its list holds every command line the repo runs, every bin of crypto-price-fetchers among them; and that the help of each command `package.json`'s `bin` gives, run from the clone, names that command in place of the clone's form |
| `repo-checks.test.js` | The repo's tracked files, by crypto-price-fetchers' checks (`crypto-price-fetchers/lib/repo-checks`): every EVM address in EIP-55's form, every npm target named in `docs/project-commands.md`, every test file and helper named in `docs/engineering.md` or in `CLAUDE.md`, every link in a doc pointing at a file, folder or heading the repo keeps, and every path in a code span that starts at the doc's own folder, at a file or folder it keeps, no committed `config.json`, and a `config-example.json` beside the one the `.gitignore` names; and that git ignores the owner's files in `output/`, at any depth, a JSON report among them, by `output/`'s own `.gitignore` and not the repo's top one (`ignoredBy`), but that `.gitignore`, and every CSV file wherever it is in the repo |
| `own-folder.test.js` | The folder of the user's own files (`settings/own-folder.js`): `x1-validator-analytics` in the folder `XDG_CONFIG_HOME` names, or in `~/.config` when it names none or a relative path, and the user's `config.json` at its top, each read from an environment the test gives |
| `files-left-in-clone.test.js` | The files of a user's that a clone kept at its top (`tools/migration/clone-files.js`), each ignored by git there; the migrate program's help, naming each file and the folder it moves them to; and the stop of the script, with `config.json` at the clone's top, and of the key manager, with either file there, each with exit code 1, naming the file and the migrate program, and each answering `--help` all the same ([Files Left in a Clone](architecture.md#files-left-in-a-clone)) |
| `dependencies.test.js` | crypto-price-fetchers installed from npm by a caret range of its versions from 2.6.1, the lockfile installing a version the range takes; every dependency in `package.json`, and every package the lockfile holds, from npm's registry, none from git or a url; and no package with an install script, and no `allowScripts` |

### Test Helpers

- `test/helpers/stand-in-x1.js` serves a stand-in X1 json-rpc endpoint: a chain
  at a time and epoch the test names, of 216,000 slots an epoch, as its
  epoch schedule says (`getEpochSchedule`), paying the same reward every
  epoch, at the first block of the next epoch,
  with the account's credits for the last five epochs, as `getVoteAccounts`
  gives them, the blocks from a slot (`getBlocksWithLimit`), the newest
  slot (`getSlot`), and each block with its votes (`getBlock`): those of
  two validators, the test's vote account, with a quarter of the stake,
  naming a root 8 slots back, and another, with the rest, naming one
  `finalityLag` slots back, 32 unless the test says otherwise, which
  decides the slots final as of the block; and a failed vote of the
  other's, naming the block itself, which a reading leaves out. When the
  test says so, it skips the first slots of an epoch, whose block times
  it then answers with an error, as X1's endpoint does for a skipped slot;
  moves the times of an epoch's blocks, as X1's rollback left the times of
  its early epochs out of order; answers with no reward for some
  epochs, as X1's endpoint does for an epoch before an account began or one
  it missed; fails the query of others, as X1's does for epoch 15, after
  its chain was rolled back early in its life; fails the first
  `getBlockTime` requests, as many as the test says, counting every one it
  takes; answers nothing at all; or answers each request with its headers
  and the start of a body, and sends no more, as an endpoint whose
  connection hangs does (`stopsInBody`). It counts every request it
  answers, of any method, and those of each method (`asks`), and records
  the commitment each request names, or `finalized`, json-rpc's default,
  which @solana/web3.js leaves out, for one that names none
  (`commitments`). `rewardSlot` and `rewardSeconds`
  give the slot and the time of an epoch's reward, which is its end, and
  `finalSeconds` the time a slot became final.
- `test/helpers/stand-in-gecko-terminal.js` answers for a pool's hourly candles
  as GeckoTerminal does, as a fetch or served on a local port. Each candle
  closes at the test's price, with an open, a high and a low apart from it,
  so a test tells the close from the rest. Asked in USD, it gives one fixed
  price at every hour, as GeckoTerminal does for X1. It can refuse with 401
  a before-time older than one it is given, as the public api refuses one
  older than 180 days.
- `test/helpers/run-script.js` runs the script against both stand-ins, in a
  temp folder, with the user's `config.json`, which the test writes, as
  settings or as text that need not be JSON, in a folder of the test's
  own inside it, which `XDG_CONFIG_HOME` names (`ownSettingsIn`, below),
  with `--output rewards.csv`, a file in that temp folder, unless the
  test names another or none, and the folders and links the test names
  made there, and reads the files it wrote: the main CSV and each file
  beside it, at the paths `reportFiles` names; the test may add
  environment variables, such as
  `TZ`, which sets this computer's time zone as Node reads it.
  `runScriptCopy` runs a copy of the script, its code
  and `package.json` in a temp folder with a link to the repo's
  `node_modules`, with a `config-example.json` and a user's `config.json`
  the test gives, since the script reads the shipped defaults at its own
  repo's top. `startStandIns` starts both stand-ins, the chain
  paying 1.234567891 XNT an epoch, at 12:00 UTC on 2026-11-10 unless the
  test gives another time, and GeckoTerminal with the market the test
  makes from the chain, such as candles at its reward times, made with
  `hourOf` and `flatCandles`. The five test files that run the whole
  script start their stand-ins with it, save the test of a `config.json`
  that is not JSON, whose run asks no GeckoTerminal, so it starts the
  stand-in chain alone (`startStandInX1`), as `run-programmatically.test.js`
  does for the example of the rewards.
- `test/helpers/own-settings.js` gives the environment that hands a
  program a test starts none of the owner's files
  ([The User's Files](architecture.md#the-users-files)): `noOwnSettings`,
  a folder of the tests' own in `XDG_CONFIG_HOME`, which no test writes,
  whose `config.json` is handed to the run empty, through
  crypto-price-fetchers' preload of stand-in settings
  (`crypto-price-fetchers/lib/stand-in-settings`); `ownSettingsIn`, which
  writes a test's `config.json` into a folder of the test's own, laid out
  as the folder of the user's own files, and names it in
  `XDG_CONFIG_HOME`; and, with each, `cloneFilesHidden`, which hides the
  files a clone of the owner's may hold at its top, through
  crypto-price-fetchers' preload
  (`crypto-price-fetchers/util/migration/clone-files-hidden`), loaded
  before the stand-ins', so a program finds none of them and does not
  stop ([Files Left in a Clone](architecture.md#files-left-in-a-clone)).
- `test/helpers/known-bug.js` declares a test of a known bug ([Known Bugs](#known-bugs)).

---

## Security Audits

Five audits look for security problems: in the packages the repo
installs, through npm audit, npm's check of installed packages against
known vulnerabilities; in the release of actionlint the lint runs, and in
that of zizmor; in the code, through ESLint with security rules; and in
the text of every file, through secretlint, which looks for keys and
credentials.

| Command | What it runs | What it catches |
| ------- | ------------ | --------------- |
| `npm run audit:deps` | `npm audit --audit-level=high --omit=dev`, then `npm run audit:actionlint` and `npm run audit:zizmor` | Known vulnerabilities, of high severity or worse, in the packages that ship; then what the next two rows say. |
| `npm run audit:actionlint` | `run-actionlint --check`: downloads every archive of the actionlint release crypto-price-fetchers pins | An archive that cannot be downloaded, or whose SHA-256 differs from the one pinned. npm audit does not cover actionlint, which is no npm package; the lint makes the same check on the one archive it runs. |
| `npm run audit:zizmor` | `run-zizmor --check`: downloads every archive of the zizmor release crypto-price-fetchers pins | An archive that cannot be downloaded, or whose SHA-256, or its program's, differs from the one pinned. npm audit does not cover zizmor, which is no npm package; the lint makes the same check on the one archive it runs. |
| `npm run audit:security` | ESLint with `eslint-security.config.js` | Code open to attack (eslint-plugin-security), strings that look like keys (eslint-plugin-no-secrets), and printing a name that may hold a secret (`no-secret-logging`, from crypto-price-fetchers). |
| `npm run audit:secrets` | secretlint, with `.secretlintrc.json` and `.secretlintignore` | Keys and credentials in any file. |

The security lint follows LP Ranger's: no warning allowed, with
`detect-non-literal-fs-filename` and `detect-object-injection` off.
no-secrets passes the public X1 addresses the code names, listed in the
config as `PUBLIC_ADDRESSES`, which are base58 and look random to it.

---

## Dead Code Detection

A file nothing in the repo uses is dead code. knip finds such a file: it
follows the imports from each entry point, a file that a program or a test
starts from, and reports any file it never reaches. `npm run knip:files`
fails on one, as in LP Ranger. knip finds the script itself in
`package.json`, and the modules its `exports` names for a program of
one's own; `knip.json` adds the security config and the tests.
knip's plugin for Node's test runner, which `npm test` runs, also takes
every file under `test/` as an entry point, so knip reports no file
there: `test/helpers/known-bug.js`, which nothing imports while no bug is
known, among them. Unused
exports are not gated.

---

## npm 12

The repo is built with npm 12, whose defaults limit what an install
fetches and runs, as npm 12.0.0's release notes list. An install fetches
no dependency from git or from a url (`allow-git` and `allow-remote` are
`none`), so every dependency, crypto-price-fetchers among them, comes
from npm's registry, by a range of versions (`test/dependencies.test.js`
holds them to it). And it runs no dependency's install script, its `preinstall`,
`install` or `postinstall`, unless `allowScripts`, in `package.json`,
names the package; `npm install-scripts ls` lists each installed package
whose script `allowScripts` does not name. No package the repo installs
has an install script, so `package.json` has no `allowScripts`.

npm 12 runs on Node 24 from 24.15, and on Node 26. Node 24 and 26 come
with npm 11, so a working copy installs npm 12 over it once, as
[Quick Start](#quick-start) does, and each job of CI installs it after
setting up Node: the major version `NPM_VERSION` names at the top of its
workflow. zizmor reports that step, of low severity, as a package
installed outside a lockfile; the lint fails only on a finding of high
severity ([Lint](#lint)). A newer major version of npm changes
`NPM_VERSION` in `ci.yml`, `security-audit.yml` and `publish.yml`, and
the docs.

---

## CI and Branch Protection

CI runs the gate again on GitHub, so a change reaches `main` only after it
passes there too. Two workflows run on every push to `main`, every pull
request to `main`, and by hand:

| Workflow | Job | Runs |
| -------- | --- | ---- |
| `ci.yml` | check-latest-nodejs-lts (Node 26), check-oldest-nodejs-supported (Node 24) | `npm run check`, after installing npm 12, then the repo's packages. |
| `security-audit.yml` | Dependency Audit, Security Lint, Secret Scan | Each audit as a job of its own, after installing npm 12, then the repo's packages; Dependency Audit runs `npm run audit:deps`, so the checks of actionlint's and zizmor's archives with it. |

The two checks of `ci.yml` are named for their roles, not their Node
versions, so moving to newer versions renames no check. Each stops at 20
minutes (`timeout-minutes`), where it takes under two, which ends a hang
no test's time limit can ([Tests](#tests)).

A third workflow, `publish.yml`, runs only when the owner publishes a
release on GitHub: it runs the gate on the release's commit and stages
the release's version on npm, for the owner to approve
([The Workflow That Stages a Version](publish-to-npm.md#the-workflow-that-stages-a-version)).
It is no check of a pull request. Moving to a newer version of Node
changes its `NODE_VERSION`, with `security-audit.yml`'s.

`main` is protected: a change reaches it only by a pull request whose five
checks, those five jobs, have passed. Force pushes and deletion are
refused. Merges are merge commits, never squashed, and no branch is
deleted. A change takes
[the eight steps to `main`](#the-eight-steps-to-main) to get there.

### The Eight Steps to `main`

A change goes from a branch of its own to `main` in eight steps. They are
LP Ranger's, copied from its `docs/claude/CLAUDE-CI.md` as of its commit
`acfe6f7`, with this repo's gate and checks in place of LP Ranger's. Their
principle: GitHub is shared, so a failure is caught on this computer, and
none ever shows there. Steps 6 and 8 use `gh`, GitHub's command-line
program.

| Step | What | Command or action |
| ---- | ---- | ----------------- |
| 1 | Make the change on a branch of its own | Never commit on `main`. |
| 2 | Run the gate on the branch | `npm run check` ([The Gate](#the-gate-npm-run-check)). |
| 3 | Check the branch merged into `main`, here, only with the owner's word, asked each time | `git checkout main && git merge <branch>`, then `npm run check`, which shows that the merged result passes before anything reaches GitHub. |
| 4 | Undo that merge | `git reset --hard origin/main`, which puts `main` back as GitHub holds it. |
| 5 | Push the branch to GitHub | `git push -u origin <branch>`. CI does not run on the push of a branch; it runs on the pull request of step 6. |
| 6 | Open the pull request, and merge it on GitHub | `gh pr create`, then `gh pr checks <number> --watch`, which waits for the five checks, then `gh pr merge <number> --merge`: never squashed, and the branch never deleted. |
| 7 | Bring `main` here | `git checkout main`, then `git pull origin main`. |
| 8 | Check `main`'s CI | `gh run list -b main -L 2`: the runs of the two workflows on the merge commit passed, before new work starts. |

Step 2 catches a problem before it reaches anything shared. Steps 3 and 4
catch a conflict, or a failure of the merged result, here, then put
`main` back, so the checks of step 6 do not fail. Step 3 is the one step
that needs the owner's word, each time: it is the only step that leaves
the branch, and LP Ranger's rules forbid checking out `main` until the
owner says so
([Git & CI](https://github.com/nottoseethesun/lp-ranger/blob/main/docs/claude/CLAUDE-BEST-PRACTICES.md#git--ci)).
From outside, `git checkout main && git merge` cannot be told from a
merge, so the question says that step 4 puts `main` back. Without the
owner's word, the change goes on to step 5, and the checks of step 6
carry the risk step 3 would have taken. Step 6 merges through a pull
request, never a push to `main`, so that branch protection holds the
merge to its five checks: check-latest-nodejs-lts,
check-oldest-nodejs-supported, Dependency Audit, Security Lint and
Secret Scan.

The rules of the steps:

- Never push to `main`. A change reaches it by a pull request on GitHub.
- Never commit on `main`. A change is made on its branch first.
- Format before a commit: `npm run format` runs Prettier over every file
  it formats, then `npm run check` runs again. Prettier can lengthen a
  file past the lint's limit of 500 lines, so formatting first keeps
  that count true. The `npm run lint` that husky runs before each commit
  checks the format and never rewrites it, so a file not formatted stops
  the commit, rather than changing under a check that has passed.
- Never skip the gate: `npm run check` runs before every push.
- Never merge a branch whose checks failed: `gh pr checks <number> --watch`
  shows the five passed before `gh pr merge` runs.
- Never delete a branch: `gh pr merge` runs without `--delete-branch`. A
  branch costs nothing and keeps its history.

The two workflows name each action they run by the commit of one of its
releases, with the release in a comment, as
`actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 # v6.1.0`: the
owner of an action can move a tag, such as `v6`, to other code, while a
commit's name is a hash of its files, so it always names the same code.
zizmor, in the lint, fails on an action named by a tag ([Lint](#lint)).

---

## Known Bugs

None is known. A bug found gets a test in `test/known-bugs.test.js`,
declared with `knownBug` (`test/helpers/known-bug.js`), so the test passes
while the bug is present. The bug's fix makes its test fail; the same change
declares the test with `it`, among the tests of the code it is about.
