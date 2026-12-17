/**
 * Tests of x1-validator-fetch-total-earnings.js, the real script, reading the
 * rewards of a window of time, `--from` to `--to` on the clock of `--tz`'s
 * zone, run in a child process against a stand-in X1 endpoint and a
 * stand-in GeckoTerminal, so they ask nothing outside the computer.
 * @module test/time-window-run.test
 *
 * The stand-in chain's epochs run about 22 hours each, 216,000 slots at
 * 0.366 seconds, back from 2026-11-10 12:00:00 UTC, so with its current
 * epoch 500 the rewards of epochs 493 to 496 are paid at 2026-11-05
 * 00:08:18, 2026-11-05 22:05:54, 2026-11-06 20:03:30 and 2026-11-07
 * 18:01:06, in UTC. Epoch 493's falls on 2026-11-05 in UTC and on
 * 2026-11-04 on Chicago's clock, six hours behind UTC in November, so the
 * zone a window is read in shows. Each block becomes final 32 slots, 12
 * seconds, after it is made, as X1's do, so a reward made in a window's
 * last 12 seconds counts after it.
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  finalSeconds,
  rewardSeconds,
  rewardSlot,
} from "./helpers/stand-in-x1.js";
import {
  HOUR,
  flatCandles,
  hourOf,
  metric,
  runScript,
  startStandIns,
} from "./helpers/run-script.js";

/**
 * A moment as --from and --to take it, in UTC.
 *
 * @param {number} seconds - The moment, in unix seconds
 * @returns {string} The moment, as YYYY-MM-DD HH:MM:SS
 */
function clockTimeInUtc(seconds) {
  return new Date(seconds * 1000).toISOString().slice(0, 19).replace("T", " ");
}

/**
 * The epochs of a run's rows, oldest first, as the rows hold them.
 *
 * @param {{rows: ?Array<Object>}} run - The run
 * @returns {number[]} The epochs
 */
function epochsOf(run) {
  return (run.rows ?? []).map((row) => Number(row.Epoch));
}

/**
 * The stand-in GeckoTerminal's market: flat candles over every reward of
 * the chain's epochs from a first one on.
 *
 * @param {number} firstEpoch - The first epoch whose reward the candles cover
 * @returns {function(Object): Object} The market, from the chain's settings
 */
function flatMarketFrom(firstEpoch) {
  return (chain) => ({
    candles: flatCandles(
      hourOf(rewardSeconds(chain, firstEpoch)) - 48 * HOUR,
      hourOf(rewardSeconds(chain, chain.currentEpoch - 1)) + HOUR,
      0.2,
    ),
  });
}

/** What a run's window line says, as the console shows it. */
const WINDOW_LINE = /^Window: (.*)$/m;

