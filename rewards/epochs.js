/**
 * @fileoverview
 * Reads a vote account's inflation reward in each epoch from the X1
 * endpoint, with the time of the block that paid it, from the last epoch
 * completed back: every epoch, the last ones `--epochs` asks for, or those
 * of the window of time `--from` and `--to` give.
 *
 * What: the endpoint answers an epoch with the account's reward; with
 * none, as it does for an epoch before the account began or one it
 * missed, or with a reward of 0; or the query fails, and the epoch is
 * skipped. Each outcome is kept, for the summary to count
 * (`countEpochs`, in reports/summary.js). Every request that names a
 * commitment asks for blocks final on the chain (rewards/chain-requests.js).
 * A reward's time is the block time of its slot, which the chain gives:
 * the first block of the next epoch, where the chain pays an epoch's
 * rewards, which ends the epoch. A failed request for a block, its time
 * or the epoch schedule is asked again twice, 2 seconds apart; when the
 * chain still gives none, or a reward names no slot, the run stops,
 * naming the epoch, so no row carries an estimated date.
 *
 * The window: a reward falls in it when its block became final in it, by
 * the window's end and not before its start (rewards/finality.js), and an
 * epoch with no reward, or a failed query, when its end does; an epoch is
 * counted, and its reward kept, when it falls in the window. A reward is
 * dated by its block's time, but one whose block was made before the
 * window's start and became final after it, which is dated when it became
 * final. At an end of the window whose moment, its last second or the one
 * before its first, comes before the end of epoch 16, or on a chain that
 * has not completed epoch 16, a reward is placed by its block's time alone,
 * since X1's early blocks' times are out of order, as below. A block's time
 * is never before its parent's on Solana, whose code X1 runs, and from
 * epoch 8 on, each of X1's epochs ends no earlier than the one before it
 * (checked on the live chain on 2026-12-15). So the epochs whose ends fall
 * in the window are found by halving the range of epochs from 16 to the
 * last completed, asking only the ends of the epochs the halving names:
 * the epoch schedule (`getEpochSchedule`) gives the first slot of the next
 * epoch, the first block from it (`getBlocksWithLimit`), since that slot
 * can be skipped, as four were by 2026-12-15, and the block's time
 * (`getBlockTime`). The run reads those epochs, and the one before them,
 * whose reward, paid at its end or after, may become final in the window.
 * X1's
 * rollback early in its life left epochs 0 to 7 ending after epochs 8 to
 * 13: epoch 7 on 2025-10-06, epoch 8 on 2025-10-04. So epochs 0 to 15, the
 * early epochs the summary counts apart, are each read and placed by its
 * own time, when the window starts no later than the end of epoch 16,
 * after which none of their times falls.
 *
 * What it prints is the caller's choice (`readEpochRewards`' `log`): each
 * step, as the script's --verbose does; a progress bar, and each reward
 * as it is found, as the script does without it; or nothing, for a
 * program that uses what it gives back.
 */

import { inspect } from "node:util";
import { FINALIZED, askAgain, blockSeconds } from "./chain-requests.js";
import { finalityReader } from "./finality.js";
import { formatXnt } from "./xnt-amount.js";
import { isInWindow, isTimeWindow } from "../settings/time-window.js";
import { clockText } from "../settings/time-zone.js";

/** The last of the early epochs, in which a failed query is expected after X1's rollback, and whose ends are out of order. */
export const LAST_EARLY_EPOCH = 15;

/** The first epoch from which the ends of X1's epochs run in order, as the window's search takes them. */
const FIRST_ORDERED_EPOCH = LAST_EARLY_EPOCH + 1;

/** How many epochs are read between two drawings of the progress bar. */
const PROGRESS_EVERY = 5;

/** What a reading may print: each step, a progress bar, or nothing. */
const LOGS = Object.freeze(["steps", "progress", "none"]);

