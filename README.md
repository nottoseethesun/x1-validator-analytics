# X1 Blockchain Validator Analytics

![An android, inspired by Isaac Asimov's "Easy" robot, in a formal black tuxedo with a bow tie and metallic hands stands with glowing blue eyes, projecting a scanning beam into a continuous stream of luminous blue holographic code, text, and floating data panels in a dark high-tech interior lit by blue neon. His silver hair is swept back from a smooth, pale face, and the side of his head and his neck are bare, dark machinery. In Asimov's story "Galley Slave" (Galaxy Science Fiction, 1957), Easy (EZ-27) is a robot that proofreads books for a university; this android analyzes the data of an X1 validator instead.](./assets/images/easy-the-android-analyzes-the-validator-data_1280-640.jpeg "X1 Blockchain Validator Analytics")

*An android, inspired by Isaac Asimov's "Easy" robot, in a formal black tuxedo with a bow tie and metallic hands stands with glowing blue eyes, projecting a scanning beam into a continuous stream of luminous blue holographic code, text, and floating data panels in a dark high-tech interior lit by blue neon. His silver hair is swept back from a smooth, pale face, and the side of his head and his neck are bare, dark machinery. In Asimov's story "Galley Slave" (Galaxy Science Fiction, 1957), Easy (EZ-27) is a robot that proofreads books for a university; this android analyzes the data of an X1 validator instead.*