describe("x1-validator-fetch-total-earnings.js, a window in UTC over recent epochs", () => {
  let standIns;
  let run;
  let chain;

  before(async () => {
    // Epoch 496 is answered with no reward, and 497's query fails
    standIns = await startStandIns(
      { noRewardEpochs: [496], failEpochs: [497] },
      flatMarketFrom(490),
    );
    chain = standIns.x1.chain;
    run = await runScript({
      rpcUrl: standIns.x1.url,
      geckoTerminalUrl: standIns.server.url,
      args: [
        "--from",
        clockTimeInUtc(rewardSeconds(chain, 494)),
        "--to",
        clockTimeInUtc(rewardSeconds(chain, 498)),
        "--tz",
        "UTC",
        "--json",
      ],
      timeoutMs: 60_000,
    });
  });

  after(async () => {
    await standIns?.close();
  });

  it("keeps the rewards whose blocks became final in the window: the one made at its first second, and not the one made at its last, final only after it, which a note names", () => {
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(epochsOf(run), [494, 495]);
    assert.ok(
      run.stderr.includes(
        `Note: epoch 498's reward, in a block made at ${clockTimeInUtc(rewardSeconds(chain, 498))} UTC, became final only after the window's end, so it counts in the period after it.`,
      ),
      run.stderr,
    );
  });

  it("asks the chain for final blocks only", () => {
    assert.deepEqual([...chain.commitments], ["finalized"]);
  });

  it("counts the epochs in the window, the one with no reward and the one whose query failed among them, and not the one whose reward became final after it", () => {
    assert.equal(metric(run.analytics, "Total Epochs Processed"), "4");
    assert.equal(metric(run.analytics, "Epochs Without a Reward"), "1");
    assert.equal(metric(run.analytics, "Failed Epoch Queries"), "1");
  });

  it("asks the rewards of the window's epochs and the one before them only, its count of epochs shown as it goes", () => {
    assert.equal(chain.asks.getInflationReward, 6);
    assert.match(
      run.stdout,
      /Processing epochs from 498 back to epoch 493\.\.\./,
    );
    assert.match(run.stdout, /\(5\/6 epochs\)/);
  });

  it("names the window in the console, the analytics CSV and both JSON files", () => {
    const words = `${clockTimeInUtc(rewardSeconds(chain, 494))} UTC to ${clockTimeInUtc(rewardSeconds(chain, 498))} UTC`;
    assert.equal(WINDOW_LINE.exec(run.stdout)?.[1], words);
    assert.equal(metric(run.analytics, "Window"), words);
    assert.equal(run.json.summary.window, words);
    assert.deepEqual(
      run.analyticsJson.find(({ Metric }) => Metric === "Window"),
      { Metric: "Window", Value: words },
    );
  });

  it("keeps a reward made a second before the window's start, which became final within it, dated when it became final, which a note names", async () => {
    const made = rewardSeconds(chain, 494);
    const final = finalSeconds(chain, rewardSlot(chain, 494));
    assert.ok(final > made + 1, "the reward became final after the start");
    const inside = await runScript({
      rpcUrl: standIns.x1.url,
      geckoTerminalUrl: standIns.server.url,
      args: [
        "--from",
        clockTimeInUtc(made + 1),
        "--to",
        clockTimeInUtc(rewardSeconds(chain, 498) - 1),
        "--tz",
        "UTC",
      ],
      timeoutMs: 60_000,
    });
    assert.equal(inside.code, 0, inside.stderr);
    assert.deepEqual(epochsOf(inside), [494, 495]);
    assert.equal(inside.rows[0]["Reward Date (UTC)"], clockTimeInUtc(final));
    assert.ok(
      inside.stderr.includes(
        `Note: epoch 494's reward, in a block made at ${clockTimeInUtc(made)} UTC, before the window's start, became final at ${clockTimeInUtc(final)} UTC, within it, so it counts in the window, dated when it became final.`,
      ),
      inside.stderr,
    );
  });

  it("drops a reward final before the window's start, and one made after its end", async () => {
    const outside = await runScript({
      rpcUrl: standIns.x1.url,
      geckoTerminalUrl: standIns.server.url,
      args: [
        "--from",
        clockTimeInUtc(finalSeconds(chain, rewardSlot(chain, 494)) + 1),
        "--to",
        clockTimeInUtc(rewardSeconds(chain, 498) - 1),
        "--tz",
        "UTC",
      ],
      timeoutMs: 60_000,
    });
    assert.equal(outside.code, 0, outside.stderr);
    assert.deepEqual(epochsOf(outside), [495]);
  });
});

describe("x1-validator-fetch-total-earnings.js, a reward whose block became final in the hour after it was made", () => {
  it("dates and prices it by the hour it became final, as a window that starts at that hour keeps it", async () => {
    // The chain's clock is set so that epoch 494's reward is made at
    // 21:59:57 UTC and becomes final 12 seconds later, at 22:00:09, and
    // the pool's price is 0.2 before 22:00 and 0.3 from it
    const hour = Date.UTC(2026, 10, 5, 22, 0, 0) / 1000;
    const atZero = { currentEpoch: 500, nowSeconds: 0, epochShifts: {} };
    const nowSeconds =
      hour - 3 - rewardSeconds({ ...atZero, skippedEpochStarts: {} }, 494);
    const standIns = await startStandIns({ nowSeconds }, () => ({
      candles: [
        ...flatCandles(hour - 48 * HOUR, hour - HOUR, 0.2),
        ...flatCandles(hour, hour + 48 * HOUR, 0.3),
      ],
    }));
    try {
      const chain = standIns.x1.chain;
      assert.equal(rewardSeconds(chain, 494), hour - 3);
      const final = finalSeconds(chain, rewardSlot(chain, 494));
      assert.equal(final, hour + 9);
      const run = await runScript({
        rpcUrl: standIns.x1.url,
        geckoTerminalUrl: standIns.server.url,
        args: [
          "--from",
          clockTimeInUtc(hour),
          "--to",
          clockTimeInUtc(hour + 60),
          "--tz",
          "UTC",
        ],
        timeoutMs: 60_000,
      });
      assert.equal(run.code, 0, run.stderr);
      assert.deepEqual(epochsOf(run), [494]);
      assert.equal(run.rows[0]["Reward Date (UTC)"], clockTimeInUtc(final));
      assert.equal(Number(run.rows[0]["XNT Price (USD)"]), 0.3);
    } finally {
      await standIns.close();
    }
  });
});

