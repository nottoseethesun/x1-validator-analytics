# x1-validator-analytics — System Architecture

x1-validator-analytics reads what an X1 validator has earned: every
inflation reward its vote account received, or those of a window of time,
such as a tax year, each priced in USD at its own time, written to a CSV
with running totals, an analytics summary, and, when asked, JSON. It is one script that runs on Node, the program that runs
JavaScript outside a browser.

Two companion references sit alongside this one:

- [`docs/engineering.md`](engineering.md): the files on disk, the gates,
  the tests and CI, the checks GitHub, the website that hosts the repo,
  runs on each pull request and each push to `main`.
- [`docs/project-commands.md`](project-commands.md): every command,
  those the repo's `package.json` gives npm, Node's package manager, to run
  and those run with `node` or `source`, with its flags.

---

## Table of Contents

- [The Modules](#the-modules)
  - [The Commands](#the-commands)
- [A Run](#a-run)
- [The Window](#the-window)
  - [The Options](#the-options)
  - [The Zone](#the-zone)
  - [The First and Last Second](#the-first-and-last-second)
  - [Finality](#finality)
  - [The Epochs in the Window](#the-epochs-in-the-window)
- [Prices](#prices)
- [Amounts](#amounts)
- [The User's Files](#the-users-files)
  - [Files Left in a Clone](#files-left-in-a-clone)
- [Api Keys](#api-keys)
- [crypto-price-fetchers](#crypto-price-fetchers)
- [Technology Choices](#technology-choices)

---

## The Modules

A run goes through these modules, from the settings to the reports. Prices
come from GeckoTerminal, a service that lists the pools of decentralized
exchanges with their prices and candles, through the client of
crypto-price-fetchers, the owner's repo of code his projects share, which
this repo installs ([crypto-price-fetchers](#crypto-price-fetchers)).

| Module | What it does |
| ------ | ------------ |
| `bin/end-user/x1-validator-fetch-total-earnings.js` | The command line, declared with commander, the package that parses a command line and writes its help: reads the settings, asks the chain for each epoch's reward, prices them, and writes the reports. `--help` lists its options, with examples and its exit codes. Installed from npm, it is the command `x1-validator-fetch-total-earnings` ([The Commands](#the-commands)). |
| `settings/configLoader.js` | The settings: the user's `config.json`, over the shipped defaults in `config-example.json`, each checked against its JSON Schema. |
| `settings/own-folder.js` | The folder of the user's own files, in the home folder, which holds the user's `config.json` and `api-keys.json` ([The User's Files](#the-users-files)). |
| `settings/public-key.js` | A public key, as X1 writes an address: 32 bytes in base58, the kind of value the options and settings that hold one share. |
| `settings/time-zone.js` | The clock of a time zone, and, for a program of one's own, crypto-price-fetchers' `canonicalTimeZone`, which reads a zone's name, and the name Node reads for this computer's zone ([The Window](#the-window)). |
| `settings/time-window.js` | The window of time `--from` and `--to` give, read on a zone's clock into its first and last second ([The Window](#the-window)). |
| `rewards/epochs.js` | Each epoch's reward, from the chain, with the time of the block that paid it, or when that block became final ([Finality](#finality)): every epoch, the last ones `--epochs` asks for, or those of the window. |
| `rewards/finality.js` | When a block became final, from the votes the chain records, at the window's ends ([Finality](#finality)). |
| `rewards/chain-requests.js` | The requests every step of a reading shares: the commitment `finalized`, a failed request asked again, and a block's time. |
| `rewards/xnt-price.js` | XNT's USD price at a time, from GeckoTerminal, through crypto-price-fetchers' GeckoTerminal client. |
| `rewards/xnt-amount.js` | Amounts of XNT, exact to the lamport. |
| `rewards/rewards.js` | The report's rows, with their running totals. |
| `reports/summary.js` | The run's summary, for the console, the analytics CSV and the analytics JSON. |
| `reports/report-files.js` | The files a run writes beside the main CSV that `--output` names, each named from it ([A Run](#a-run)). |
| `reports/csvWriter.js`, `reports/jsonWriter.js` | The reports. |

`package.json`'s `exports` name the modules a program of one's own may
import from the npm package x1-validator-analytics: those of the window,
the epochs, the amounts, the rows, the summary and the reports, all but
the command line, the settings, the public key, the prices, the names of
the files the script writes beside `--output` (`reports/report-files.js`),
and the requests and finality `readEpochRewards` reads with
(`rewards/chain-requests.js`, `rewards/finality.js`).
[`docs/run-programmatically.md`](run-programmatically.md) shows their
use. So the modules print nothing a program does not ask for: each
writer writes only the files its caller names, the script prints where
it wrote, and `readEpochRewards` prints each step, a progress bar, or
nothing, as its `log` says. Each of those modules gives every name it
gave in version 1.0.0, the first published, so a program of one's own
that imports one works as before
([A Release](publish-to-npm.md#a-release)).

### The Commands

The npm package gives each program of `bin/end-user/` as a command of
its own, which `npm install --global x1-validator-analytics` puts on the
user's path: `package.json`'s `bin` names the script
`x1-validator-fetch-total-earnings`, and the key manager
`x1-validator-analytics-api-keys`. Each start file opens with
`#!/usr/bin/env node`, the line that has the system run it with Node,
and is the program's one entry point. Each finds the package's own
files, such as `config-example.json`, from the path of its own code,
never from the folder it runs in: `settings/configLoader.js` reads the
shipped defaults one folder above its own, and the key manager gives
the key store the folder two above its start file, each the clone's
top, or the package's folder where npm installed it. It
reads the user's settings and keys from the folder of the user's own
files ([The User's Files](#the-users-files)), and each path the user
gives, such as `--output`, from the folder it runs in, so it writes
nothing in the package's folder. The script's help, run from the clone,
names the command too; the key manager's help names the form the user
runs ([Api Keys](#api-keys)).
[The Package](publish-to-npm.md#the-package) lists the files the
package ships.

---

## A Run

1. The settings come from the shipped defaults, `config-example.json` at
   the repo's top, which holds every setting, with the user's
   `config.json`, in the folder of the user's own files
   ([The User's Files](#the-users-files)), laid over them, and from the
   command line: the X1 endpoint, how long a request to
   it may take to answer in full before it counts as failed
   (`requestTimeoutSeconds`, a whole number of seconds up to 2147483, the
   longest time limit Node's timers keep, through crypto-price-fetchers'
   `fetchWithinTimeLimit`), the vote account, the pool prices come from,
   the output file, and how many epochs to read, or the window of time
   whose rewards to read, `--from` to `--to`, on the clock of the zone
   `--tz` or `timeZone` names ([The Window](#the-window)). No setting's default is
   written in the code. Each file is checked against its JSON Schema
   before the script takes a setting, and each option's parser is made
   from the kind of value the schema gives the same setting, so a mistake
   in either stops the run, naming the setting or the option, before the
   chain is asked. When `config.json` is refused, `--help` shows the
   shipped defaults; when the shipped defaults are refused, every run
   stops, `--help` among them. A run also stops, before the chain is
   asked, on an output file whose folder does not exist or takes no new
   file, or one that is a folder, a link that leads nowhere or a file
   that cannot be written over, on a window that holds no second, and
   on `--from` or `--to` with `--epochs`; `--help` still answers. Before
   all of these, a run stops while the clone's top holds a `config.json`
   ([Files Left in a Clone](#files-left-in-a-clone)).
2. The script finds the vote account and the current epoch, then asks the
   endpoint for the account's inflation reward in each epoch, from the last
   completed one back to epoch 0, or as many as asked, or those of the
   window (`rewards/epochs.js`), each request asking for final blocks
   ([Finality](#finality)). A reward's time is the block time of its
   slot, or, for a reward whose block was made before a window's start
   but became final after it, the time it became final. A failed request
   for the block time is asked again
   twice, 2 seconds apart; when the chain still gives none, or the reward
   names no slot, the run stops with exit code 1, naming the epoch, so no
   row carries an estimated date or price. The endpoint answers an epoch with the
   account's reward; with none, as it does for an epoch before the
   account began or one it missed; or with a reward of 0, as for a
   validator whose commission is 0% ([X1 and XNT](glossary.md#x1-and-xnt)),
   which counts as none; or the query fails, and the epoch is skipped. Each outcome is counted. X1's chain was rolled back early in
   its life, and the endpoint cannot give the rewards of some epochs from
   0 to 15, epoch 15 among them, so a failed query there is counted as
   expected. The share of expected epochs with a reward takes the epochs
   the summary counts, every epoch read, or those of the window, from the
   first of them with a reward on, less those whose query failed. So in a
   window, or with `--epochs`, an epoch the account missed before its
   first reward there is not counted as expected. The json export names
   that first reward's epoch.
3. It prices each reward at its own time (see [Prices](#prices)).
4. It writes one row per reward, oldest first, with the running totals of
   XNT and USD, to the file `--output` names, which the command line
   requires, a path read from the folder it runs in; and, beside it, in
   the same folder, each file named from `--output`'s name without its
   extension (`reports/report-files.js`): the analytics summary, its name
   with `-analytics.csv`, and, with `--json`, both as JSON, its name with
   `.json` and with `-analytics.json`. For `--output rewards.csv`, these
   are `rewards-analytics.csv`, `rewards.json` and
   `rewards-analytics.json`. The user names the file, so a run writes
   only where the user chose, from any folder; the examples, run in the
   repo's top folder, write in its `output/`, which git keeps by its own
   `.gitignore` alone, whose rules ignore everything else in it, for git
   and for npm as it packs, since the reports hold the owner's data and
   the repo is public. Before it asks
   the chain anything, the run checks `--output`, as commander parses
   it, with crypto-price-fetchers' `fileToWriteArgument`: its folder
   exists and takes a new file, which crypto-price-fetchers'
   `newFileRefusal` tells by making one there and removing it, and
   what is already at its path is no folder, link that leads nowhere or
   file that cannot be written over. Each file beside it is checked
   the same way, and, with `--json`, an `--output` that ends in `.json`,
   in any letter case, is refused, since the full JSON would go to that
   file. Then it prints the summary.

A run sets its exit code to 1 as it starts, and to 0 once the files are
written, or once it finds no reward above 0 in the epochs it read, when
it prints `No rewards found.` and writes no file. crypto-price-fetchers'
`endQuietlyWhenOutputCloses` ends a run whose output's reader stops
reading, as `head` does, at once, with the code set so far, so a run cut
short before its files are written ends with 1.

---

## The Window

A run can read the rewards of a window of time, such as a tax year:
`--from` and `--to` give its ends, on the clock of the time zone `--tz`
or `timeZone` names.
[Usage of x1-validator-fetch-total-earnings.js](../README.md#usage-of-x1-validator-fetch-total-earningsjs)
gives a user's steps: the forms the two options take, what an end left
out means, and how to name a zone. This section says how the run checks
them, reads them into the window's first and last second, decides which
rewards fall in it by when their blocks became final, and finds the
epochs whose rewards may.

### The Options

`--from` and `--to` are checked as commander parses them, against
`CLOCK_TIME`, the kind of value `settings/time-window.js` gives them:
crypto-price-fetchers' `dayStartSeconds` reads the day, and refuses one
the calendar does not have, such as 2026-02-30, and a time of day runs
from 00:00:00 to 23:59:59. Commander refuses either typed with
`--epochs`, and crypto-price-fetchers' `checkConflicts` refuses either
with an `epochs` set in `config.json`. An argument no option takes is
refused too: a time typed after its date without quotes reaches the
script as an argument of its own, and the refusal shows the quotes. Each
refusal stops the run with exit code 1, before the chain is asked.

### The Zone

A zone's name is read by crypto-price-fetchers' `canonicalTimeZone`
(`crypto-price-fetchers/lib/time-zone`), with which every tool of the
owner's projects reads one: `--tz`'s parser reads it, and the shared
reader of settings files checks `timeZone` with it, as the format
`time-zone` of crypto-price-fetchers' kind `KINDS.timeZone`.
`settings/time-zone.js` gives it to a program of one's own
([Run Programmatically](run-programmatically.md#a-window-of-time)). It
takes a zone's name when Node's list of zones,
`Intl.supportedValuesOf("timeZone")`, each of whose names holds a slash,
holds it in any letter case, or when it is `UTC`, which the list leaves
out, a space before or after the name dropped. It also takes a name with
a slash that `Intl` resolves to a name on the list, or to `UTC`, and
names the zone as the list spells it, or `UTC`: `US/Pacific` is taken as
`America/Los_Angeles`, `Etc/UTC` and `Etc/GMT` as `UTC`, and
`Asia/Kolkata`, the time zone database's current name, as
`Asia/Calcutta`, the list's. It refuses any other name, never correcting
one: an abbreviation such as `CST`, which has no slash; and any other
name of the time zone database that the list leaves out, such as
`Etc/GMT+5`.

With no `--tz` typed and `timeZone` `null`, the zone is this computer's,
which crypto-price-fetchers' `platformTimeZone` reads as Node does: from
the environment variable `TZ` when it is set, else from the system's
settings, named as `canonicalTimeZone` names it. A window is refused,
naming the zone as Node reads it, when Node cannot read that zone, as
when `TZ` names no zone Node knows, or reads one `--tz` does not take,
such as `Etc/GMT+5`, or `+00:00`, which Node reads for a computer set to
`GMT`.
The zone's clock is read with `Intl` ([Time](glossary.md#time)).

### The First and Last Second

The window starts at the first second at which the zone's clock shows
`--from` or a later time, and ends at the last second at which it shows
`--to` or an earlier one, both seconds in the window. On the day a clock
springs forward, a time it skips, such as 02:30 in America/Chicago on
2026-03-08, starts the window at 03:00:00, the first second the clock
shows after its jump, or ends it at 01:59:59, the last second before. On
the day it falls back, a time it shows twice, such as 01:30 there on
2026-11-01, starts the window at its first showing and ends it at its
second, so the window holds both. A window that holds no second, its
`--from` after its `--to`, or every time from one to the other a time
the clock skips, is refused before the chain is asked.

The run prints the window: each end on the zone's clock and, in a zone
other than UTC, in UTC too. The summary keeps the same words in the
`Window` row of the analytics CSV and of its JSON, and in `window` in
the full JSON's `summary`.

### Finality

A reward counts in the period in which the block that paid it became
[final](glossary.md#x1-and-xnt), not in the one in which the block was
made: the owner's rule of accounting, by which a transaction in a block
not yet final at a period's end counts in the next period. On X1, in
blocks read on 2026-12-15, a block became final 32 slots, about 12
seconds, after it was made. So a reward whose block was made at 23:59:55
on December 31, on the window's clock, and became final after midnight,
counts in the next year.

Each request of a run that takes a [commitment](glossary.md#x1-and-xnt)
asks for `finalized`, and each block whose time the run asks for
(`getBlockTime`, which takes no commitment) is one that an answer to
such a request named. So a run never counts a block that was not final
when it read. That a block is final when the run reads does not tell
when it became final, which decides the period its reward counts in:
`rewards/finality.js` tells that from the roots the validators' votes
name. The slots final as of a block are those up to the newest slot that
validators holding more than two thirds of the stake had finalized by
the votes the block carries, each such validator's vote naming that
slot, or a later one, as its root. When those votes hold no more than
two thirds of the stake, the run reads the parent block's votes, and so
back, up to 32 parents, past which it stops with exit code 1, naming the
block. In blocks read on 2026-12-15, the slots final as of a block ran
to 32 slots before it, and the endpoint's newest final slot was 31 or 32
slots behind its newest confirmed one: the votes put a block's final
slots as far behind it, within a slot, as the endpoint puts its own.

The chain gives each validator's stake for the current epoch only
(`getVoteAccounts`), so a run weighs each vote by its validator's stake
now, not its stake when the block was made. Other weights can only pick
another of the roots the votes name: in each of five blocks read on
2026-12-15, validators holding 99.95% of the stake or more named the
root 32 slots before the block, and the rest roots 33 to 36 slots before
it, so other weights could have moved the slots final as of those blocks
back by 4 slots at most, under 2 seconds.

At each end of the window, the run asks which slots were final by then,
once a run, when a reward first needs it: by the window's last second,
and by the second before its first. It finds the last final block made
by that moment by halving the slots of the epoch the moment falls in,
since, after X1's early epochs (below), a block's time is never before
its parent's, and reads the slots final as of that block. A moment a
minute or more after the newest final block's time is taken as not yet
come: the chain's newest block, about 12 seconds ahead of its newest
final one, is still before it, so every block final when the run reads
is final by it. A moment that no final block has passed yet, but that
comes less than a minute after the newest one, the chain's newest
blocks, not yet final, may have passed, so the slots final by it are not
yet known: the run stops with exit code 1, and a run a minute later
reads them. Then:

- A reward whose block was made by the window's end is kept only when
  its block was final by then. One that was not is left out, and its
  epoch from the summary's counts, both of which count in the period
  after; the run prints a note naming it.
- A reward whose block was made before the window's start is kept only
  when its block was not yet final before the start. It is dated when its block
  became final, the time of the first block whose votes finalize it,
  which is the date in its row and the time of its price
  ([Prices](#prices)); the run prints a note naming it. When no final
  block finalizes it yet, as for about 24 seconds after its block was
  made, until the block whose votes finalize it is itself final, the run
  stops with exit code 1, naming the slot.
- Every other reward kept is dated by its block's time.

When either of those two seconds comes before the end of epoch 16, in
October 2025, or the chain has not completed epoch 16, a reward is
placed at that end of the window by its block's time alone, since X1's
early blocks' times are out of order
([The Epochs in the Window](#the-epochs-in-the-window)).

### The Epochs in the Window

A reward falls in the window by when the block that paid it became
final ([Finality](#finality)), seconds after the block's own time. The
chain pays an epoch's rewards in the first block of the next epoch,
which ends the epoch, so a reward's block time is its epoch's end, as
each vote reward checked on the live chain on 2026-12-15 showed. On
Solana, whose code X1 runs, a block's time is never before its
parent's, and from epoch 8 on, each of X1's epochs ends no earlier than
the one before it, checked on the live chain on 2026-12-15. So
`rewards/epochs.js` finds the epochs whose ends fall in the window by
halving the range of epochs from 16, the first after X1's early epochs,
0 to 15 (below), to the last completed: about 9 halvings for each end of
the window at 477 epochs. No epoch's end is asked twice in a run, and
each takes up to three requests: the epoch schedule
(`getEpochSchedule`), asked once a run, gives the first slot of the next
epoch; the first block from that slot (`getBlocksWithLimit`), since a
slot can be skipped, as the first slot of four of X1's epochs was by
2026-12-15; and that block's time (`getBlockTime`). A failed request is
asked again as a reward's block time is ([A Run](#a-run)). When the
chain still gives no block from that slot, or no time for that block,
the run stops with exit code 1, naming the epoch. So when the chain
gives no final block from the first slot of the epoch after the last one
completed, a window with `--to`, or with a `--from` after the end of
epoch 16, stops the run, since each needs the end of the last epoch
completed; a window with no `--to` and a
`--from` no later than the end of epoch 16 does not.

The run reads the epochs whose ends fall in the window and, so as not to
rely on a reward being paid at its epoch's end, the one before them,
whose reward falls in the window when it was paid later, or became final
after the window's start; it keeps each reward by when its block became
final ([Finality](#finality)). X1's chain
was [rolled back](glossary.md#x1-and-xnt) early in its life, which left
epochs 0 to 7 ending after epochs 8 to 13: epoch 7 on 2025-10-06, epoch
8 on 2025-10-04, and epoch 13 on 2025-10-05. So the early epochs, 0 to
15, whose failed queries [A Run](#a-run) counts as expected, are each
read and placed by its own time when the window starts no later than the
end of epoch 16: the latest of their ends, epoch 15's, comes before
epoch 16's. An epoch with no reward, or whose query failed, falls in the
window by its end, and the summary counts only the epochs in the window.
A run without a window asks for no epoch's end.

---

## Prices

A reward's price is XNT's price in USDC.X at its time: the close of the last
hourly candle that opened at or before it, less than a day before it, from
GeckoTerminal's candles for the configured pool, WXNT / USDC.X on XDEX, a
decentralized exchange on X1. The candles are asked in the pool's own rate
(`currency=token`), since GeckoTerminal's USD candles for XNT show one fixed
price at every hour. GeckoTerminal's X1 candles start on 2026-10-01, and its
public api serves candles back to about 220 days ago: it answers a request
only when its before-time is within the last 180 days, and the client's
last page, asked a day inside that edge, reaches a thousand hourly candles
further back, more where hours went without a trade. A reward before
either gets an empty price cell and a warning, never a stand-in price. So
does a reward whose hour is not over when the run asks for the candles,
with a warning of its own: that hour's candle holds only the trades made
so far, so its prices can still change, and a run once the hour is over
prices the reward (`periodEndSeconds`, in the client).

crypto-price-fetchers' GeckoTerminal client
(`crypto-price-fetchers/dex-prices/geckoterminal`) asks for the candles, a
thousand hours a request, within its budget of requests, sends a request
refused as too many again after its waits, and finds each reward's candle.
`rewards/xnt-price.js` asks it for the pool's candles from a day before the
earliest reward to the latest, and checks that the pool pairs XNT with
the stablecoin.

---

## Amounts

XNT has nine decimal places. A float holds about 16 significant digits,
fewer than a large amount with nine decimal places needs. So an amount is
kept as a whole number of lamports, a BigInt, and written with all nine
places, never through a float, and no amount or total loses a digit.
@solana/web3.js, the library the script asks the X1 endpoint through, gives
every number the chain answers with as a BigInt: the amounts stay BigInts,
and the epoch numbers and block times, which are small, are counted as
numbers. A price is written to six decimal places, and a value is the amount
times that written price, to four, so each row multiplies out as shown.

---

## The User's Files

The programs run from a clone of the repo, whose folders hold the code,
or from the folder npm installs the package in, which npm empties and
fills again at each update. So the user's files are kept apart from
either, in the folder of the user's own files, in the user's home:
`x1-validator-analytics/` in the folder `XDG_CONFIG_HOME` names, or in
`~/.config` when it names none, as the XDG Base Directory Specification
has it ([Files and Security](glossary.md#files-and-security)).
crypto-price-fetchers' `settingsFolder`
(`crypto-price-fetchers/lib/home-folders`) works the folder out, through
`settings/own-folder.js`, each time a program asks for it; no program
makes it. It holds the user's `config.json`, the script's settings and
the key store's list of services, which `settings/configLoader.js` lays
over the shipped defaults, and `api-keys.json`, the key store's keys
([Api Keys](#api-keys)). The shipped defaults, `config-example.json`,
stay beside the code, at the top of the clone or of the installed
package. A run with no `config.json` there takes the shipped defaults,
with a notice that names the file.

### Files Left in a Clone

A clone of an earlier version kept `config.json` and `api-keys.json` at
its top, beside the shipped defaults, where no program reads them now.
`tools/migration/clone-files.js` lists the two, for
crypto-price-fetchers' migration code
(`crypto-price-fetchers/util/migration/files-left-in-clone`); code that
serves only this one-time move is in `tools/migration/`, apart from the
code that lasts. While the clone holds a file a program reads, the
program stops before it starts, with exit code 1, naming each such file
and the migrate program, `node bin/migrate-to-config-under-home-dir.js`;
a run that asks for a help, with `--help` or `-h`, goes on. The script
reads `config.json`; the key manager reads both. The migrate program,
run in the clone's top folder, moves each file the clone holds to the
same path in the folder of the user's own files, copying it first, which
keeps its mode, and prints each move; when either file is there already,
it moves none, names each, and exits with 1, so the user keeps the one
wanted. Its command line is crypto-price-fetchers' `runMigration`, with
its help and exit codes.

---

## Api Keys

The script sends no api key: GeckoTerminal and the X1 endpoint take none.
The repo is ready for one all the same, through crypto-price-fetchers' key
store, set up as in pulsechain-analytics and pulsechain-validator-analytics,
the owner's other projects that install it: the user's `config.json`
lists the services whose keys the programs send, under `apiKeys`, over
the shipped list in `config-example.json`, empty today; this
repo's `npm run api-keys`, or, installed from npm, the command
`x1-validator-analytics-api-keys`, runs the store's key manager, which
reads and keeps the user's files in the folder of the user's own files
([The User's Files](#the-users-files)), and
`bin/unlock-api-keys.sh`, a script in the repo's `bin/` and a copy of
crypto-price-fetchers', which the package ships, keeps the password for
a terminal. A key would be kept in `api-keys.json` there, encrypted with
the owner's password. `bin/end-user/manage-api-keys.js` gives the store
its command, so the store words each help and message for the form the
user runs: in a clone, `npm run api-keys` and
`source ./bin/unlock-api-keys.sh`, the help naming the installed command
too; installed, the command, and the unlock script by its path in the
package's folder.

---

## crypto-price-fetchers

This repo installs
[crypto-price-fetchers](https://github.com/nottoseethesun/crypto-price-fetchers)
from npm, as a dependency `npm install` installs, for the GeckoTerminal
client, the key store, the lint rules against printing a secret and
against a default made with `||` (`no-or-default`), `run-actionlint` and
`run-zizmor`, which run actionlint, the checker of GitHub Actions workflow
files, and zizmor, their checker for security problems, each from its
official release, refused unless its SHA-256 and its program's are the
ones crypto-price-fetchers pins, the checks of a settings file against its
JSON Schema and the option parsers made from the same kinds of value, the
helper that ends a command line quietly when its output closes,
`fileToWriteArgument`, which refuses an `--output`, or a file the script
writes beside it, that is empty, a
folder, a link that leads nowhere, a file that cannot be written over,
or in a folder that does not exist or takes no new file
(`crypto-price-fetchers/lib/file-to-write`), `checkConflicts`, which
refuses `--from` or `--to` with an `epochs` set in `config.json`
(`crypto-price-fetchers/lib/option-conflicts`), `dayStartSeconds`, which
reads the day of `--from` and `--to` (`crypto-price-fetchers/lib/calendar-day`),
`canonicalTimeZone` and `platformTimeZone`, which read a time zone's name
and this computer's zone (`crypto-price-fetchers/lib/time-zone`,
[The Zone](#the-zone)),
the time
limit on each request to the X1 endpoint, and the checks its tests make
of each command line's help and of the repo's tracked files.

`package.json` names a range of its versions, `^2.6.1`: 2.6.1 or any
later version 2. A test holds the range to 2.6.1 or later: 2.6.0 is the
first version whose `fileToWriteArgument` refuses a link that leads
nowhere and a file that cannot be written over, and 2.6.1 the first
whose `bin/unlock-api-keys.sh` this repo's copy matches, as a test
requires ([The Unlock Script](engineering.md#the-unlock-script)).
`package-lock.json` keeps the version installed, which `npm ci` installs. A change there reaches this
repo in a newer version, once the lockfile takes it. From the repo's top
folder, this sets the range to start at the newest version on npm, and
installs that version, which the lockfile then keeps:

```bash
npm install crypto-price-fetchers@latest
```

---

## Technology Choices

- **Node 24 or later**, ES modules, and Node's own test runner.
- **@solana/web3.js 3** for the X1 endpoint, which speaks Solana's
  json-rpc.
- **commander** for the command line, as the rules of LP Ranger, the
  owner's bot that manages his 9mm V3 liquidity positions, ask: the help
  it writes lists the options from the declaration the script parses.
- **csv-stringify**, a package that turns rows into CSV text, for the CSV
  files.
- **Intl** ([Time](glossary.md#time)), with the time zone database Node
  carries, for the clock of the window's zone: no package of its own, and
  Node 24 and 26 give the same moments for the days clocks change that
  the tests check.
