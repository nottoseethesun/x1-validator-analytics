# X1 Blockchain Validator Analytics

![An android, inspired by Isaac Asimov's "Easy" robot, in a formal black tuxedo with a bow tie and metallic hands stands with glowing blue eyes, projecting a scanning beam into a continuous stream of luminous blue holographic code, text, and floating data panels in a dark high-tech interior lit by blue neon. His silver hair is swept back from a smooth, pale face, and the side of his head and his neck are bare, dark machinery. In Asimov's story "Galley Slave" (Galaxy Science Fiction, 1957), Easy (EZ-27) is a robot that proofreads books for a university; this android analyzes the data of an X1 validator instead.](./assets/images/easy-the-android-analyzes-the-validator-data_1280-640.jpeg "X1 Blockchain Validator Analytics")

*An android, inspired by Isaac Asimov's "Easy" robot, in a formal black tuxedo with a bow tie and metallic hands stands with glowing blue eyes, projecting a scanning beam into a continuous stream of luminous blue holographic code, text, and floating data panels in a dark high-tech interior lit by blue neon. His silver hair is swept back from a smooth, pale face, and the side of his head and his neck are bare, dark machinery. In Asimov's story "Galley Slave" (Galaxy Science Fiction, 1957), Easy (EZ-27) is a robot that proofreads books for a university; this android analyzes the data of an X1 validator instead.*

