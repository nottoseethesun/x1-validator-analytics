# Glossary

The basic tools and terms that the docs, the helps and the comments of
x1-validator-analytics use: the programs the repo is built and checked
with, the packages npm installs for it, the services the script asks, and
the terms of X1, of prices and of time. A part of this repo of its own is
introduced in the doc that is its home:
[The Modules](architecture.md#the-modules) lists the modules, and
[Test Helpers](engineering.md#test-helpers) the helpers of the tests.

---

## Table of Contents

- [Programs and Platforms](#programs-and-platforms)
- [Packages npm Installs](#packages-npm-installs)
- [Services the Script Asks](#services-the-script-asks)
- [Terms](#terms)
  - [X1 and XNT](#x1-and-xnt)
  - [Prices](#prices)
  - [Time](#time)
  - [JavaScript](#javascript)
  - [Files and Security](#files-and-security)
  - [The Owner's Projects](#the-owners-projects)

---

## Programs and Platforms

Each is a program or a website of an outside party, with which the repo
is built, kept and checked.

- **Node** (Node.js): a program that runs JavaScript outside a browser.
  The script, the key manager and the tests run on it, on the two major
  versions the repo supports
  ([CI and Branch Protection](engineering.md#ci-and-branch-protection)).
  **LTS** (long-term support) is Node's name for the even-numbered major
  versions it keeps fixing longest. **Node's test runner**, `node --test`,
  runs the tests.
- **npm**: Node's package manager, which comes with Node. It installs the
  packages a `package.json` names, from the **npm registry**, the service
  that keeps them, and runs the commands a `package.json` names, each an
  **npm target**, as `npm run <target>`
  ([`docs/project-commands.md`](project-commands.md) lists this repo's).
  `package-lock.json`, the **lockfile**, records the exact version of
  each package npm installed, with a hash of its files. A package's
  **`exports`**, in its `package.json`, names the files of it that
  another program may import, each by a path after the package's name. **npm audit** is
  npm's check of the installed packages against the known
  vulnerabilities the registry lists. A package's **install script** is
  a script npm runs as it installs the package
  ([npm 12](engineering.md#npm-12) says which ones npm 12 runs).
- **git**: a version-control program, which keeps a repo's history. A
  **commit** records a change, a **branch** is a line of commits, and a
  **push** sends commits to another copy of the repo, such as the one a
  website that hosts repos keeps. A **hook** is a point at which git runs
  a script, such as before a commit.
- **GitHub**: the website that hosts the repo, and keeps the copy that
  pushes go to. A **pull request** asks to merge a branch into the main
  branch, `main`. **GitHub Actions** runs a repo's **workflows**, the
  files in `.github/workflows/`, each made of jobs. **CI** (continuous
  integration) is the run of
  [the gate](engineering.md#the-gate-npm-run-check) on GitHub, by the
  workflows [CI and Branch Protection](engineering.md#ci-and-branch-protection)
  lists. An **action** is code a workflow's step runs, named by its
  repository and a tag or a commit.
- **A shell**: the program that reads the commands typed in a terminal,
  and starts the programs they name, passing each its **environment
  variables**, named values such as `TZ`, which names a time zone
  ([Time](#time)). **bash** is the shell most Linux computers come with;
  **zsh** is macOS's default, which other computers may lack.
- **actionlint**: rhysd's program that checks GitHub Actions' workflow
  files for mistakes. **zizmor**: zizmorcore's program that checks them
  for security problems, each with a severity: informational, low,
  medium or high. Each is published as one archive for each system, and
  the lint runs its official release ([Lint](engineering.md#lint)).
- **nvm** (Node Version Manager): a shell script that installs releases
  of Node from nodejs.org, Node's website, and switches a terminal
  between them. It keeps the archive of each release it downloads in
  `~/.nvm/.cache/bin/`, where the system test looks for the release of
  Node it copies into a container
  ([The System Test](publish-to-npm.md#the-system-test)).
- **LXD**: Canonical's manager of system containers on Linux. A
  **container** is a computer of its own, with its own system and files,
  run on this computer's Linux kernel. **Ubuntu** is Canonical's Linux
  system; the system test launches its containers from Ubuntu 24.04's
  image, an LTS (long-term support) release
  ([The System Test](publish-to-npm.md#the-system-test)).

---

## Packages npm Installs

Each is an outside party's npm package, which `npm ci` installs: first
those the script runs with, then those that check the repo.

- **@solana/web3.js**, of the Solana Foundation: a library for the
  json-rpc api of a Solana node ([X1 and XNT](#x1-and-xnt)), which an X1
  node answers too. The script asks the X1 endpoint through it.
- **commander**: parses a command line and writes its help. The script is
  declared with it, so the options its help lists come from the
  declaration it parses.
- **Ajv**, of the ajv-validator project: checks JSON against a JSON
  Schema ([Files and Security](#files-and-security)). It comes with
  crypto-price-fetchers, whose reader of settings files runs it.
- **moment**: reads and writes dates. The script writes each reward's
  date, and the summary's range of dates, in UTC with it.
- **csv-stringify**: turns rows into CSV text, for the CSV files.
- **ESLint**: checks JavaScript against rules. **Prettier**: formats
  code. **markdownlint**: checks the form of Markdown files. **knip**:
  finds files nothing uses. **secretlint**: looks for keys and
  credentials in files. **husky**: runs scripts at git's hooks.
  [Lint](engineering.md#lint) and
  [Security Audits](engineering.md#security-audits) say how the gate
  runs each, and how husky runs the lint before each commit.

---

## Services the Script Asks

The script asks two services, and sends neither an api key.

- **An X1 rpc endpoint**: an X1 node's json-rpc api
  ([X1 and XNT](#x1-and-xnt)), which the script asks for the vote
  account, the epochs, each epoch's reward and the times of blocks, and,
  at a window's ends, the newest final slot, whole blocks with the votes
  they carry, and each validator's stake
  ([Finality](architecture.md#finality)).
  `rpcUrl`, in `config.json`, names the one it asks
  ([Configure](../README.md#configure)).
- **GeckoTerminal**: a service that lists the pools of decentralized
  exchanges, with each pool's prices and candles ([Prices](#prices)).
  The script asks its public api for the candles that price XNT
  ([Prices](architecture.md#prices) says which).

---

## Terms

The terms of X1, of prices and of time that the docs use, then those of
the code, of the files and of the owner's projects.

### X1 and XNT

X1 is the blockchain whose rewards the script reads; these terms name
its parts, each after those it rests on.

- **X1**: a blockchain built from the code of **Solana**, another
  blockchain. Its coin is **XNT**, which has nine decimal places; a
  **lamport** is its smallest unit, a billionth of an XNT, named as
  Solana's smallest unit is.
- **An X1 node**: a computer that runs X1's program, which keeps a copy
  of the chain and answers requests about it. It is no relation of Node,
  the program that runs JavaScript
  ([Programs and Platforms](#programs-and-platforms)).
- **Account**: a record on the chain that holds XNT and a program's
  data. Its address is its **public key**: 32 bytes, written in
  **base58**, text of the 58 letters and digits that leave out 0, O, I
  and l.
- **Token**: an asset other than the chain's coin, which a program on
  the chain issues and keeps the balances of. Its **mint** is the
  account that issues it, whose address names the token.
- **Block** and **slot**: a block is a batch of the chain's
  transactions, the changes to its accounts that people and programs
  ask for. X1 divides time into slots, each less than half a second
  long, in which one node, the slot's leader, may make one block. A block
  names the block before it, its **parent**, so the blocks form one
  line, and a slot in which no block was made is **skipped**. A block's
  **block time** is the time the chain records for it, from the clocks
  of the nodes that voted on it, in unix time ([Time](#time)).
- **Epoch**: a span of slots, 216,000 on X1, save its first 13 epochs, 0
  to 12, which were shorter. Epochs 17 to 476 took from 21.7 to 25.5
  hours each, as the live chain showed on 2026-12-15.
- **Validator**: an X1 node that votes on the blocks it checks and makes
  blocks in the slots it leads, for which the chain pays rewards. Its
  votes go to its **vote account**, by whose public key the script names
  it (`--vote-pubkey`).
- **Inflation reward**: the new XNT the chain issues once an epoch, paid
  to the **stake** delegated to each validator: XNT its holders delegate
  to the validator, each in a stake account. A validator's vote account
  receives its **commission**, the percentage of its stakers' rewards it
  keeps, which it sets. The script reads the vote account's reward, so a
  validator whose commission is 0% has a reward of 0 in each epoch
  ([A Run](architecture.md#a-run) says how a run counts it).
- **Final block**: a block is final, or finalized, once validators
  holding more than two thirds of the stake have finalized it: made it,
  or a later block, their **root**, the newest slot a validator will
  never leave for another line of blocks. Each vote a validator sends,
  which a later block carries, names its root. A request to an X1 node
  can name a **commitment**, the blocks it may answer from: `finalized`,
  final blocks only, which the node takes when a request names none;
  `confirmed`, blocks that validators holding more than two thirds of the
  stake have voted for, final or not; or `processed`, the newest blocks
  the node has, which the chain may still drop.
  [Finality](architecture.md#finality) says how a run uses them.
- **Rollback**: a restart of a chain from an earlier block, which drops
  the blocks made after it; the chain then makes new blocks from there.
- **json-rpc**: a way to call a program's functions over http with JSON
  ([Files and Security](#files-and-security)): each request names a
  method, such as `getInflationReward`, with its parameters, and the
  answer holds the method's result, or an error with a code. A Solana
  node's **json-rpc api** is the set of methods it answers, which an X1
  node keeps.

### Prices

The script prices each reward in USD from a pool's candles; these terms
name what that takes.

- **Decentralized exchange**: a set of programs on a blockchain in which
  people swap one token for another, from its **pools**: each pool holds
  two tokens that people swap for each other, and has its own price.
  **XDEX** is a decentralized exchange on X1.
- **WXNT**, wrapped XNT: a token that holds XNT one for one, so that a
  pool can hold XNT as it holds any token.
- **Stablecoin**: a token meant to keep the price of one unit of a
  currency. **USDC.X** is a USD stablecoin on X1, which the script takes
  at $1.
- **Candle**: one market's trades over one period, such as an hour,
  summed up from its open time: the first price (open), the highest
  (high), the lowest (low), the last (close), and how much traded
  (volume).

### Time

A reward's time, and the window of time a run reads, are moments on a
clock; these terms name the clocks.

- **UTC** (Coordinated Universal Time): the world's time standard, whose
  clock no season sets ahead or back. **Unix time** counts the seconds
  since 1970-01-01 00:00:00 UTC.
- **Time zone**: the clock of a region, set at an offset from UTC that
  can change in the course of a year. The **time zone database**, which
  IANA, the body that coordinates the internet's shared names and
  numbers, keeps, records each zone's offsets and the days they change,
  and names each zone by an area and a city, such as `America/Chicago`.
  **Daylight saving time** is the part of the year in which a zone's
  clock is set ahead, most often by an hour: the clock **springs
  forward** as it starts, skipping the times between, and **falls back**
  as it ends, showing those times twice.
- **24-hour time**: hours counted from 00 to 23, so a day's last second
  is 23:59:59, and 11:59:59 is a second before noon.
- **Intl**: JavaScript's own formatting of dates and numbers, built into
  Node with a copy of the time zone database.

### JavaScript

The repo's code is JavaScript; these terms name the parts of the
language the docs refer to.

- **ES modules**: JavaScript's standard form of files, each of which
  imports the names it uses from others and exports its own. The repo's
  code is written in it. Node reads a file whose name ends in `.mjs` as
  an ES module.
- **BigInt**: JavaScript's whole number of any size, which keeps an
  amount of lamports exactly. A **float**, JavaScript's usual number, is
  64 bits long, which caps the digits it keeps
  ([Amounts](architecture.md#amounts) says what that means for XNT).

### Files and Security

The script reads JSON and writes CSV and JSON; these terms name those
forms, where the user's files are kept, and the means that keep the
repo's files and keys safe.

- **JSON**: a text form of data made of keys and their values, lists,
  text, numbers, `true`, `false` and `null`. The settings files and the
  JSON reports are written in it. A **JSON Schema** is a standard
  description, in JSON, of the keys a JSON file may hold and the kind of
  value each takes.
- **XDG Base Directory Specification**: freedesktop.org's standard of the
  folders in a user's home that keep programs' files, which most
  command-line tools on Linux and macOS follow: settings in the folder the
  environment variable `XDG_CONFIG_HOME` names, or in `~/.config` when it
  names none. The programs keep the user's `config.json` and
  `api-keys.json` in `x1-validator-analytics/` there.
- **CSV**: a text file of rows, whose values are set apart by commas,
  which a spreadsheet opens. A **BOM** (byte order mark) is three bytes
  at the start of a text file that tell a program, such as a
  spreadsheet, that the text is UTF-8, the most common encoding of
  Unicode text.
- **Http status**: the number that opens a service's answer to a web
  request and says how the request went: 200 when it went well, 401
  when the service refuses it as one it does not allow, 429 when it
  refuses it as one too many, and 500 or above when the service failed.
- **Api key**: the secret a service gives its customer, to send with
  each request. No character of one is ever shown.
- **SHA-256**: a function that gives a fingerprint of a file's contents,
  64 hexadecimal digits long, which any change to the file changes.
  **SHA-512** gives one twice as long.
- **AES-256-GCM**: a standard cipher, which encrypts data with a key of
  256 bits and detects any change made to what it encrypted. **PBKDF2**:
  a standard function that makes a key from a password by hashing it many
  times, so that each guess at the password costs as many hashings.
- **EVM chain**: a blockchain that runs Ethereum's virtual machine, such
  as PulseChain ([The Owner's Projects](#the-owners-projects)). It
  writes an address as `0x` and 40 hexadecimal digits. **EIP-55** is the
  form of such an address in which the mix of capital and small letters
  is a checksum of it.

### The Owner's Projects

The owner, nottoseethesun on GitHub, keeps this repo and the projects
below, which share code and coding standards with it.

- **crypto-price-fetchers**: the owner's repo of code his projects share,
  which this repo installs from npm.
  [crypto-price-fetchers](architecture.md#crypto-price-fetchers) lists
  what this repo takes from it.
- **LP Ranger**: the owner's bot that manages his liquidity positions:
  tokens he keeps in the pools of **9mm**, a decentralized exchange on
  PulseChain, for traders to swap against, for a share of their fees.
  Its rules are the coding standards of his projects.
- **PulseChain**: a blockchain built from Ethereum's code, an EVM chain
  ([Files and Security](#files-and-security)).
- **pulsechain-analytics** and **pulsechain-validator-analytics**: the
  owner's other projects that install crypto-price-fetchers: tools for
  questions about PulseChain, and for the payments made to his PulseChain
  validators.