describe("x1-validator-fetch-total-earnings.js, a window of days in a time zone", () => {
  let standIns;

  before(async () => {
    standIns = await startStandIns({}, flatMarketFrom(490));
  });

  after(async () => {
    await standIns?.close();
  });

  /**
   * Runs the script over the days 2026-11-05 to 2026-11-07.
   *
   * @param {Object} more - What the run adds
   * @param {string[]} [more.args=[]] - Its arguments beyond --from and --to
   * @param {Object} [more.config={}] - Its config.json's settings
   * @returns {Promise<Object>} The run (`runScript`)
   */
  function runDays({ args = [], config = {} }) {
    return runScript({
      rpcUrl: standIns.x1.url,
      geckoTerminalUrl: standIns.server.url,
      args: ["--from", "2026-11-05", "--to", "2026-11-07", ...args],
      config,
      env: { TZ: "America/Chicago" },
      timeoutMs: 60_000,
    });
  }

  it("reads the days on this computer's clock, from the first second of the first to the last of the last, when neither --tz nor config.json names a zone", async () => {
    const run = await runDays({});
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(epochsOf(run), [494, 495, 496]);
    assert.equal(
      WINDOW_LINE.exec(run.stdout)?.[1],
      "2026-11-05 00:00:00 America/Chicago (2026-11-05 06:00:00 UTC) to 2026-11-07 23:59:59 America/Chicago (2026-11-08 05:59:59 UTC)",
    );
  });

  it("reads them on the clock of config.json's timeZone, named in any case, a space around it dropped, over this computer's", async () => {
    const run = await runDays({ config: { timeZone: " asia/tokyo " } });
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(epochsOf(run), [493, 494, 495]);
    assert.equal(
      WINDOW_LINE.exec(run.stdout)?.[1],
      "2026-11-05 00:00:00 Asia/Tokyo (2026-11-04 15:00:00 UTC) to 2026-11-07 23:59:59 Asia/Tokyo (2026-11-07 14:59:59 UTC)",
    );
  });

  it("reads them on the clock of --tz over config.json's timeZone", async () => {
    const run = await runDays({
      args: ["--tz", "UTC"],
      config: { timeZone: "Asia/Tokyo" },
    });
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(epochsOf(run), [493, 494, 495, 496]);
    assert.equal(
      WINDOW_LINE.exec(run.stdout)?.[1],
      "2026-11-05 00:00:00 UTC to 2026-11-07 23:59:59 UTC",
    );
  });

  it("finds no reward, with exit code 0, in a window after the last epoch completed, asking the last epoch's reward only", async () => {
    const asked = standIns.x1.chain.asks.getInflationReward ?? 0;
    const run = await runScript({
      rpcUrl: standIns.x1.url,
      geckoTerminalUrl: standIns.server.url,
      args: ["--from", "2027-06-01", "--tz", "UTC"],
      timeoutMs: 60_000,
    });
    assert.equal(run.code, 0, run.stderr);
    assert.match(run.stdout, /No rewards found\./);
    assert.equal(standIns.x1.chain.asks.getInflationReward - asked, 1);
  });

  it("asks no epoch's end when it reads the last epochs --epochs asks for", async () => {
    const before = { ...standIns.x1.chain.asks };
    const run = await runScript({
      rpcUrl: standIns.x1.url,
      geckoTerminalUrl: standIns.server.url,
      args: ["--epochs", "3"],
      timeoutMs: 60_000,
    });
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(epochsOf(run), [497, 498, 499]);
    assert.equal(
      WINDOW_LINE.exec(run.stdout)?.[1],
      "the last 3 epochs completed",
    );
    const asks = standIns.x1.chain.asks;
    assert.equal(asks.getEpochSchedule, before.getEpochSchedule);
    assert.equal(asks.getBlocksWithLimit, before.getBlocksWithLimit);
  });
});