[![Lint (JS+MD)](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-analytics/ci.yml?branch=main&label=lint)](https://github.com/nottoseethesun/x1-validator-analytics/actions/workflows/ci.yml)
[![Tests (Node 24/26)](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-analytics/ci.yml?branch=main&label=tests)](https://github.com/nottoseethesun/x1-validator-analytics/actions/workflows/ci.yml)
[![Security Audit](https://img.shields.io/github/actions/workflow/status/nottoseethesun/x1-validator-analytics/security-audit.yml?branch=main&label=security)](https://github.com/nottoseethesun/x1-validator-analytics/actions/workflows/security-audit.yml)

## Overview

A script that reads what an X1 validator has earned: every inflation
reward its vote account received, each priced in USD at its own time,
written to a CSV file with running totals, and a summary to a second
file. X1 is a blockchain built from Solana's code, and XNT its coin.

The script, `bin/end-user/fetch-total-validator-earnings.js`, runs on Node, the
program that runs JavaScript outside a browser. It asks an X1 rpc
endpoint, the json-rpc api of an X1 node, for each epoch's reward and the
time of the block that paid it, and GeckoTerminal, a service that lists
the pools of decentralized exchanges with their prices and candles, for
XNT's price at that hour. The repo's owner, nottoseethesun on GitHub,
uses it for his own validator's books.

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

The programs you run from a terminal are in `bin/end-user/`. Each has
a sub-section below; [Run](#run) shows each at work.

#### fetch-total-validator-earnings.js

The script: it reads every inflation reward of a vote account, prices
each in USD at its own time, and writes the rewards to a CSV file with
running totals, and a summary to a second file.

#### manage-api-keys.js

The key manager of crypto-price-fetchers, the owner's repo of code his
projects share, which [Install](#install) brings: it lists the api keys
the top `config.json` names, saved or not, never showing a key's
characters, and
saves each key typed, encrypted with your password. The script sends no
key today, so the list is empty.

## Table of Contents

- [Overview](#overview)
  - [Prices](#prices)
  - [The Scripts](#the-scripts)
    - [fetch-total-validator-earnings.js](#fetch-total-validator-earningsjs)
    - [manage-api-keys.js](#manage-api-keysjs)
- [Disclaimer](#disclaimer)
- [Screenshot](#screenshot)
- [Prerequisites](#prerequisites)
- [Install](#install)
  - [Api Keys](#api-keys)
- [Optional: Verify Download](#optional-verify-download)
- [Update](#update)
  - [Versions of crypto-price-fetchers](#versions-of-crypto-price-fetchers)
- [Uninstall](#uninstall)
- [Run](#run)
  - [fetch-total-validator-earnings.js](#fetch-total-validator-earningsjs-1)
    - [Usage of fetch-total-validator-earnings.js](#usage-of-fetch-total-validator-earningsjs)
  - [manage-api-keys.js](#manage-api-keysjs-1)
    - [Usage of manage-api-keys.js](#usage-of-manage-api-keysjs)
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
  website that hosts it.
- The public key of the validator's vote account.

---

## Install

Clone the repo, then, from its top folder, install the packages
`package.json` lists, at the versions `package-lock.json` keeps:

```bash
git clone https://github.com/nottoseethesun/x1-validator-analytics.git
cd x1-validator-analytics
npm ci
```

It installs everything the script needs, including, from GitHub,
crypto-price-fetchers: its key store, and its GeckoTerminal client, which
prices XNT.

### Api Keys

The script sends no api key today: GeckoTerminal and the X1 endpoint take
none. Should a service that takes one be added, its key is kept in
`api-keys.json` here, which git ignores, encrypted with a password you
choose, by crypto-price-fetchers' key store, which keeps keys as LP Ranger,
the owner's bot that manages his 9mm V3 liquidity positions, keeps its own.
The top `config-example.json` lists the services under `apiKeys`, and a
list in your own `config.json` beside it takes its place; this repo's
`npm run api-keys` runs the store's key manager, which lists their keys,
never showing their characters, and saves each one asked for. A key is
never a setting in a file, nor a command-line argument.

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

`npm ci` checks every package it downloads from npm's registry against
the hash `package-lock.json` keeps for it, its `integrity`, and stops when
one differs. crypto-price-fetchers comes from GitHub instead, at the
commit the lockfile names. actionlint, the checker of GitHub Actions
workflow files that the lint runs, is downloaded by crypto-price-fetchers'
bin `run-actionlint`, which refuses it unless its SHA-256 is the one that
repo pins.

---

## Update

From the repo's top folder, take the newest commit of `main`, then install
the packages its lockfile names:

```bash
git pull
npm ci
```

Your `config.json` is yours alone: git ignores it, so `git pull` never
touches it, and a newer commit's defaults reach you through
`config-example.json`, under the settings your file sets.

### Versions of crypto-price-fetchers

crypto-price-fetchers is installed straight from its GitHub project,
rather than from npm's registry, at the commit the lockfile names, so
this step is optional. `package.json` names it with a ref:
`#main`, its main branch, which this repo follows, or `#semver:*`, its
latest release, its highest version tag. `package-lock.json` keeps the
commit the ref named when the lockfile was made, and `npm ci` installs
that commit.

crypto-price-fetchers also holds the tool that moves it: its versions
tool, which this repo runs as `npm run github-project-deps`. It sets the
ref, then makes `package-lock.json` again from a fresh `node_modules`. If
the install fails, `package.json` and `package-lock.json` go back as they
were, and `node_modules` is installed again from them. The newest commit
of main:

```bash
npm run github-project-deps -- main
```

The latest release:

```bash
npm run github-project-deps -- release
```

No release can be installed yet: every release of crypto-price-fetchers,
the newest being 1.3.0, came before its `package.json`, so `release`
fails, and the files go back as they were. It works once a release with a
`package.json` is tagged.

---

## Uninstall

From the folder that holds it, delete the repo's folder, and with it the
files the runs wrote there:

```bash
rm -rf x1-validator-analytics
```

---

## Run

The programs are in `bin/end-user/`. Each sub-section below covers one: first an
example of how to run it, then what it does, and, under its Usage, more
examples, of the options and cases that take more. Run them from the
repo's top folder. The script's command line
answers `--help` with every option, examples of its common uses and its
exit codes, and [`docs/project-commands.md`](docs/project-commands.md)
lists every command with its flags; `<vote-account>` stands for the vote
account's public key.

### fetch-total-validator-earnings.js

```bash
node bin/end-user/fetch-total-validator-earnings.js --vote-pubkey <vote-account>
```

This writes every reward of a vote account, from its first epoch to the
last one completed. `bin/end-user/fetch-total-validator-earnings.js` needs only the vote account's
public key. It writes the rewards to
`output/csv/xnt_rewards_with_prices.csv`, unless `--output` or
`config.json` names another file, and the summary to
`output/csv/xnt_rewards_analytics.csv`, always by that name, in the folder
it runs in, the repo's top. The files hold your own data, and the repo is
public, so git keeps nothing in `output/` but its folders, and a run in a
folder without them stops before it asks the chain anything.
`npm start -- <options>` runs the same command line.

#### Usage of fetch-total-validator-earnings.js

The last 20 epochs only, with each step logged:

```bash
node bin/end-user/fetch-total-validator-earnings.js --vote-pubkey <vote-account> --epochs 20 --verbose
```

Every reward, with JSON files too: all of it in
`output/json/xnt_rewards.json`, and the summary in
`output/json/xnt_rewards_analytics.json`:

```bash
node bin/end-user/fetch-total-validator-earnings.js --vote-pubkey <vote-account> --json
```

### manage-api-keys.js

```bash
npm run api-keys
```

This lists each key the top `config.json` names, saved or not, never
showing its characters, and asks for each one not saved: `npm run
api-keys` runs `bin/end-user/manage-api-keys.js`, the key manager. The script
sends no key today, so it lists none.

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

---

## Configure

The script runs as it comes. Its settings are the shipped defaults, in
`config-example.json` at the repo's top, which holds every setting, with
`config.json`, in the folder it runs in, laid over them: each setting
there takes the place of the same one, and a folder without one gives the
shipped defaults, with a notice. To change a setting, copy
`config-example.json` to `config.json` in that folder and edit the copy.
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
| `outputFile` | the main CSV file to write, a path from the folder the script runs in | `output/csv/xnt_rewards_with_prices.csv` | `--output` |
| `verbose` | whether to log each step | `false` | `--verbose`, or `--no-verbose` to turn it off |
| `epochs` | how many epochs to read, back from the last one completed; every epoch when `null` | `null` | `--epochs` |
| `apiKeys` | the services whose keys the key store keeps | none | — |

---

## Lint & Test

The gate, LP Ranger's, runs the lint, the tests and the security audits,
and must pass before every commit and push. The lint runs ESLint, which
checks JavaScript against rules; markdownlint, which checks the form of
Markdown files; the check of Prettier, a program that formats code;
actionlint; and knip, which finds files nothing uses. From the repo's top
folder, after the install:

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

The `docs/` folder holds four references:

- [`docs/architecture.md`](docs/architecture.md): how the script works.
- [`docs/price-determination-rules.md`](docs/price-determination-rules.md):
  how the script decides each reward's price.
- [`docs/engineering.md`](docs/engineering.md): the files, the gates, the
  tests and CI: the checks GitHub runs, through its GitHub Actions
  service, on each pull request and each push to `main`.
- [`docs/project-commands.md`](docs/project-commands.md): every command,
  with its flags and an example.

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