/**
 * The epochs' first blocks and ends, each asked of the chain once: an
 * epoch's first block is the first from its first slot, by the epoch
 * schedule, also asked once, since that slot can be skipped; its end is
 * the time of the first block of the next epoch.
 *
 * @param {import('@solana/web3.js').Connection} connection - The X1 connection
 * @param {boolean} verbose - Whether to log each step
 * @returns {{end: function(number): Promise<number>, firstBlockOf: function(number): Promise<number>}}
 *   The end of an epoch, in unix seconds, and the slot of its first block
 */
function epochBlocks(connection, verbose) {
  let schedule = null;
  const firstBlocks = new Map();
  const ends = new Map();
  const firstBlockOf = async (epoch) => {
    if (!firstBlocks.has(epoch)) {
      schedule ??= await askAgain(
        () => connection.getEpochSchedule(),
        "getEpochSchedule",
        verbose,
      );
      const firstSlot = schedule.getFirstSlotInEpoch(BigInt(epoch));
      const [slot] = await askAgain(
        () => connection.getBlocksWithLimit(firstSlot, 1, FINALIZED),
        `getBlocksWithLimit from slot ${firstSlot}, the first of epoch ${epoch},`,
        verbose,
      );
      if (slot === undefined) {
        throw new Error(
          `The chain gives no block from slot ${firstSlot}, the first of epoch ${epoch}, so the end of epoch ${epoch - 1} is unknown`,
        );
      }
      firstBlocks.set(epoch, Number(slot));
    }
    return firstBlocks.get(epoch);
  };
  const end = async (epoch) => {
    if (!ends.has(epoch)) {
      ends.set(
        epoch,
        await blockSeconds(
          connection,
          await firstBlockOf(epoch + 1),
          `the first block of epoch ${epoch + 1}, the end of epoch ${epoch}`,
          verbose,
        ),
      );
    }
    return ends.get(epoch);
  };
  return { end, firstBlockOf };
}

/**
 * The newest epoch, from FIRST_ORDERED_EPOCH to the newest completed,
 * whose end is at or before a time, found by halving the range.
 *
 * @param {function(number): Promise<number>} ends - The ends of the epochs (`epochBlocks`)
 * @param {number} seconds - The time, in unix seconds
 * @param {number} newest - The newest epoch completed
 * @returns {Promise<number>} The epoch, or FIRST_ORDERED_EPOCH - 1 when none is
 */
async function lastEndingBy(ends, seconds, newest) {
  if ((await ends(newest)) <= seconds) return newest;
  if ((await ends(FIRST_ORDERED_EPOCH)) > seconds) {
    return FIRST_ORDERED_EPOCH - 1;
  }
  let by = FIRST_ORDERED_EPOCH;
  let after = newest;
  while (after - by > 1) {
    const middle = Math.floor((by + after) / 2);
    if ((await ends(middle)) <= seconds) by = middle;
    else after = middle;
  }
  return by;
}

/**
 * The oldest epoch, from FIRST_ORDERED_EPOCH to a last one, whose end is
 * at or after a time, found by halving the range.
 *
 * @param {function(number): Promise<number>} ends - The ends of the epochs (`epochBlocks`)
 * @param {number} seconds - The time, in unix seconds
 * @param {number} last - The last epoch to look at
 * @returns {Promise<number>} The epoch, or `last` + 1 when none is
 */
async function firstEndingFrom(ends, seconds, last) {
  if ((await ends(FIRST_ORDERED_EPOCH)) >= seconds) return FIRST_ORDERED_EPOCH;
  if ((await ends(last)) < seconds) return last + 1;
  let before = FIRST_ORDERED_EPOCH;
  let from = last;
  while (from - before > 1) {
    const middle = Math.floor((before + from) / 2);
    if ((await ends(middle)) >= seconds) from = middle;
    else before = middle;
  }
  return from;
}

