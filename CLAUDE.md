# x1-validator-analytics — notes for Claude

## Conventions

Follow the coding standards of LP Ranger, the owner's bot that manages his
9mm V3 liquidity positions: its `CLAUDE.md` and everything under
`docs/claude/`, in [nottoseethesun/lp-ranger](https://github.com/nottoseethesun/lp-ranger)
or its local clone, which is at `~/code/lp-ranger-project/lp-ranger/` on the
owner's development computer and at `~/code/lp-ranger/github-repo/lp-ranger/`
on his staging computer. Read them, and never change anything in LP Ranger.

The repo's programs run on Node, the program that runs JavaScript outside a
browser; npm, Node's package manager, installs their packages and runs the
commands `package.json` names; git, the version-control program, keeps the
repo's history, on GitHub, the website that hosts it.

Work in this repo, never in a copy of it. Code written to check something goes
into the tests, so that later sessions reuse it instead of writing it again.

A question about PulseChain that one json-rpc request answers goes through
pulsechain-analytics' rpc call, `pca-rpc-call` installed from npm or
`npm run rpc-call` in its clone, which sends only methods that only read
([The Rpc Call](https://github.com/nottoseethesun/pulsechain-analytics/blob/main/docs/architecture.md#the-rpc-call)).
It does not read X1: a question about X1 that none of this repo's tools asks
needs a change to one of them, so tell the owner the change and wait for the
go-ahead, never writing a script for the occasion (the owner's rule).

**Never show any character of an api key once it is entered**: not in a
reply, a log line, an error message, a test's output, or a listing.

## Prices

Each reward's USD price is XNT's price in USDC.X, from the hourly candles of
GeckoTerminal, a service that lists the pools of decentralized exchanges
with their prices and candles, for the configured pool, asked in the pool's
own rate (`currency=token`). GeckoTerminal's USD candles for XNT
(`currency=usd`) show one fixed price at every hour, so they are never used.
GeckoTerminal's X1 candles start on 2026-10-01, and its public api serves
candles back to about 220 days ago: it answers a request only when its
before-time is within the last 180 days, and a page reaches a thousand
hourly candles back from that. A reward before either gets an empty price
cell and a warning, never a stand-in price, and so does a reward in the
hour not yet over, whose candle can still change. The GeckoTerminal client
(`crypto-price-fetchers/dex-prices/geckoterminal`) of crypto-price-fetchers,
the owner's repo of code his projects share, which this repo installs
(below), asks for the candles and finds each price, within its budget of
requests and with its waits after a 429; this repo keeps no client of its
own. `rewards/xnt-price.js` explains the rest.

## Where things are

The programs a reader runs from a terminal are in `bin/`. Those only an
end user normally runs are in `bin/end-user/`, the owner's rule: the
script, `bin/end-user/x1-validator-fetch-total-earnings.js`, and the key
manager. The npm package gives each as a command, by the owner's names,
`x1-validator-fetch-total-earnings` and `x1-validator-analytics-api-keys`
(`bin` in `package.json`), and ships everything the repo offers a user,
the owner's rule, and nothing only development uses
([The Package](docs/publish-to-npm.md#the-package)). Any other program goes anywhere under `bin/` but there: `bin/`
itself holds `unlock-api-keys.sh`, which a terminal sources rather than
runs, and `migrate-to-config-under-home-dir.js`, which moves the user's
files a clone of an earlier version kept at its top. Code that serves
only that one-time move is in `tools/migration/`, apart from the code
that lasts. The modules the script uses are in three folders,
by the step of a run they serve: `settings/`, which reads `config.json`,
checks a public key and a time zone, and reads the window of time;
`rewards/`, the rewards, epoch by epoch, their amounts and their
prices; and `reports/`, what a run writes. The user's `config.json` and
`api-keys.json` are in the folder of the user's own files,
`~/.config/x1-validator-analytics/`, or `x1-validator-analytics/` in the
folder `XDG_CONFIG_HOME` names, worked out at use
(`settings/own-folder.js`); while a clone's top still holds either file,
each program that reads it stops, but for a help
([Files Left in a Clone](docs/architecture.md#files-left-in-a-clone)).
The script writes its reports to the file its `--output`, which it
requires, names, and beside it, each named from it
(`reports/report-files.js`); no setting names a report, so a run writes
only where the user chose. The examples, run in a clone's top folder,
write in its `output/`, which git keeps by its own `.gitignore` alone:
the reports hold the owner's data and the repo is public, so that file's
rules, never the repo's top `.gitignore`, ignore everything else in it,
at any depth, for git and for npm as it packs (the owner's decision of
2026-12-18), and the format check and the secret scan pass over it.
Git also ignores every CSV file,
wherever it is in the repo, since one may hold the owner's data
([Files on Disk](docs/engineering.md#files-on-disk)). A run checks, before it asks
the chain anything, `--output`, as commander parses it, and each file it
writes beside it, with crypto-price-fetchers'
`fileToWriteArgument` (`crypto-price-fetchers/lib/file-to-write`): no
folder, link that leads nowhere or file that cannot be written over, in a
folder that exists and takes a new file; and, with `--json`, refuses an
`--output` that ends in `.json`, the name of the JSON file. A test
runs the script in a temp folder of its own, so it never writes in the
repo's `output/`.

## Keys

The script sends no api key today. Should it come to, the key is kept as
crypto-price-fetchers' key store keeps keys
(`crypto-price-fetchers/api-key-store`): the service is listed in the
user's `config.json` under `apiKeys`, the store keeps the keys in the
user's `api-keys.json`, both in the folder of the user's own files,
`npm run api-keys` runs the manager
(`bin/end-user/manage-api-keys.js`), and `source ./bin/unlock-api-keys.sh`, a
script in `bin/`, keeps the password for a terminal.
`bin/unlock-api-keys.sh` is a copy of crypto-price-fetchers', which a
test holds it to; a change to it is made there. A key is never a setting in a file git keeps, nor a command-line
argument.

## Settings

No setting's default is written in the code, the owner's rule: the
script's settings are the user's `config.json`, in the folder of the
user's own files, over the
shipped defaults in `config-example.json` at the repo's top, which must
hold every setting the script reads. When the shipped defaults are
refused, every run stops, `--help` among them. Before the script takes a setting,
crypto-price-fetchers' shared reader of settings files
(`crypto-price-fetchers/lib/settings-file`), which every tool of the
owner's projects reads its settings with, keeping no copy of its steps
(the owner's rule), checks each file against its
JSON Schema, `SETTINGS_SCHEMA` in `settings/configLoader.js`, a description in JSON
of the keys the file may hold and the kind of value each takes, built from
crypto-price-fetchers' kinds of value
(`crypto-price-fetchers/lib/settings-schema`), as LP Ranger checks its
settings: Ajv, an npm package that checks JSON against a schema, on draft
2020-12, strict. A file that is not JSON, a key the schema does not name,
a value of the wrong kind, or a setting the shipped defaults leave out
stops the run, with every problem listed, one line each; a value is
refused, never corrected. A run with no `config.json` there takes the
shipped defaults, with a notice that names the file. `config-example.json`, which git keeps
and never ignores, holds the repo's defaults; git ignores a `config.json`
at the top, where a clone of an earlier version kept the owner's, and no `config.json` is committed (the
owner's rule), which crypto-price-fetchers' `configExampleProblems`, in
`test/repo-checks.test.js`, holds the repo to. No test reads the owner's
`config.json`: each program a test starts gets a folder of the test's
own in `XDG_CONFIG_HOME`, and the files at the clone's top hidden
(`test/helpers/own-settings.js`). The schema names only the
keys the script reads, and `apiKeys`, which the key store reads; a key is
added to it with the owner's go-ahead.

## crypto-price-fetchers

`package.json` installs crypto-price-fetchers from npm, by a range of its
versions; `package-lock.json` keeps the version installed, and
[crypto-price-fetchers](docs/architecture.md#crypto-price-fetchers) says
how a newer one is taken. No dependency comes from git or a url, which
npm 12 refuses (the owner's rule); `test/dependencies.test.js` holds the
repo to both.

## Docs

`docs/glossary.md` introduces the basic tools and terms the docs use,
`docs/architecture.md` says how the script works,
`docs/price-determination-rules.md` how it decides each reward's
price, `docs/engineering.md`
covers the files, the gates, the tests and CI (the gates, run by GitHub
Actions on each pull request and each push to `main`),
`docs/project-commands.md` lists every command, those npm runs and those
run with `node` or `source`, as LP Ranger's `docs/` does, and
`docs/run-programmatically.md` shows the use of the package's `exports`
from a program of one's own, as crypto-price-fetchers' does, and
`docs/publish-to-npm.md` how the package is published. A change
keeps them true.

Every doc passes the owner's documentation audit: it tells no story of an
old bug, leads every topic and sub-topic with the context it needs,
explains with facts rather than adjectives, and leaves out no step in the
logic of an explanation.

Each tool is introduced once. A tool is anything a reader runs or a
program uses: an `npm run` command, a bin, a script, a package or an
outside service. A basic tool or term, such as git, npm, Node or an
outside service, is introduced only in `docs/glossary.md`; a part of this
project, in its home doc; and a help, or a help page a user sees alone,
introduces what its reader needs in a few words. An introduction starts
from the big picture, gives a few words of context or a scenario where the
tool is used, says which codebase it comes from, and says what it does in
precise words.

Each fact has one home, and every other text links to that home's
heading. The homes are the README for a user's steps;
`docs/architecture.md` for how the parts work; `docs/engineering.md` for
the files, the gate, the tests and CI; `docs/project-commands.md` for
command syntax; `docs/glossary.md` for tools and terms; a topic's own doc,
such as `docs/price-determination-rules.md`, for that topic; and this file
for rules, with links, and no fact a doc holds.

An audit is led by the code. It looks first for code bugs, each with a
known-bug test (Known bugs, below). It reports a text only for a wrong
fact, a missing turning point, or a passage that would mislead, and it
leaves wording alone unless the owner asks for an English audit.

crypto-price-fetchers' `docs/claude/CLAUDE-DOC-AUDIT.md`
([on GitHub](https://github.com/nottoseethesun/crypto-price-fetchers/blob/main/docs/claude/CLAUDE-DOC-AUDIT.md))
gives the audit in full: each rule with examples, how to check a doc
and its JSDoc against the code, how to write a fix, and the loop of
fresh readers. That loop checks a new doc, a rewrite of a whole section or
more, or an audit report that rewrites text at that scale. A report of
code fixes with tests, and of short corrections of facts, skips it: the
editor checks each finding, makes the fixes with their tests, and runs the
gate.

## Command lines

Every command line in this repo answers `--help`, and `-h`, with all it
takes and how to use it: each option and argument with what it does, then
examples of its common uses, each a full command and what it does, and its
exit codes. An npm target that runs one passes the flag through, as
`npm run <target> -- --help`. The help of each command the package gives,
run from the clone, names the installed command in place of the clone's
form, and the docs name the installed form beside each clone form, the
clone's first (the owner's rule). Each is declared with commander, the package
that parses command lines, so the options its help lists come from the
declaration the program parses; the examples and exit codes go in the
help's closing text (`addHelpText("after", …)`). Each option's value is
checked as commander parses it, so a mistake names its option before
anything is asked: its parser is made, with crypto-price-fetchers'
`kindParser`, from the kind of value `config.json`'s schema gives the same
setting (Settings, below), a public key in base58 (`settings/public-key.js`), a
time zone named in full (crypto-price-fetchers' `KINDS.timeZone`, read by its
`canonicalTimeZone`, `crypto-price-fetchers/lib/time-zone`), a date and time or a day
(`settings/time-window.js`), an
http or https url, a whole number above 0, or text that is not empty, so a
typed value and a value in the file meet one rule; a file to write, which
no setting names, is read by crypto-price-fetchers' `fileToWriteArgument`.
Each entry point calls
crypto-price-fetchers' `endQuietlyWhenOutputCloses`
(`crypto-price-fetchers/lib/closed-output`) before it starts, so a command
line whose output is piped into a program that stops reading, such as
`head`, ends with its exit code and no stack trace; the help test checks
it of each command line. `bin/unlock-api-keys.sh`, the copy of crypto-price-fetchers' script that a terminal sources, is the one command line not in JavaScript: the help it answers is written in it, a reader of that help that stops reading ends it quietly, it ignores any argument but `-h` and `--help`, since a sourced script sees its caller's arguments, and the help test runs it with bash; `docs/engineering.md` gives the steps that check it in zsh, by hand, since the automated tests rely on Node and on programs every computer they run on has, bash, git and the programs a shell script calls, such as cat, and zsh is not on every such computer. No README names `bin/unlock-api-keys.sh`, the owner's rule: `docs/engineering.md` describes it, once.
`docs/project-commands.md` lists every npm target, including those
that run other tools, such as `lint` and `check`, and every command line
run with `node`, each with its flags and an example. LP Ranger's rules do not yet ask for the examples; this repo does.

## Gates and CI

`npm run check` is the one gate, LP Ranger's: the lint (ESLint, which checks
JavaScript against rules, here LP Ranger's and crypto-price-fetchers'
`no-or-default`, which refuses a default made with `||`; markdownlint, which checks the
form of Markdown files; Prettier, which formats code; actionlint, which
checks the GitHub Actions workflow files, run from its official release by
crypto-price-fetchers' bin `run-actionlint`, which refuses an archive whose
SHA-256 differs from the one it pins; zizmor, which checks the workflows
for security problems and fails on a finding of high severity, run from
its official release by crypto-price-fetchers' bin `run-zizmor`, which
refuses an archive the same way; and knip, which finds files nothing
uses), the tests with at least 80% of lines covered and a minute's time limit on each (`--test-timeout=60000`), and the security
audits (npm audit, npm's check of the installed packages against known
vulnerabilities, with `run-actionlint --check` and `run-zizmor --check`,
which check every archive of those releases; the security lint in `eslint-security.config.js` with
crypto-price-fetchers' `no-secret-logging`, a rule that refuses printing a
name that may hold a secret; and secretlint, which looks for keys and
credentials in files). It must pass before a commit and a push; husky, the
package that runs scripts at git's hooks, runs `npm run lint` before each
commit. CI runs `npm run check` on both supported versions of Node (below),
in `ci.yml`, each run stopped at 20 minutes (`timeout-minutes`), and each audit as a job of its own (`security-audit.yml`).
The repo is built with npm 12, which each of those jobs installs over the
npm its Node bundles, and a dependency's install script runs only when
`allowScripts` names it ([npm 12](docs/engineering.md#npm-12)).
`main` is protected: those five checks must pass on a pull request, never
squashed, and no branch is deleted. A change reaches `main` by
[the eight steps](docs/engineering.md#the-eight-steps-to-main), LP
Ranger's, copied with this repo's gate and checks; when LP Ranger's
`docs/claude/CLAUDE-CI.md` changes, the copy is brought up to date by
hand. A release, which the owner's word starts, is staged on npm by
`publish.yml` when he publishes a release on GitHub, and published when
he approves it ([A Release](docs/publish-to-npm.md#a-release)).

## Supported versions of Node

The repo supports two major versions of Node: the newest LTS (long-term
support) version, today 26, and the version two majors before it, today 24.
Every tool, every test and every npm command, each a target a `package.json`
names (`docs/project-commands.md` lists them), runs on both. `engines` in
`package.json` names only the oldest supported major as a minimum, `>=24`,
raised to a minor version, such as `>=24.15`, only when the code needs what
that version added; no file pins or requires one exact version of Node.

CI runs the gate on each, as two checks named for their roles, never for
their versions: `check-latest-nodejs-lts` and
`check-oldest-nodejs-supported`, in `ci.yml`. Moving to newer versions
changes the two `node-version` values there, `NODE_VERSION` in
`security-audit.yml` and `publish.yml`, `engines` and the docs, but never a check's or a
file's name, so `main`'s required checks stay as they are.

## Tests

The tests are in `test/`, on Node's own test runner, and ask nothing outside
the computer: the script runs against a stand-in X1 endpoint and a stand-in
GeckoTerminal served locally. `docs/engineering.md` lists them. The one
exception is the system test, `test/system/lxd-package.test.js`, which
installs the package in a fresh Ubuntu container of LXD and asks outside
services: it runs only when the owner asks for it by name,
`npm run test:system`, never in `npm run check` or CI (the owner's rule;
[The System Test](docs/publish-to-npm.md#the-system-test)).
`test/repo-checks.test.js` holds the repo's tracked files to
crypto-price-fetchers' checks (`crypto-price-fetchers/lib/repo-checks`):
every EVM address in EIP-55's form, every npm target named in
`docs/project-commands.md`, every test file and helper named in the
docs, every link in a doc pointing at a file, folder or heading the repo keeps, and every path in a code span that starts at the doc's own folder, with `.` or `..` as its first part, at a file or folder it keeps, no committed
`config.json`, and a `config-example.json` beside the one the
`.gitignore` names.

```bash
npm ci
npm run check
```

## A Reward's Period and Date

A reward counts in the period in which its block became final, not the
one in which the block was made: the owner's rule of accounting, by
which a transaction in a block not final by a period's end counts in the
next period. So a run reads final blocks only, a window's ends are decided by when each reward's block became final, and
a reward whose block was made before a window's start but became final
in it is dated, and priced, when it became final
([Finality](docs/architecture.md#finality)).

Otherwise, a reward's date is the block time of its slot, which the
chain gives. A failed request for it is asked again twice, 2 seconds apart; when the
chain still gives no block time, or the reward names no slot, the run
stops with exit code 1, naming the epoch, so no row carries an estimated
date or price. The live chain gave a block time for every one of the
validator's rewards over the full history, checked on 2026-11-10.

## Known bugs

None is known. When one is found, it gets a test in
`test/known-bugs.test.js`, declared with `knownBug`
(`test/helpers/known-bug.js`), so the test passes while the bug is present.
The bug's fix makes its test fail; declare that test with `it` instead, in the
same change, among the tests of the code it is about.
