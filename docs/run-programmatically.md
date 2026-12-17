# x1-validator-analytics — Run Programmatically

How a program of your own uses x1-validator-analytics, the owner's tool
that reads an X1 validator's rewards, as a package installed from npm:
the install, then one example program for each use, from the window of
time a run reads to the reports it writes. Each example imports only
modules that the package's `exports`, in its `package.json`, names
([The Modules](architecture.md#the-modules) lists them). The script
itself runs from a clone of the repo, or, installed from npm with
`--global`, as the command `x1-validator-fetch-total-earnings`
([Run](../README.md#run)).

The README's [Run Programmatically](../README.md#run-programmatically)
links this doc. The tools and terms it names without introducing them
are in [`docs/glossary.md`](glossary.md).

---

## Table of Contents

- [Install](#install)
- [A Window of Time](#a-window-of-time)
- [A Validator's Rewards](#a-validators-rewards)
- [Rows, the Summary and the Reports](#rows-the-summary-and-the-reports)

---

## Install

```bash
npm install x1-validator-analytics
```

Each example below is a program of its own: save it in a file whose name
ends in `.mjs`, and run it with `node`, version 24 or later.

---

## A Window of Time

A run can read the rewards of a window of time, such as a tax year, from
two dates on the clock of a time zone, as the script's `--from`, `--to`
and `--tz` give them ([The Window](architecture.md#the-window)).
`canonicalTimeZone`, crypto-price-fetchers' reader of a zone's name,
which `settings/time-zone` gives too, takes a zone's name in any letter
case, a space before or after it dropped, and gives it as Node lists it,
or null for a name the script refuses, such as the abbreviation `EST`
([The Zone](architecture.md#the-zone)); `computerTimeZone` gives the name Node reads for this
computer's zone, which `canonicalTimeZone` may refuse. `timeWindow` takes
each end in a form `--from` and `--to` take, or leaves it out, and the
zone as `canonicalTimeZone` gives it. It gives the window's first and
last second, in unix time, null for an end left out, or null for the
window when both are; it throws a TypeError for an end or a zone it
cannot take, and an Error, with the words the script prints, for a
window that holds no second. `isInWindow` tells whether a moment, in
unix time, falls in a window as `timeWindow` gives it, or a copy of
one, and throws a TypeError for any other value, null among them;
`isTimeWindow` tells such a window from any other value, by its form.
`windowWords` names the epochs a run reads, as the script's `Window:`
line does: those of the window, or, with the window null, the last
epochs its second argument counts, or every epoch, with that null too.
It throws a TypeError for a first argument that is neither null nor
such a window, and for a second argument that is neither null nor, with
the window null, a whole number above 0, as when it is left out.

```js
import { canonicalTimeZone } from "x1-validator-analytics/settings/time-zone";
import {
  isInWindow,
  timeWindow,
  windowWords,
} from "x1-validator-analytics/settings/time-window";

const zone = canonicalTimeZone("america/new_york");
if (zone === null) throw new Error("Not a time zone named in full");
const year = timeWindow({ from: "2026-01-01", to: "2026-12-31", zone });
console.log(windowWords(year, null));
const moment = Date.parse("2027-01-01T03:00:00Z") / 1000;
console.log(isInWindow(year, moment));
```

It prints the year 2026 on New York's clock, then whether the moment
2027-01-01 03:00:00 UTC, 2026-12-31 22:00:00 in New York, falls in it:

```text
2026-01-01 00:00:00 America/New_York (2026-01-01 05:00:00 UTC) to 2026-12-31 23:59:59 America/New_York (2027-01-01 04:59:59 UTC)
true
```

---

## A Validator's Rewards

A run reads a vote account's reward in each epoch from an X1 rpc
endpoint, with its time: that of the block that paid it, or when that
block became final ([A Run](architecture.md#a-run)). The program takes the account's public
key and the endpoint's url, so, saved as `rewards.mjs`,
`node rewards.mjs <vote-account> https://rpc.mainnet.x1.xyz` prints the
account's rewards whose blocks became final in the first week of
November 2026, in UTC. It
also takes @solana/web3.js, which `npm install @solana/web3.js` installs.

```js
import { Connection, PublicKey } from "@solana/web3.js";
import { readEpochRewards } from "x1-validator-analytics/rewards/epochs";
import { formatXnt } from "x1-validator-analytics/rewards/xnt-amount";
import { timeWindow } from "x1-validator-analytics/settings/time-window";

const [voteAccount, rpcUrl] = process.argv.slice(2);
const connection = new Connection(rpcUrl, "finalized");
const currentEpoch = Number((await connection.getEpochInfo()).epoch);
const window = timeWindow({
  from: "2026-11-01",
  to: "2026-11-07",
  zone: "UTC",
});
const { rewards, outcomes } = await readEpochRewards(
  connection,
  new PublicKey(voteAccount),
  currentEpoch,
  { log: "none", maxEpochs: null, window },
);
rewards.sort((a, b) => a.timestamp - b.timestamp);
for (const { epoch, timestamp, lamports } of rewards) {
  const dated = new Date(timestamp * 1000).toISOString();
  console.log(`Epoch ${epoch}, dated ${dated}: ${formatXnt(lamports)} XNT`);
}
console.log(`${outcomes.length} epochs read`);
```

It prints a line for each reward, oldest first, then how many epochs of
the window it read. Its connection asks for final blocks, `finalized`,
as `readEpochRewards` does in each request of its own that takes a
commitment, so the current epoch it reads is one whose first block,
which pays the rewards of the last epoch completed, is final
([Finality](architecture.md#finality)). @solana/web3.js gives the
current epoch as a BigInt, which `Number` turns into the number that
`readEpochRewards`, and `writeJsonExport` below, take.

`readEpochRewards` reads from the last epoch completed back, as the
script does: the epochs of `window`, each reward kept by when its block
became final, or, with `window` null, the last
`maxEpochs` epochs completed, or every epoch, with `maxEpochs` null too.
Its `log` says what it prints as it reads: `"steps"`, each step, as the
script's `--verbose` does; `"progress"`, a progress bar and each reward
as it is found, as the script does without `--verbose`; or `"none"`,
nothing; with `"steps"` or `"progress"`, it also prints a note naming
each reward that finality, rather than its block's time, places. It
gives back `rewards` and `outcomes`. `rewards` holds the rewards in the
order it read them, the newest epoch first, each with its `epoch`, its
amount in lamports, a BigInt, `lamports`, and its time in unix seconds,
`timestamp`: the block time of the block that paid it, or, for a reward
whose block was made before the window's start but became final within
it, the time it became final. `outcomes` holds the outcome of each epoch
it counts, those of the window, or every epoch read with no window:
`"reward"`; `"none"`, for an epoch with no reward or a reward of 0; or
`"failed"`, as the summary counts them. It throws
a TypeError, before it asks the endpoint anything, for a `log` other than
these three, a `window` that is neither null nor a window as
`timeWindow` gives it, or a copy of one, or a `maxEpochs` that is
neither null nor, with `window` null, a whole number above 0; and an Error when the chain gives no time for a reward,
or for the end of an epoch the window needs, or cannot tell which slots
were final by an end of the window, or when a reward's block became
final.

---

## Rows, the Summary and the Reports

A run turns the rewards and their prices into a row for each reward,
with the running totals, and a summary, and writes them to its four
reports ([A Run](architecture.md#a-run)). `rewardRows` takes the rewards
oldest first, as `readEpochRewards` gives them once sorted by their
time, and each one's price in USD per XNT, from a source of your own, or
null for a reward without one. `countEpochs` counts the epochs by their
outcome; `summarizeRewards` works out the summary from one row or more,
the counts and the words that name the epochs read, as `windowWords`
gives them; and `analyticsMetrics` lists the summary as the analytics
CSV does. The writers write the reports at the paths given, and print
nothing. `writeJsonExport` also takes what its full JSON's `metadata`
records of the chain: `currentEpoch`, the chain's current epoch, the
number `readEpochRewards` took, and `firstRewardEpoch`, the lowest
`epoch` among the rewards `readEpochRewards` gave back. JSON has no BigInt,
so a BigInt in either makes it throw a TypeError before it writes either
file.

```js
import {
  analyticsMetrics,
  countEpochs,
  summarizeRewards,
} from "x1-validator-analytics/reports/summary";
import {
  writeAnalyticsCsv,
  writeMainCsv,
} from "x1-validator-analytics/reports/csvWriter";
import { writeJsonExport } from "x1-validator-analytics/reports/jsonWriter";
import { rewardRows } from "x1-validator-analytics/rewards/rewards";
import { windowWords } from "x1-validator-analytics/settings/time-window";

const rewards = [
  { epoch: 470, timestamp: 1796933021, lamports: 31_250_000_000n },
  { epoch: 471, timestamp: 1797018432, lamports: 30_987_654_321n },
];
const prices = [0.8123, null];
const outcomes = [
  { epoch: 471, outcome: "reward" },
  { epoch: 470, outcome: "reward" },
  { epoch: 469, outcome: "none" },
];
const rows = rewardRows(rewards, prices);
const summary = summarizeRewards(
  rows,
  countEpochs(outcomes),
  windowWords(null, 3),
);
writeMainCsv(rows, "rewards.csv");
writeAnalyticsCsv(summary, "analytics.csv");
writeJsonExport(
  rows,
  summary,
  { currentEpoch: 472, firstRewardEpoch: 470 },
  { fullPath: "rewards.json", analyticsPath: "analytics.json" },
);
for (const [metric, value] of analyticsMetrics(summary)) {
  console.log(`${metric}: ${value}`);
}
```

It writes `rewards.csv`, a row for each reward, `analytics.csv`, the
summary, and the two as JSON, `rewards.json` and `analytics.json`, and
prints the summary:

```text
Final Date Range: 2026-12-10 to 2026-12-11
Window: the last 3 epochs completed
Days Covered: 2
Total XNT Earned: 62.237654321
Average $XNT Earned Per Day: 31.118827
Total Epochs Processed: 3
Total Epochs with Rewards: 2
Epochs Without a Reward: 1
Rewards Without an XNT Price: 1
Percentage of Epochs with Rewards: 66.67
Percentage of Expected Epochs with Rewards (from the first reward on, less failed queries): 100.00
Average $XNT Per Epoch: 31.118827
Failed Epoch Queries: 0
Unexpected Failed Epoch Queries: 0
Early Epoch Failures (expected from rollback): 0
```