/**
 * One epoch a run reads, and whether it is placed in the window by its own
 * time, rather than taken as in it by its place among the epochs.
 *
 * @typedef {Object} EpochToRead
 * @property {number} epoch - The epoch
 * @property {boolean} alone - Whether it is placed by its own time
 */

/**
 * The epochs a run reads in a window, newest first: those from 16 on whose
 * ends fall in the window, then the one before them, placed by its own
 * time, then, when the window starts no later than the end of epoch 16,
 * the early epochs, each placed by its own time.
 *
 * @param {function(number): Promise<number>} ends - The ends of the epochs (`epochBlocks`)
 * @param {{fromSeconds: ?number, toSeconds: ?number}} window - The window (`timeWindow`)
 * @param {number} newest - The newest epoch completed
 * @returns {Promise<Array<EpochToRead>>} The epochs
 */
async function epochsInWindow(ends, window, newest) {
  const toRead = [];
  let last = FIRST_ORDERED_EPOCH - 1;
  if (newest >= FIRST_ORDERED_EPOCH) {
    last =
      window.toSeconds === null
        ? newest
        : await lastEndingBy(ends, window.toSeconds, newest);
  }
  if (last >= FIRST_ORDERED_EPOCH) {
    const first =
      window.fromSeconds === null
        ? FIRST_ORDERED_EPOCH
        : await firstEndingFrom(ends, window.fromSeconds, last);
    for (let epoch = last; epoch >= first; epoch -= 1) {
      toRead.push({ epoch, alone: false });
    }
    if (first > FIRST_ORDERED_EPOCH)
      toRead.push({ epoch: first - 1, alone: true });
  }
  const early =
    newest < FIRST_ORDERED_EPOCH ||
    window.fromSeconds === null ||
    (await ends(FIRST_ORDERED_EPOCH)) >= window.fromSeconds;
  if (early) {
    for (
      let epoch = Math.min(newest, LAST_EARLY_EPOCH);
      epoch >= 0;
      epoch -= 1
    ) {
      toRead.push({ epoch, alone: true });
    }
  }
  return toRead;
}

/**
 * The epochs a run reads without a window, newest first: every one, or the
 * last `maxEpochs`.
 *
 * @param {number} newest - The newest epoch completed
 * @param {?number} maxEpochs - How many to read, or null for every one
 * @returns {Array<EpochToRead>} The epochs
 */
function lastEpochs(newest, maxEpochs) {
  const count =
    maxEpochs === null ? newest + 1 : Math.min(maxEpochs, newest + 1);
  return Array.from({ length: count }, (_, index) => ({
    epoch: newest - index,
    alone: false,
  }));
}

/**
 * The slot of a reward's block.
 *
 * @param {Object} reward - The reward, as getInflationReward gives it
 * @param {number} epoch - The reward's epoch, for the message
 * @returns {number} The slot
 * @throws {Error} When the reward names no slot, naming the epoch
 */
function rewardSlot(reward, epoch) {
  const slot = reward.effectiveSlot;
  if (slot === undefined || slot === null) {
    throw new Error(
      `The chain names no slot for the reward of epoch ${epoch}, so its time is unknown`,
    );
  }
  return Number(slot);
}

/**
 * Reads one epoch's reward, with the time of the block that paid it.
 *
 * @param {import('@solana/web3.js').Connection} connection - The X1 connection
 * @param {import('@solana/web3.js').PublicKey} votePubkey - The vote account's public key
 * @param {number} epoch - The epoch
 * @param {boolean} verbose - Whether to log the raw answer and errors
 * @returns {Promise<{outcome: "reward", reward: {epoch: number, timestamp: number, lamports: bigint}, slot: number}|{outcome: "none"}|{outcome: "failed"}>}
 *   The reward, with its block's time in unix seconds and its amount in lamports, and its block's slot; or
 *   `none` when the endpoint answered with no reward for the account, or a reward of 0; or `failed` when
 *   the query failed.
 * @throws {Error} When the reward names no slot (`rewardSlot`), or the chain gives no time for its block
 */