describe("x1-validator-fetch-total-earnings.js, a window whose end is an epoch whose next one's first slot was skipped", () => {
  it("ends the epoch at the first block of the next, as X1 skipped the first slot of four epochs", async () => {
    const standIns = await startStandIns(
      { skippedEpochStarts: { 497: 4 } },
      flatMarketFrom(490),
    );
    try {
      const chain = standIns.x1.chain;
      const run = await runScript({
        rpcUrl: standIns.x1.url,
        geckoTerminalUrl: standIns.server.url,
        args: [
          "--from",
          clockTimeInUtc(rewardSeconds(chain, 495)),
          "--to",
          // A minute after epoch 496's reward, so its block is final by then
          clockTimeInUtc(rewardSeconds(chain, 496) + 60),
          "--tz",
          "UTC",
        ],
        timeoutMs: 60_000,
      });
      assert.equal(run.code, 0, run.stderr);
      assert.deepEqual(epochsOf(run), [495, 496]);
      assert.ok(chain.asks.getBlocksWithLimit > 0);
    } finally {
      await standIns.close();
    }
  });

  it("stops with exit code 1, naming the epoch, when the chain has no block yet in the epoch after the last one completed", async () => {
    const standIns = await startStandIns(
      { skippedEpochStarts: { 500: 5000 } },
      flatMarketFrom(490),
    );
    try {
      const run = await runScript({
        rpcUrl: standIns.x1.url,
        geckoTerminalUrl: standIns.server.url,
        args: ["--to", "2026-11-07", "--tz", "UTC"],
        timeoutMs: 60_000,
      });
      assert.equal(run.code, 1);
      assert.match(run.stderr, /so the end of epoch 499 is unknown/);
      assert.equal(run.rows, null);
    } finally {
      await standIns.close();
    }
  });

  it("stops for the end of the last epoch completed only when the window needs it: a --from after the end of epoch 16 does, and one no later, the end itself among them, does not", async () => {
    const standIns = await startStandIns(
      { currentEpoch: 30, skippedEpochStarts: { 30: 5000 } },
      flatMarketFrom(0),
    );
    try {
      const chain = standIns.x1.chain;
      const from = (epoch) => ({
        rpcUrl: standIns.x1.url,
        geckoTerminalUrl: standIns.server.url,
        args: [
          "--from",
          clockTimeInUtc(rewardSeconds(chain, epoch)),
          "--tz",
          "UTC",
        ],
        timeoutMs: 60_000,
      });
      const late = await runScript(from(20));
      assert.equal(late.code, 1);
      assert.match(late.stderr, /so the end of epoch 29 is unknown/);
      const atTheEnd = await runScript(from(16));
      assert.equal(atTheEnd.code, 0, atTheEnd.stderr);
      assert.deepEqual(
        epochsOf(atTheEnd),
        Array.from({ length: 14 }, (_, index) => 16 + index),
      );
      const early = await runScript(from(10));
      assert.equal(early.code, 0, early.stderr);
      assert.deepEqual(
        epochsOf(early),
        Array.from({ length: 20 }, (_, index) => 10 + index),
      );
    } finally {
      await standIns.close();
    }
  });
});

describe("x1-validator-fetch-total-earnings.js, a window over X1's early epochs, whose ends are out of order", () => {
  it("places each of epochs 0 to 15 by its own time, its reward's, or its end's when it has none", async () => {
    // Epoch 9's blocks moved back two and a half epochs, so epoch 8 ends
    // before epoch 7, as X1's did after its rollback; epochs 3 and 15
    // fail, and 12 has no reward
    const standIns = await startStandIns(
      {
        currentEpoch: 30,
        epochShifts: { 9: -197_640 },
        failEpochs: [3, 15],
        noRewardEpochs: [12],
      },
      flatMarketFrom(0),
    );
    try {
      const chain = standIns.x1.chain;
      const from = rewardSeconds(chain, 7) - 60;
      assert.ok(rewardSeconds(chain, 8) < from, "epoch 8 ends after 7");
      const run = await runScript({
        rpcUrl: standIns.x1.url,
        geckoTerminalUrl: standIns.server.url,
        args: ["--from", clockTimeInUtc(from), "--tz", "UTC"],
        timeoutMs: 60_000,
      });
      assert.equal(run.code, 0, run.stderr);
      const kept = Array.from({ length: 30 }, (_, epoch) => epoch).filter(
        (epoch) => ![3, 8, 12, 15].includes(epoch) && epoch >= 7,
      );
      assert.deepEqual(epochsOf(run), kept);
      assert.equal(metric(run.analytics, "Total Epochs Processed"), "22");
      assert.equal(metric(run.analytics, "Epochs Without a Reward"), "1");
      assert.equal(
        metric(run.analytics, "Early Epoch Failures (expected from rollback)"),
        "1",
      );
      assert.equal(
        metric(run.analytics, "Unexpected Failed Epoch Queries"),
        "0",
      );
    } finally {
      await standIns.close();
    }
  });

  it("places each epoch by its own time on a chain younger than 16 epochs", async () => {
    const standIns = await startStandIns(
      { currentEpoch: 10 },
      flatMarketFrom(0),
    );
    try {
      const chain = standIns.x1.chain;
      const run = await runScript({
        rpcUrl: standIns.x1.url,
        geckoTerminalUrl: standIns.server.url,
        args: [
          "--from",
          clockTimeInUtc(rewardSeconds(chain, 5)),
          "--to",
          clockTimeInUtc(rewardSeconds(chain, 8)),
          "--tz",
          "UTC",
        ],
        timeoutMs: 60_000,
      });
      assert.equal(run.code, 0, run.stderr);
      assert.deepEqual(epochsOf(run), [5, 6, 7, 8]);
      assert.equal(chain.asks.getInflationReward, 10);
    } finally {
      await standIns.close();
    }
  });
});

