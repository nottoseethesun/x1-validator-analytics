# x1-validator-analytics — Project Commands

Every command of x1-validator-analytics, the owner's tool that reads an X1
validator's rewards and prices them in USD, with what each does and what to
type. Most run through npm, the package manager of Node, the program that
runs JavaScript outside a browser, from the repo's `package.json`, in the
repo's top folder. The rest run with `node`, or `source`, at a terminal
([Commands Run Without npm](#commands-run-without-npm)). Installed from
npm ([Install](../README.md#install)), the script and the key manager
are commands of their own, typed in any folder, which each row that runs
one names. Four of them
run tools of crypto-price-fetchers, the owner's repo of code his projects
share, which this repo installs from npm's registry: `api-keys`, its key
manager, which saves and lists the api keys; `lint`, its `run-actionlint`
and `run-zizmor`, which run actionlint, the checker of GitHub Actions
workflow files, and zizmor, their checker for security problems, each
from its official release; and `audit:actionlint` and `audit:zizmor`,
which check those two releases.

Each command runs on both major versions of Node the repo supports: the
newest LTS (long-term support) version, today 26, and the version two
majors before it, today 24.

Companion to [`docs/engineering.md`](engineering.md), which covers how the
gates work. This file covers how to drive them.

---

## Table of Contents

- [Passing Flags](#passing-flags)
- [Running the Script](#running-the-script)
- [Api Keys](#api-keys)
- [Developer Tools](#developer-tools)
- [Test](#test)
- [Commands That Are Usually Not Run Alone](#commands-that-are-usually-not-run-alone)
- [Commands Run Without npm](#commands-run-without-npm)
- [See Also](#see-also)

---

## Passing Flags

Run with `npm run <name>`; `start` and `test` also work without `run`. Flags
go after a `--` separator, which tells npm the rest belongs to the script,
as in the first of these two commands, which reads a vote account's
rewards over its last 20 epochs ([Running the Script](#running-the-script)).
npm puts them after the script's own words, and Node's test runner reads
its flags only before the file pattern, so the second, which runs the
tests whose names hold `fetchHourlyCandles` ([Test](#test)), runs Node
itself:

```sh
npm start -- --vote-pubkey <vote account> --output output/rewards.csv --epochs 20
node --test --test-timeout=60000 --test-name-pattern="fetchHourlyCandles" "test/*.test.js"
```

A command that runs one of the repo's command lines passes `--help` on to
it, which then lists its options, examples of its common uses and its exit
codes: `npm start -- --help`.

A command installed from npm takes its flags with no `--`, since npm
does not run it: in a clone, `npm run api-keys -- check-password`;
installed, `x1-validator-analytics-api-keys check-password`.

---

## Running the Script

The script reads a vote account's rewards and writes the reports. One
command runs it.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `start` | `--vote-pubkey` (required), `--output`/`-o` (required), `--rpc-url`, `--liquidity-pool-address`, `--epochs`/`-n`, `--from`, `--to`, `--tz`, `--verbose`/`-v`, `--no-verbose`, `--json`, `--help`/`-h` | Read the vote account's rewards, every one, the last epochs `--epochs` asks for, or those of the window of time `--from` to `--to`, on the clock of `--tz`'s zone, and write the reports: the rows to the file `--output` names, and the summary, and with `--json` the JSON files, beside it. `npm start -- --help` describes each flag, with examples and the exit codes. Installed from npm, the command `x1-validator-fetch-total-earnings`, typed in any folder, takes the same flags, and reads `--output` from that folder. | `npm start -- --vote-pubkey <vote account> --output output/rewards-2026.csv --from 2026-01-01 --to 2026-12-31` · installed: `x1-validator-fetch-total-earnings --vote-pubkey <vote account> --output rewards-2026.csv --from 2026-01-01 --to 2026-12-31` |

---

## Api Keys

The script sends no api key today, but the repo has the key manager, which saves and lists the api keys, ready,
should a service that takes one be added.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `api-keys` | `set <service>`, `check-password`, `--help` | The key manager, crypto-price-fetchers'. Lists each key the user's `config.json` names, in the folder of the user's own files ([Configure](../README.md#configure)), saved or not, never showing a key's characters, and asks for each one not saved. It names none today. Installed from npm, the command `x1-validator-analytics-api-keys`, typed in any folder, takes the same commands and flags. | `npm run api-keys` · installed: `x1-validator-analytics-api-keys` |

---

## Developer Tools

These commands check or fix the form of the code: `lint` runs the checks,
and `format` and `lint:fix` make the fixes the tools can make.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `format` | — | The write pass of Prettier, the package that formats code, over every JavaScript, JSON and YAML file. | `npm run format` |
| `knip:files` | — | The dead-code check: fails on any file nothing reaches. `lint` runs it. | `npm run knip:files` |
| `lint` | — | The linters: ESLint, which checks JavaScript against rules; markdownlint, which checks the form of Markdown files; Prettier in check mode; actionlint, which checks the GitHub Actions workflow files, run from its official release by crypto-price-fetchers' bin `run-actionlint`, which checks the release's SHA-256; zizmor, which checks the workflows for security problems and fails on a finding of high severity, run from its official release by crypto-price-fetchers' bin `run-zizmor`, which checks the release's SHA-256; and knip's check for files nothing uses. husky, the package that runs scripts at the hooks of git, the version-control program, runs it before each commit. | `npm run lint` |
| `lint:fix` | — | ESLint and markdownlint with their fixes, then `format`. | `npm run lint:fix` |

---

## Test

These commands run the tests and the audits. `check` runs all of them but
`test:system`, after the lint, and must pass before a commit and a push.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `audit:actionlint` | `--help` | Runs `run-actionlint --check`, a bin of crypto-price-fetchers: downloads every archive of the release of actionlint, the checker of GitHub Actions workflow files, that `lint` runs, and fails when one cannot be downloaded or its SHA-256 differs from the one crypto-price-fetchers pins; npm audit does not cover actionlint, which is no npm package. `audit:deps` runs it. | `npm run audit:actionlint` |
| `audit:deps` | — | `npm audit`, npm's check of the installed packages against known vulnerabilities, at the `high` threshold over the packages that ship (`--omit=dev`), then `audit:actionlint` and `audit:zizmor`. | `npm run audit:deps` |
| `audit:secrets` | — | secretlint, which looks for keys and credentials in files, across the repo. | `npm run audit:secrets` |
| `audit:security` | — | The security lint, `eslint-security.config.js`: the rules of eslint-plugin-security, against code open to attack, of eslint-plugin-no-secrets, against strings that look like keys, and crypto-price-fetchers' `no-secret-logging`, against printing a name that may hold a secret. | `npm run audit:security` |
| `audit:zizmor` | `--help` | Runs `run-zizmor --check`, a bin of crypto-price-fetchers: downloads every archive of the release of zizmor, the checker of GitHub Actions workflows for security problems, that `lint` runs, and fails when one cannot be downloaded or its SHA-256, or its program's, differs from the one crypto-price-fetchers pins; npm audit does not cover zizmor, which is no npm package. `audit:deps` runs it. | `npm run audit:zizmor` |
| `check` | — | The full gate: `lint`, `test:coverage`, `audit:deps` (with `audit:actionlint` and `audit:zizmor`), `audit:security` and `audit:secrets`, in that order, stopping at the first that fails. | `npm run check` |
| `format:check` | — | Prettier in check mode; fails rather than rewriting. | `npm run format:check` |
| `test` | — | The tests, on Node's test runner. The tests whose names hold some words run as `node --test --test-timeout=60000 --test-name-pattern="rewards" "test/*.test.js"`, since Node reads that flag only before the file pattern. | `npm test` |
| `test:coverage` | — | The same tests with coverage, failing below 80% of lines covered. | `npm run test:coverage` |
| `test:system` | — | The system test, `test/system/lxd-package.test.js`: the gate, and an install of the package, in a fresh Ubuntu container of LXD. It asks services outside the computer and runs far past a minute, so it runs only when asked for, never in `check` or CI ([The System Test](publish-to-npm.md#the-system-test)). | `npm run test:system` |

`test` and `test:coverage`, and so `check`, pass `--test-timeout=60000`
to Node's test runner: a test or hook still running after a minute
fails, by name, and the rest of its file runs
([Tests](engineering.md#tests)).

---

## Commands That Are Usually Not Run Alone

npm runs this command itself, after another one.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `prelint` | — | Runs before `lint`; installs the husky hooks, so the pre-commit hook is in place once `lint` or `check` has run. It is here rather than in `prepare`, which npm 12, installing the package from the archive `npm pack` makes, lists as an install script waiting on review ([Lint](engineering.md#lint)). | automatic |

---

## Commands Run Without npm

These command lines run with `node`, or, for the password script,
`source`, at a terminal, in the repo's top folder: the script, in
`bin/end-user/`, and the migrate program and the password script, in
`bin/`. The key manager, also in `bin/end-user/`, runs as the npm target
`api-keys`, above. [The README's Run](../README.md#run) shows the
programs at work, [Configure](../README.md#configure) the migrate
program, and [The Unlock Script](engineering.md#the-unlock-script) the
password script.

| Command | Flags | Description | Example |
| ------- | ----- | ----------- | ------- |
| `node bin/end-user/x1-validator-fetch-total-earnings.js` | the flags of `start` above | The script, as `npm start` runs it. `--help` describes each flag, with examples and the exit codes. Installed from npm, the command `x1-validator-fetch-total-earnings`, typed in any folder, takes the same flags. | `node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote account> --output output/rewards-2026.csv --from "2026-01-01 00:00:00" --to "2026-12-31 23:59:59" --tz America/New_York` · installed: `x1-validator-fetch-total-earnings --vote-pubkey <vote account> --output rewards-2026.csv --from "2026-01-01 00:00:00" --to "2026-12-31 23:59:59" --tz America/New_York` |
| `node bin/migrate-to-config-under-home-dir.js` | `--help`/`-h` | Moves `config.json` and `api-keys.json`, which a clone of an earlier version kept at its top, each to the same path in the folder of the user's own files, `~/.config/x1-validator-analytics/`, printing each move; when either is there already, it moves none, names each, and exits with 1. Each program but a help stops, naming it, while the clone holds either file. | `node bin/migrate-to-config-under-home-dir.js` |
| `source ./bin/unlock-api-keys.sh` | `--help` | Asks for the key store's password, showing nothing typed, checks that it opens every key saved, and keeps it in `API_KEYS_PASSWORD` for the terminal, so the programs open their keys without asking. Runs in bash or zsh, and returns 0 when it keeps the password, 1 when it keeps none. `--help`, or `-h`, prints its help, asks nothing and returns 0. Installed from npm, the package holds it, and a terminal sources it by its path there, in any folder. | `source ./bin/unlock-api-keys.sh` · installed: `source "$(npm root --global)/x1-validator-analytics/bin/unlock-api-keys.sh"` |

---

## See Also

- [`docs/engineering.md`](engineering.md) — the gates, the tests and CI,
  the checks GitHub Actions runs on each pull request and each push to `main`.
- [`docs/architecture.md`](architecture.md) — how the script works.
- [LP Ranger's `docs/claude/CLAUDE-CI.md`](https://github.com/nottoseethesun/lp-ranger/blob/main/docs/claude/CLAUDE-CI.md)
  — the merge protocol of LP Ranger, the owner's bot that manages his 9mm V3
  liquidity positions, which these gates feed.