async function readEpochReward(connection, votePubkey, epoch, verbose) {
  if (verbose) console.log(`Querying inflation reward for epoch ${epoch}...`);

  let inflationReward;
  try {
    inflationReward = await connection.getInflationReward(
      [votePubkey],
      epoch,
      FINALIZED,
    );
  } catch (e) {
    if (verbose) console.warn(`Failed to query epoch ${epoch}: ${e.message}`);
    return { outcome: "failed" };
  }

  if (verbose) {
    // web3.js gives the amounts and slots as BigInts, which JSON writes
    // only as strings
    console.log(
      `Raw response for epoch ${epoch}:`,
      JSON.stringify(
        inflationReward,
        (_key, value) => (typeof value === "bigint" ? `${value}` : value),
        2,
      ),
    );
  }

  const reward = inflationReward?.[0] ?? null;
  if (reward === null || !(reward.amount > 0)) return { outcome: "none" };

  const slot = rewardSlot(reward, epoch);
  return {
    outcome: "reward",
    reward: {
      epoch,
      timestamp: await blockSeconds(
        connection,
        slot,
        `the reward of epoch ${epoch}`,
        verbose,
      ),
      lamports: BigInt(reward.amount),
    },
    slot,
  };
}

/**
 * Prints a progress bar over the terminal's current line: 30 cells, as
 * many of them green as the share of epochs done, then the percentage and
 * the count of epochs, in reverse video, the terminal's text and
 * background colors swapped.
 *
 * @param {number} current - Current progress.
 * @param {number} total - Total to reach.
 */
function displayProgressBar(current, total) {
  const barLength = 30;
  const filled = Math.round((current / total) * barLength);
  const bar =
    "\x1b[42m" +
    "█".repeat(filled) +
    "\x1b[0m" +
    "▒".repeat(barLength - filled);
  const percent = ((current / total) * 100).toFixed(0);
  process.stdout.write(
    `\r\x1b[7m Progress: [${bar}] ${percent}% (${current}/${total} epochs) \x1b[0m`,
  );
}

/**
 * Checks what a reading is asked for, so a mistake is named before the
 * chain is asked, rather than reading no epoch.
 *
 * @param {Object} reading - What to read (`readEpochRewards`)
 * @throws {TypeError} When `log` is not one of `LOGS`, `window` is
 *   neither null nor one `timeWindow` gives (`isTimeWindow`), or
 *   `maxEpochs` is neither null nor, with no window, a whole number above 0
 */
function checkReading({ log, maxEpochs, window }) {
  if (!LOGS.includes(log)) {
    throw new TypeError(
      `readEpochRewards' log must be "steps", "progress" or "none": it is ${String(log)}.`,
    );
  }
  if (window !== null && !isTimeWindow(window)) {
    const shown = typeof window === "object" ? inspect(window) : window;
    throw new TypeError(
      `readEpochRewards' window must be one timeWindow gives, or null: it is ${String(shown)}.`,
    );
  }
  const counted =
    window === null && Number.isInteger(maxEpochs) && maxEpochs > 0;
  if (maxEpochs !== null && !counted) {
    throw new TypeError(
      `readEpochRewards' maxEpochs must be null, or, with no window, a whole number above 0: it is ${inspect(maxEpochs)}.`,
    );
  }
}

/**
 * What a reading prints, by its `log`: each line, a warning, and the
 * progress bar, each a no-op where the log leaves it out.
 *
 * @param {string} log - One of `LOGS`
 * @returns {{steps: boolean, say: function(string): void, warn: function(string): void,
 *   progress: function(number, number): void, endProgress: function(): void}} The printers
 */