[![Lint (JS+MD)](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-analytics/ci.yml?branch=main&label=lint)](https://github.com/nottoseethesun/x1-validator-analytics/actions/workflows/ci.yml)
[![Tests (Node 24/26)](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-analytics/ci.yml?branch=main&label=tests)](https://github.com/nottoseethesun/x1-validator-analytics/actions/workflows/ci.yml)
[![Security Audit](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-analytics/security-audit.yml?branch=main&label=security)](https://github.com/nottoseethesun/x1-validator-analytics/actions/workflows/security-audit.yml)

## Overview

A script that reads what an X1 validator has earned: every inflation
reward its vote account received, or those of a window of time, such as
a tax year, each priced in USD at its own time, written to a CSV file
with running totals, and a summary to a second file. X1 is a blockchain
built from Solana's code, and XNT its coin.

The script, `bin/end-user/x1-validator-fetch-total-earnings.js`, runs on Node, the
program that runs JavaScript outside a browser; installed from npm, it
is the command `x1-validator-fetch-total-earnings`
([Install](#install)). It asks an X1 rpc
endpoint, the json-rpc api of an X1 node, for each epoch's reward and the
time of the block that paid it, and GeckoTerminal, a service that lists
the pools of decentralized exchanges with their prices and candles, for
XNT's price at the reward's time. The repo's owner, nottoseethesun on GitHub,
uses it for his own validator's books.

The [glossary](docs/glossary.md) says what each tool and term the docs
use is: X1's slots, epochs and vote accounts, the services the script
asks, and the programs the repo is built and checked with.

### Prices

Each reward is priced from GeckoTerminal's hourly candles for one pool
of XDEX, a decentralized exchange on X1: WXNT, wrapped XNT, against
USDC.X, a USD stablecoin taken at $1. The price is the close of the last
candle that opened at or before the reward, less than a day before it.
GeckoTerminal's X1 candles start on 2026-10-01, and its public api serves
candles back to about 220 days ago: it answers a request only when its
before-time is within the last 180 days, and a page reaches a thousand
hourly candles back from that. A reward before either has empty price and
value cells, with a warning, and so does a reward in the hour not yet
over, whose candle can still change, with a warning of its own: a run once
the hour is over prices it. Amounts keep all nine of XNT's decimal places.
[`docs/price-determination-rules.md`](docs/price-determination-rules.md)
follows a reward's price from start to finish.

### The Scripts

The programs you run from a terminal are in `bin/end-user/`; installed
from npm, each is a command of its own. Each has a sub-section below;
[Run](#run) shows each at work.

#### x1-validator-fetch-total-earnings.js

The script, installed from npm the command
`x1-validator-fetch-total-earnings`: it reads every inflation reward of
a vote account, or those of a window of time, such as a tax year, prices
each in USD at its own time, and writes the rewards to a CSV file with
running totals, and a summary to a second file.

#### manage-api-keys.js

The key manager of crypto-price-fetchers, the owner's repo of code his
projects share, which [Install](#install) brings, installed from npm the
command `x1-validator-analytics-api-keys`: it lists the api keys
your `config.json` names, saved or not, never showing a key's
characters, and
saves each key typed, encrypted with your password. The script sends no
key today, so the list is empty.

## Table of Contents

- [Overview](#overview)
  - [Prices](#prices)
  - [The Scripts](#the-scripts)
    - [x1-validator-fetch-total-earnings.js](#x1-validator-fetch-total-earningsjs)
    - [manage-api-keys.js](#manage-api-keysjs)
- [Disclaimer](#disclaimer)
- [Screenshot](#screenshot)
- [Prerequisites](#prerequisites)
- [Install](#install)
  - [Api Keys](#api-keys)
- [Optional: Verify Download](#optional-verify-download)
- [Update](#update)
- [Uninstall](#uninstall)
- [Run](#run)
  - [x1-validator-fetch-total-earnings.js](#x1-validator-fetch-total-earningsjs-1)
    - [Usage of x1-validator-fetch-total-earnings.js](#usage-of-x1-validator-fetch-total-earningsjs)
  - [manage-api-keys.js](#manage-api-keysjs-1)
    - [Usage of manage-api-keys.js](#usage-of-manage-api-keysjs)
  - [Run Programmatically](#run-programmatically)
- [Configure](#configure)
- [Lint & Test](#lint--test)
- [Private Key Security](#private-key-security)
- [Development](#development)
  - [Architecture and Engineering References](#architecture-and-engineering-references)
- [License](#license)
- [Road Map](#road-map)
- [Donations](#donations)
- [Contributing](#contributing)

---

## Disclaimer

USE AT YOUR OWN RISK: this software is provided "as is", without warranty
of any kind, as its [license](LICENSE) says. It has not been formally
audited and may contain bugs. Its figures come from an X1 rpc endpoint
and from GeckoTerminal, which can be wrong, late or missing: check them
before you rely on them, for your taxes or for anything else.

---

## Screenshot

The two CSV files a run writes, drawn as tables: the rewards, each with
its price and the running totals, and the summary. The run asked the
tests' stand-in X1 endpoint and stand-in GeckoTerminal for its last 30
epochs, so its figures are made up: the same reward each epoch, priced
from made-up hourly candles.

![Validator Rewards with Prices](./readme-images/xnt-rewards-with-prices.png)
![Validator Rewards Analytics](./readme-images/xnt-rewards-analytics.png)

---

## Prerequisites

- A terminal.
- Node 24 or later, from [nodejs.org](https://nodejs.org/), with npm, the
  package manager that comes with it, which installs a project's packages
  and runs the commands its `package.json` names. The repo is built and
  tested with npm 12, on Node 24 and 26.
- git, the version-control program, to clone the repo from GitHub, the
  website that hosts it; the commands install from npm without it
  ([Install](#install)).
- The public key of the validator's vote account.

---

## Install

The script and the key manager install in either of two ways. A clone of
the repo runs each from its top folder, with `node` or npm, and is the
way to change the code. The package on npm gives each as a command,
typed in any folder. Both read your settings and keys from the same
folder, the folder of your own files ([Configure](#configure)).

From a clone: clone the repo, then, from its top folder, install the
packages `package.json` lists, at the versions `package-lock.json` keeps:

```bash
git clone https://github.com/nottoseethesun/x1-validator-analytics.git
cd x1-validator-analytics
npm ci
```

From npm:

```bash
npm install --global x1-validator-analytics
```

`--global` puts the package's two commands on your path ([Run](#run)
names each). When npm's folder for what it installs with `--global` is
one your user cannot write, as with some installs of Node on Linux, npm
stops with `EACCES`;
[npm's docs](https://docs.npmjs.com/resolving-eacces-permissions-errors-when-installing-packages-globally)
say how to give it a folder of your own.

Either way, it installs everything the script needs, including, from
npm, crypto-price-fetchers: its key store, and its GeckoTerminal client,
which prices XNT.

### Api Keys

The script sends no api key today: GeckoTerminal and the X1 endpoint take
none. Should a service that takes one be added, its key is kept in
`api-keys.json`, in the folder of your own files ([Configure](#configure)),
encrypted with a password you
choose, by crypto-price-fetchers' key store, which keeps keys as LP Ranger,
the owner's bot that manages his 9mm V3 liquidity positions, keeps its own.
The shipped `config-example.json` lists the services under `apiKeys`,
and a list in your own `config.json` takes its place; this repo's
`npm run api-keys`, or, installed from npm, the command
`x1-validator-analytics-api-keys`, runs the store's key manager, which
lists their keys, never showing their characters, and saves each one
asked for. A key is never a setting in a file, nor a command-line
argument.

---

## Optional: Verify Download

Shows that your clone is at the commit GitHub has, and that the packages
npm installed are the ones the lockfile names.

git names each commit by a hash of its files and its history, so a
commit's name changes when any of its files does, and two clones at
commits of the same name hold the same files. From the repo's top folder,
these print the commit you have and the commit GitHub has for `main`; the
same 40 characters in both mean you hold the code GitHub holds:

```bash
git rev-parse HEAD
git ls-remote https://github.com/nottoseethesun/x1-validator-analytics.git main
```

`npm ci` downloads every package from npm's registry, checks each against
the hash `package-lock.json` keeps for it, its `integrity`, and stops when
one differs. actionlint and zizmor, the checkers of GitHub Actions
workflow files that the lint runs, the second for security problems, are
downloaded by crypto-price-fetchers' bins `run-actionlint` and
`run-zizmor`, which refuse each unless its SHA-256 is the one that repo
pins.

Installed from npm, `npm install --global` checks each package it
downloads against the hash npm's registry gives for it, and stops when
one differs. Each version from 1.1.0 on is staged on npm by a workflow
of the repo, so npm keeps its provenance, the repository, workflow and
commit that built it, which the package's page on npm's site shows
([Publish to npm](docs/publish-to-npm.md#the-workflow-that-stages-a-version)).

---

## Update

From the repo's top folder, take the newest commit of `main`, then install
the packages its lockfile names:

```bash
git pull
npm ci
```

Installed from npm, take the newest version:

```bash
npm install --global x1-validator-analytics@latest
```

Your `config.json` is in the folder of your own files, outside the
clone and the package's folder, so an update never touches it, and a
newer version's defaults reach you through `config-example.json`, under
the settings your file sets ([Configure](#configure)). A clone that held
your files at its top moves them there once, as Configure says.

---

## Uninstall

From the folder that holds it, delete the repo's folder, and with it the
files the runs wrote there:

```bash
rm -rf x1-validator-analytics
```

Installed from npm, `npm uninstall --global x1-validator-analytics`
removes the package and its commands, in place of that command; the
reports stay where the runs wrote them.

Your settings and keys stay in the folder of your own files
([Configure](#configure)); delete it too to remove them:

```bash
rm -rf ~/.config/x1-validator-analytics
```

---

## Run

The programs are in `bin/end-user/`. Each of the first two sub-sections
below covers one: first an example of how to run it, then what it does,
and, under its Usage, more examples, of the options and cases that take
more. The last shows the use of the script's modules from a program of
your own. In a clone, run the two programs from the repo's top folder,
with `node` or their npm targets, as the examples do. Installed from npm
([Install](#install)), each is a command of its own, typed in any
folder, which reads the paths it is given from that folder, and takes
its flags with no `--` before them:

| In a clone, from its top folder | Installed from npm |
| --- | --- |
| `node bin/end-user/x1-validator-fetch-total-earnings.js`, or `npm start --` | `x1-validator-fetch-total-earnings` |
| `npm run api-keys --` | `x1-validator-analytics-api-keys` |

Each answers `--help` with every option, examples of its common uses and
its exit codes, and [`docs/project-commands.md`](docs/project-commands.md)
lists every command with its flags; `<vote-account>` stands for the vote
account's public key.

### x1-validator-fetch-total-earnings.js

```bash
node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards.csv
```

This writes every reward of a vote account, from its first epoch to the
last one completed. `bin/end-user/x1-validator-fetch-total-earnings.js` needs the vote account's
public key and `--output`, the file it writes the rewards to, a path
read from the folder it runs in, in a folder that exists. It writes the
summary beside that file, named from it, its name with `-analytics`
added: `output/rewards-analytics.csv` here. A file already there is
written over. The files hold your own data, and the repo is public, so
the examples write in `output/`, at the repo's top, where git keeps
nothing but the folder. The run checks that it can write each file
before it asks the chain anything. `npm start -- <options>` runs the
same command line.

Installed from npm, the command `x1-validator-fetch-total-earnings`,
typed in any folder, takes the same flags as every example below, and
reads `--output` from that folder; this writes `rewards.csv`, and the
summary, `rewards-analytics.csv`, there:

```bash
x1-validator-fetch-total-earnings --vote-pubkey <vote-account> --output rewards.csv
```

#### Usage of x1-validator-fetch-total-earnings.js

The rewards of the tax year 2026, every one whose block became final
from 2026-01-01 00:00:00 to 2026-12-31 23:59:59 on this computer's clock:

```bash
node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards-2026.csv --from 2026-01-01 --to 2026-12-31
```

`--from` and `--to` each take a day, `YYYY-MM-DD`, or a date and time,
`YYYY-MM-DD HH:MM:SS`, in 24-hour time, so the last second of a day is
`23:59:59`. A day alone stands for its first second with `--from` and its
last with `--to`, so the command above covers the whole year. A date with
its time holds a space, so it goes in quotes:

```bash
node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards-q4.csv --from "2026-10-01 09:30:00" --to "2026-12-31 23:59:59"
```

Either may be left out: the window then reaches back to the first epoch,
or up to the last epoch completed. Both are read on the
clock of this computer's time zone, unless `--tz`, or `timeZone` in
`config.json` ([Configure](#configure)), names another, in full, as the
[time zone database](docs/glossary.md#time) names it, such as `America/New_York`,
`Europe/Berlin` or `UTC`. An abbreviation, such as `EST`, is refused,
since one abbreviation can stand for several zones. The year 2026 on New
York's clock, wherever the computer is:

```bash
node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards-2026.csv --from 2026-01-01 --to 2026-12-31 --tz America/New_York
```

A reward falls in the window by when the block that paid it became
final, seconds after the block was made, by the owner's rule of
accounting, which counts a transaction in the period in which its block
became final. So a
reward whose block was made in a window's last seconds but became final
after it counts in the next window, and one whose block was made before
a window's start but became final within it counts in that window, dated
when it became final; the run prints a note naming each
([Finality](docs/architecture.md#finality)). The
run prints the window, on the zone's clock and in UTC, and the summary
records it in its `Window` row; the rows give each reward's time in UTC,
in the column `Reward Date (UTC)`. So a reward paid at 2027-01-01
03:00:00 UTC, 2026-12-31 22:00:00 on New York's clock, is in New York's
year 2026, and its row's `Reward Date (UTC)` is `2027-01-01 03:00:00`. A reward before GeckoTerminal's X1
candles start has no price ([Prices](#prices)). `--from` and `--to` do
not go with `--epochs`, typed or set in `config.json`.
[The Window](docs/architecture.md#the-window) says how the run finds the
window's epochs, and how it reads a time the clock skips or shows twice
on the days it springs forward and falls back.

The last 20 epochs only, with each step logged:

```bash
node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/last-20-epochs.csv --epochs 20 --verbose
```

Every reward, with JSON files too, beside `--output`: all of it in
`output/rewards.json`, and the summary in
`output/rewards-analytics.json`. With `--json`, an `--output` that ends
in `.json` is refused, since the JSON would go to that file:

```bash
node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards.csv --json
```

### manage-api-keys.js

```bash
npm run api-keys
```

This lists each key your `config.json` names, in the folder of your own
files ([Configure](#configure)), or, with none there, the shipped
`config-example.json`, saved or not, never
showing its characters, and asks for each one not saved: `npm run
api-keys` runs `bin/end-user/manage-api-keys.js`, the key manager. The script
sends no key today, so it lists none. Installed from npm,
`x1-validator-analytics-api-keys` does the same, in any folder, and
takes the same commands as every example below, with no `--`, such as
`x1-validator-analytics-api-keys check-password`.

#### Usage of manage-api-keys.js

A program that opens the keys, the key manager among them, takes the
key store's password from the environment variable `API_KEYS_PASSWORD`
when it holds one, and asks for it only when it does not;
[`docs/engineering.md`](docs/engineering.md) says how a terminal can keep
it there.

Whether the password in `API_KEYS_PASSWORD` opens every saved key, by
its exit code, 0 when it does; while no key is saved, any password does.
Run with no `API_KEYS_PASSWORD` set, it says so and ends with exit code 1:

```bash
npm run api-keys -- check-password
```

Its commands, with examples and its exit codes:

```bash
npm run api-keys -- --help
```

### Run Programmatically

The modules the script runs, from the window of time to the reports, are
also the npm package x1-validator-analytics, for a program of your own;
[The Modules](docs/architecture.md#the-modules) names those it exports.
[`docs/run-programmatically.md`](docs/run-programmatically.md) shows the
package's use: the install, and an example program for each use.

---

## Configure

The script runs as it comes. Its settings are the shipped defaults, in
`config-example.json` at the top of the clone, or of the installed
package, which holds every setting, with
your `config.json` laid over them: each setting there takes the place of
the same one, and a run without one takes the shipped defaults, with a
notice that names where it would be.

Your files, `config.json` and the key store's `api-keys.json`
([Api Keys](#api-keys)), are in the folder of your own files, in your
home: `~/.config/x1-validator-analytics/`, or `x1-validator-analytics/`
in the folder the environment variable `XDG_CONFIG_HOME` names, as the XDG
Base Directory Specification has it ([Files and Security](docs/glossary.md#files-and-security)).
Git and an update leave that folder as it is. To change a setting, make
the folder, copy `config-example.json` to `config.json` there, and edit
the copy; from the repo's top folder:

```bash
mkdir -p ~/.config/x1-validator-analytics
cp config-example.json ~/.config/x1-validator-analytics/config.json
```

Installed from npm, the copy is made from the package's folder, which
`npm root --global` gives the folder of:

```bash
mkdir -p ~/.config/x1-validator-analytics
cp "$(npm root --global)/x1-validator-analytics/config-example.json" ~/.config/x1-validator-analytics/config.json
```

A clone of an earlier version kept `config.json` and `api-keys.json` at
its top, where no program reads them now. While the clone holds either,
each program but a help stops, naming the program that moves them. From
the repo's top folder, it moves each file to the same path in the folder
of your own files, or, when either is there already, moves none and
names each, so you keep the one you want:

```bash
node bin/migrate-to-config-under-home-dir.js
```

Each file is checked against its JSON
Schema, a description of the keys the file may hold and the kind of value
each takes, before the script takes any setting: a key the script does
not read, a value of the wrong kind, or a setting the shipped defaults
leave out stops the run, with every problem listed, one line each.

A token on X1 is named by its mint, the address of the account that
issues it, as on Solana.

| Setting | What it sets | Default | Option that overrides it |
| ------- | ------------ | ------- | ------------------------ |
| `rpcUrl` | the X1 rpc endpoint to ask | `https://rpc.mainnet.x1.xyz` | `--rpc-url` |
| `requestTimeoutSeconds` | how long each request to the X1 endpoint may take, its whole answer included: a whole number of seconds from 1 to 2147483, the longest time limit Node's timers keep | 30 | — |
| `liquidityPoolAddress` | the pool whose hourly candles on GeckoTerminal price XNT | XDEX's WXNT / USDC.X, `CAJeVEoSm1QQZccnCqYu9cnNF7TTD2fcUA3E5HQoxRvR` | `--liquidity-pool-address` |
| `xntTokenAddress` | the mint of wrapped XNT, one side of that pool | `So11111111111111111111111111111111111111112` | — |
| `usdStablecoinAddress` | the mint of the USD stablecoin on the pool's other side | USDC.X, `B69chRzqzDCmdB5WYB8NRu5Yv5ZA95ABiZcdzCgGm9Tq` | — |
| `geckoTerminalApiUrl` | GeckoTerminal's api address | `https://api.geckoterminal.com/api/v2` | — |
| `geckoTerminalNetwork` | GeckoTerminal's name for X1 | `x1-network` | — |
| `verbose` | whether to log each step | `false` | `--verbose`, or `--no-verbose` to turn it off |
| `epochs` | how many epochs to read, back from the last one completed; every epoch when `null`; not with `--from` or `--to` | `null` | `--epochs` |
| `timeZone` | the time zone on whose clock `--from` and `--to` are read, named in full, such as `America/Chicago`, or `UTC`; this computer's own when `null` | `null` | `--tz` |
| `apiKeys` | the services whose keys the key store keeps | none | — |

---

## Lint & Test

The gate, LP Ranger's, runs the lint, the tests and the security audits,
and must pass before every commit and push. The lint runs ESLint, which
checks JavaScript against rules; markdownlint, which checks the form of
Markdown files; the check of Prettier, a program that formats code;
actionlint; zizmor; and knip, which finds files nothing uses. From the
repo's top folder, after the install:

```bash
npm run lint      # the linters above
npm test          # the tests, on Node's test runner
npm run check     # the whole gate, as CI runs it
```

The tests ask nothing outside your computer: the script runs against a
stand-in X1 endpoint and a stand-in GeckoTerminal served locally.
[`docs/engineering.md`](docs/engineering.md#tests) describes the tests.

---

## Private Key Security

The script holds no private key: it reads a vote account's rewards, which
anyone can read from the chain, and writes files. It needs only the vote
account's public key.

No api key is sent today. Should one be added, it is kept as
[Api Keys](#api-keys) describes: encrypted in `api-keys.json` by
AES-256-GCM with a key made from your password by PBKDF2-SHA512 at
600,000 rounds, as LP Ranger keeps its keys, with the password kept
nowhere on disk.

---

## Development

The repo follows the coding standards of LP Ranger: its `CLAUDE.md` and
everything under its `docs/claude/`.

### Architecture and Engineering References

The `docs/` folder holds seven references:

- [`docs/architecture.md`](docs/architecture.md): how the script works.
- [`docs/price-determination-rules.md`](docs/price-determination-rules.md):
  how the script decides each reward's price.
- [`docs/engineering.md`](docs/engineering.md): the files, the gates, the
  tests and CI: the checks GitHub runs, through its GitHub Actions
  service, on each pull request and each push to `main`.
- [`docs/glossary.md`](docs/glossary.md): the basic tools and terms the
  docs use.
- [`docs/project-commands.md`](docs/project-commands.md): every command,
  with its flags and an example.
- [`docs/run-programmatically.md`](docs/run-programmatically.md): the
  package's use from a program of your own, with an example program for
  each use.
- [`docs/publish-to-npm.md`](docs/publish-to-npm.md): how the owner
  publishes the package to npm, and the system test of its install.

---

## License

Licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) for
the full text.

---

## Road Map

The repo lists no planned work yet, and no bug is known.

---

## Donations

The owner takes donations for his projects at the address in
[LP Ranger's Donations](https://github.com/nottoseethesun/lp-ranger#donations).

---

## Contributing

Fork me on GitHub. Contributions are welcome, and any contribution is
subject to the license in the [LICENSE](LICENSE) file. Bug reports and
ideas go in the
[Issues](https://github.com/nottoseethesun/x1-validator-analytics/issues)
tab.

To be accepted for pull request:

- All tests must pass: `npm run check` ([Lint & Test](#lint--test)).
- Any major new functionality must have a test among the repo's tests,
  on Node's test runner.
- All code must be modular: each function's cyclomatic complexity, the
  number of paths through it, at most 17, as the lint holds it.
