/**
 * Tests of what `readEpochRewards` (`rewards/epochs.js`) is asked to read,
 * and to print: a reading it cannot take is refused, naming what is wrong,
 * before the chain is asked anything.
 * @module test/epochs.test
 *
 * The rest of the module is tested through the programs that use it: its
 * reading of every epoch, of the last ones and of a window, each with
 * `log` "steps" or "progress", by the test files that run the whole
 * script, and with `log` "none" by the example of the rewards in
 * `test/run-programmatically.test.js`.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readEpochRewards } from "../rewards/epochs.js";
import { timeWindow } from "../settings/time-window.js";

/** A connection that fails the reading if it is asked anything at all. */
const UNASKED = new Proxy(
  {},
  {
    get: (_, name) => {
      throw new Error(`The connection was asked for ${String(name)}`);
    },
  },
);

/** The year 2026 in UTC. */
const YEAR = timeWindow({ from: "2026-01-01", to: "2026-12-31", zone: "UTC" });

/** Readings refused, each with the message that names what is wrong. */
const REFUSED = Object.freeze([
  [
    { log: "quiet", maxEpochs: null, window: null },
    `readEpochRewards' log must be "steps", "progress" or "none": it is quiet.`,
  ],
  [
    { maxEpochs: null, window: null },
    `readEpochRewards' log must be "steps", "progress" or "none": it is undefined.`,
  ],
  [
    { log: "none", maxEpochs: null },
    "readEpochRewards' window must be one timeWindow gives, or null: it is undefined.",
  ],
  [
    { log: "none", maxEpochs: null, window: "2026" },
    "readEpochRewards' window must be one timeWindow gives, or null: it is 2026.",
  ],
  [
    { log: "none", maxEpochs: null, window: {} },
    "readEpochRewards' window must be one timeWindow gives, or null: it is {}.",
  ],
  [
    {
      log: "none",
      maxEpochs: null,
      window: { from: "2026-11-01", to: "2026-11-07", zone: "UTC" },
    },
    "readEpochRewards' window must be one timeWindow gives, or null: it is { from: '2026-11-01', to: '2026-11-07', zone: 'UTC' }.",
  ],
  [
    { log: "none", window: null },
    "readEpochRewards' maxEpochs must be null, or, with no window, a whole number above 0: it is undefined.",
  ],
  [
    { log: "none", maxEpochs: 0, window: null },
    "readEpochRewards' maxEpochs must be null, or, with no window, a whole number above 0: it is 0.",
  ],
  [
    { log: "none", maxEpochs: "20", window: null },
    "readEpochRewards' maxEpochs must be null, or, with no window, a whole number above 0: it is '20'.",
  ],
  [
    { log: "none", maxEpochs: 2.5, window: null },
    "readEpochRewards' maxEpochs must be null, or, with no window, a whole number above 0: it is 2.5.",
  ],
  [
    { log: "none", maxEpochs: 5, window: YEAR },
    "readEpochRewards' maxEpochs must be null, or, with no window, a whole number above 0: it is 5.",
  ],
]);

describe("readEpochRewards' reading", () => {
  it("refuses a log, a window or a maxEpochs it cannot take, naming it, before the chain is asked", async () => {
    for (const [reading, message] of REFUSED) {
      await assert.rejects(readEpochRewards(UNASKED, null, 500, reading), {
        name: "TypeError",
        message,
      });
    }
  });
});