function printers(log) {
  const printing = log !== "none";
  const bar = log === "progress";
  return {
    steps: log === "steps",
    say: (line) => {
      if (printing) console.log(line);
    },
    warn: (line) => {
      if (printing) console.warn(line);
    },
    progress: (done, total) => {
      if (bar && done % PROGRESS_EVERY === 0) displayProgressBar(done, total);
    },
    endProgress: () => {
      if (bar) process.stdout.write("\r" + " ".repeat(80) + "\r");
    },
  };
}

/**
 * The window's ends, each decided by when blocks became final
 * (`finalityReader`), but one whose moment comes before the end of epoch
 * 16, or any on a chain that has not completed epoch 16, at which a reward
 * is placed by its block's time.
 *
 * @param {import('@solana/web3.js').Connection} connection - The X1 connection
 * @param {boolean} verbose - Whether to log each step
 * @param {number} newest - The newest epoch completed
 * @param {{end: function(number): Promise<number>, firstBlockOf: function(number): Promise<number>}} blocks
 *   The epochs' blocks (`epochBlocks`)
 * @returns {{at: function(number): Promise<?{block: ?number, final: number}>,
 *   finalizedAt: function(number, number): Promise<{block: number, seconds: number}>}}
 *   An end's newest final block and slot, or null for an end at which a reward is placed by its block's
 *   time; and when a slot became final
 */
function windowEnds(connection, verbose, newest, { end, firstBlockOf }) {
  const finality = finalityReader(connection, verbose, {
    newest,
    lastEndingBy: (seconds) => lastEndingBy(end, seconds, newest),
    firstBlockOf,
  });
  return {
    at: async (seconds) => {
      const ordered =
        newest >= FIRST_ORDERED_EPOCH &&
        seconds >= (await end(FIRST_ORDERED_EPOCH));
      return ordered ? finality.cutOff(seconds) : null;
    },
    finalizedAt: finality.finalizedAt,
  };
}

/**
 * A moment in UTC, as a note names it.
 *
 * @param {number} seconds - The moment, in unix seconds
 * @returns {string} Its date and time, with "UTC"
 */
function utcText(seconds) {
  return `${clockText("UTC", seconds)} UTC`;
}

/**
 * Whether a reward falls in the window, by when its block became final: by
 * the window's end, and not before its start. A reward whose block was
 * made before the start but became final after it is dated when it became
 * final, its timestamp changed to that time. A note names each reward that
 * finality, rather than its block's time, places.
 *
 * @param {Object} window - The window (`timeWindow`)
 * @param {{reward: Object, slot: number}} found - The reward, and its block's slot (`readEpochReward`)
 * @param {Object} ends - The window's ends (`windowEnds`)
 * @param {function(string): void} note - Prints a note
 * @returns {Promise<boolean>} Whether it does
 */
async function rewardFalls(window, { reward, slot }, ends, note) {
  const { fromSeconds, toSeconds } = window;
  const made = `epoch ${reward.epoch}'s reward, in a block made at ${utcText(reward.timestamp)}`;
  if (toSeconds !== null) {
    if (reward.timestamp > toSeconds) return false;
    const end = await ends.at(toSeconds);
    if (end !== null && slot > end.final) {
      note(
        `Note: ${made}, became final only after the window's end, so it counts in the period after it.`,
      );
      return false;
    }
  }
  if (fromSeconds === null || reward.timestamp >= fromSeconds) return true;
  const start = await ends.at(fromSeconds - 1);
  if (start === null || slot <= start.final) return false;
  const final = await ends.finalizedAt(slot, start.block);
  note(
    `Note: ${made}, before the window's start, became final at ${utcText(final.seconds)}, within it, so it counts in the window, dated when it became final.`,
  );
  reward.timestamp = final.seconds;
  return true;
}