describe("x1-validator-fetch-total-earnings.js, a window it refuses", () => {
  let standIns;

  before(async () => {
    standIns = await startStandIns({}, flatMarketFrom(490));
  });

  after(async () => {
    await standIns?.close();
  });

  /**
   * Runs the script, and checks it stopped with exit code 1 before it
   * asked the chain anything.
   *
   * @param {Object} more - What the run adds
   * @param {string[]} more.args - Its arguments
   * @param {Object} [more.config={}] - Its config.json's settings
   * @param {Object<string, string>} [more.env={}] - Its environment beyond the test's
   * @returns {Promise<string>} What it wrote to stderr
   */
  async function refused({ args, config = {}, env = {} }) {
    const asked = standIns.x1.chain.requests;
    const run = await runScript({
      rpcUrl: standIns.x1.url,
      geckoTerminalUrl: standIns.server.url,
      args,
      config,
      env,
      timeoutMs: 60_000,
    });
    assert.equal(run.code, 1, run.stdout);
    assert.equal(standIns.x1.chain.requests, asked, "the chain was asked");
    return run.stderr;
  }

  it("refuses a day the calendar does not have, naming the option and the form it takes", async () => {
    const stderr = await refused({ args: ["--from", "2026-02-30"] });
    assert.ok(
      stderr.includes(
        "option '--from <time>' argument '2026-02-30' is invalid. Not a date and time written YYYY-MM-DD HH:MM:SS, in 24-hour time, or a day written YYYY-MM-DD.",
      ),
      stderr,
    );
  });

  it("refuses a time zone abbreviation, naming the option", async () => {
    const stderr = await refused({ args: ["--tz", "CST"] });
    assert.match(stderr, /option '--tz <zone>' argument 'CST' is invalid/);
  });

  it("refuses a window whose --from comes after its --to", async () => {
    const stderr = await refused({
      args: ["--from", "2027-01-01", "--to", "2026-12-31", "--tz", "UTC"],
    });
    assert.match(stderr, /--from, 2027-01-01, comes after --to, 2026-12-31/);
  });

  it("refuses a time typed after its date without quotes, saying how to quote it", async () => {
    const stderr = await refused({ args: ["--to", "2026-12-31", "23:59:59"] });
    assert.ok(
      stderr.includes(
        `error: unexpected argument '23:59:59': a date with its time is one value, in quotes, as --to "2026-12-31 23:59:59"`,
      ),
      stderr,
    );
  });

  it("refuses an argument no option takes", async () => {
    const stderr = await refused({ args: ["2026"] });
    assert.match(stderr, /error: unexpected argument '2026'/);
  });

  it("refuses --from or --to with --epochs, typed or set in config.json", async () => {
    assert.match(
      await refused({ args: ["--epochs", "5", "--from", "2026-01-01"] }),
      /cannot be used with/,
    );
    const stderr = await refused({
      args: ["--to", "2026-12-31"],
      config: { epochs: 5 },
    });
    assert.match(stderr, /cannot be used with/);
    assert.match(stderr, /\(set in config\.json\)/);
  });

  it("refuses a window when this computer's time zone is one Node cannot read, or one --tz does not take, and neither --tz nor config.json names one", async () => {
    const unread = await refused({
      args: ["--from", "2026-01-01"],
      env: { TZ: "Nowhere/Land" },
    });
    assert.ok(
      unread.includes(
        "This computer's time zone, which Node cannot read, is not one --tz takes: name the zone with --tz, or with config.json's timeZone",
      ),
      unread,
    );
    const untaken = await refused({
      args: ["--from", "2026-01-01"],
      env: { TZ: "Etc/GMT+5" },
    });
    assert.ok(
      untaken.includes(
        "This computer's time zone, Etc/GMT+5, is not one --tz takes",
      ),
      untaken,
    );
  });
});