/**
 * Whether an epoch read falls in the window: a reward by when its block
 * became final (`rewardFalls`); an epoch placed alone with no reward, by
 * its end; an epoch taken as in the window by its place, with no reward,
 * falls in it.
 *
 * @param {?Object} window - The window (`timeWindow`), or null for none
 * @param {Object} found - What the epoch held (`readEpochReward`)
 * @param {EpochToRead} toRead - The epoch, and how it is placed
 * @param {{end: function(number): Promise<number>, windowEnds: ?Object, note: function(string): void}} places
 *   The ends of the epochs (`epochBlocks`), the window's ends (`windowEnds`), and the printer of notes
 * @returns {Promise<boolean>} Whether it does
 */
async function fallsInWindow(window, found, { epoch, alone }, places) {
  if (window === null) return true;
  if (found.outcome === "reward") {
    return rewardFalls(window, found, places.windowEnds, places.note);
  }
  return !alone || isInWindow(window, await places.end(epoch));
}

/**
 * Reads the account's rewards, epoch by epoch, from the last epoch
 * completed back.
 *
 * @param {import('@solana/web3.js').Connection} connection - The X1 connection
 * @param {import('@solana/web3.js').PublicKey} votePubkey - The vote account's public key
 * @param {number} currentEpoch - The chain's current epoch
 * @param {Object} reading - What to read, and what to print as it reads
 * @param {string} reading.log - "steps" for each step, as --verbose prints; "progress" for a progress bar
 *   and each reward as it is found, as the script prints without --verbose; "none" for nothing
 * @param {?number} reading.maxEpochs - How many of the last epochs completed to read, with no window; null
 *   for every one, and with a window
 * @param {?Object} reading.window - The window of time (`timeWindow`), or null for none; a reward falls in it
 *   when its block became final in it (`rewardFalls`)
 * @returns {Promise<{rewards: Array, outcomes: Array<{epoch: number, outcome: string}>}>} The rewards kept,
 *   each dated by its block's time, or, made before the window's start and final after it, when it became
 *   final; and the outcome of each epoch counted, those of the window, or every epoch read with no window,
 *   as `countEpochs` counts them
 * @throws {TypeError} When `reading` asks for what it cannot (`checkReading`)
 * @throws {Error} When a reward's block time, an epoch's end, or when a block became final at an end of the
 *   window, cannot be had
 */
export async function readEpochRewards(
  connection,
  votePubkey,
  currentEpoch,
  reading,
) {
  checkReading(reading);
  const { maxEpochs, window } = reading;
  const print = printers(reading.log);
  const verbose = print.steps;
  const blocks = epochBlocks(connection, verbose);
  const newest = currentEpoch - 1;
  const toRead =
    window === null
      ? lastEpochs(newest, maxEpochs)
      : await epochsInWindow(blocks.end, window, newest);
  const places = {
    end: blocks.end,
    windowEnds:
      window === null ? null : windowEnds(connection, verbose, newest, blocks),
    note: print.warn,
  };
  if (toRead.length > 0) {
    print.say(
      `Processing epochs from ${toRead[0].epoch} back to epoch ${toRead.at(-1).epoch}...`,
    );
  }

  const rewards = [];
  const outcomes = [];
  for (const [index, epochToRead] of toRead.entries()) {
    const { epoch } = epochToRead;
    const found = await readEpochReward(connection, votePubkey, epoch, verbose);
    if (await fallsInWindow(window, found, epochToRead, places)) {
      outcomes.push({ epoch, outcome: found.outcome });
      if (found.outcome === "reward") {
        rewards.push(found.reward);
        print.say(
          `Found reward in epoch ${epoch}: ${formatXnt(found.reward.lamports)} XNT`,
        );
      }
    } else if (verbose) {
      console.log(`Epoch ${epoch} falls outside the window.`);
    }
    print.progress(index + 1, toRead.length);
  }
  print.endProgress();

  const failed = outcomes.filter(({ outcome }) => outcome === "failed").length;
  if (failed > 0) {
    print.warn(
      `Warning: ${failed} epochs failed to query (skipped gracefully).`,
    );
  }

  return { rewards, outcomes };
}
