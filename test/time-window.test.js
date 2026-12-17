/**
 * Tests of the time zones --tz and config.json's timeZone name
 * (`settings/time-zone.js`), and of the window of time --from and --to
 * give, read on a zone's clock (`settings/time-window.js`).
 * @module test/time-window.test
 *
 * The moments the clocks jump come from the time zone data Node carries,
 * which Node 24 and 26 give alike: America/Chicago springs forward at
 * 2026-03-08 08:00:00 UTC, from 01:59:59 to 03:00:00, and falls back at
 * 2026-11-01 07:00:00 UTC, from 01:59:59 to 01:00:00; Africa/Cairo skips
 * the midnight of 2026-04-24 and shows the hour from 23:00 twice on
 * 2026-10-29; Australia/Lord_Howe falls back half an hour at 2026-04-04
 * 15:00:00 UTC, from 01:59:59 to 01:30:00; and Pacific/Apia skipped the
 * day 2011-12-30 whole.
 */

import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { inspect } from "node:util";
import * as sharedTimeZone from "crypto-price-fetchers/lib/time-zone";
import {
  canonicalTimeZone,
  computerTimeZone,
  TIME_ZONE,
  TIME_ZONE_FORMATS,
  TIME_ZONE_OR_COMPUTERS,
} from "../settings/time-zone.js";
import {
  CLOCK_TIME_FORMATS,
  isInWindow,
  isTimeWindow,
  timeWindow,
  windowWords,
} from "../settings/time-window.js";

/**
 * A moment in UTC, in seconds since 1970.
 *
 * @param {string} text - The moment, as YYYY-MM-DDTHH:MM:SSZ
 * @returns {number} Its seconds
 */
function utc(text) {
  return Date.parse(text) / 1000;
}

/**
 * The first and the last second of a window, in UTC, for the asserts.
 *
 * @param {string} [from] - --from
 * @param {string} [to] - --to
 * @param {string} zone - The zone
 * @returns {{from: ?string, to: ?string}} The seconds, as YYYY-MM-DDTHH:MM:SSZ
 */
function windowIn(from, to, zone) {
  const window = timeWindow({ from, to, zone });
  const text = (seconds) =>
    seconds === null
      ? null
      : new Date(seconds * 1000).toISOString().replace(".000Z", "Z");
  return { from: text(window.fromSeconds), to: text(window.toSeconds) };
}

describe("canonicalTimeZone", () => {
  it("is crypto-price-fetchers' own, which settings/time-zone.js gives a program of one's own", () => {
    assert.equal(canonicalTimeZone, sharedTimeZone.canonicalTimeZone);
  });

  it("takes a zone named in full, in any case, and UTC", () => {
    assert.equal(canonicalTimeZone("America/Chicago"), "America/Chicago");
    assert.equal(canonicalTimeZone("america/chicago"), "America/Chicago");
    assert.equal(canonicalTimeZone("UTC"), "UTC");
    assert.equal(canonicalTimeZone("utc"), "UTC");
  });

  it("names a zone by the name Node lists, or UTC, for a name the zone data keeps as another's", () => {
    assert.equal(canonicalTimeZone("Etc/UTC"), "UTC");
    assert.equal(canonicalTimeZone("Asia/Kolkata"), "Asia/Calcutta");
    assert.equal(canonicalTimeZone("US/Pacific"), "America/Los_Angeles");
  });

  it("drops a space before or after a name", () => {
    assert.equal(canonicalTimeZone(" America/Chicago"), "America/Chicago");
    assert.equal(canonicalTimeZone("utc "), "UTC");
  });

  it("refuses an abbreviation, a name with no slash but UTC, an unknown name, and no name, never correcting one", () => {
    for (const name of [
      "CST",
      "EST",
      "GMT",
      "Zulu",
      " EST ",
      "Nowhere/Land",
      "Etc/Unknown",
      "",
      undefined,
      null,
      7,
    ]) {
      assert.equal(canonicalTimeZone(name), null, JSON.stringify(name));
    }
  });
});

describe("computerTimeZone", () => {
  const before = process.env.TZ;

  afterEach(() => {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  });

  it("gives the zone TZ names, as Node reads it", () => {
    process.env.TZ = "Europe/Berlin";
    assert.equal(computerTimeZone(), "Europe/Berlin");
  });

  it("gives a zone canonicalTimeZone refuses, for a TZ Node cannot read", () => {
    process.env.TZ = "Nowhere/Land";
    assert.equal(canonicalTimeZone(computerTimeZone()), null);
  });
});

describe("the kinds of value of a time zone", () => {
  it("are those version 1.0.0 exported, their format taking what canonicalTimeZone takes", () => {
    assert.deepEqual(TIME_ZONE, {
      type: "string",
      format: "time-zone",
      description: "a time zone named in full, such as America/Chicago, or UTC",
    });
    assert.deepEqual(TIME_ZONE_OR_COMPUTERS, {
      type: ["string", "null"],
      format: "time-zone",
      description:
        "a time zone named in full, such as America/Chicago, or UTC, or null for this computer's own",
    });
    assert.deepEqual(Object.keys(TIME_ZONE_FORMATS), ["time-zone"]);
    const takes = TIME_ZONE_FORMATS["time-zone"];
    assert.equal(takes("America/Chicago"), true);
    assert.equal(takes("utc"), true);
    assert.equal(takes("CST"), false);
    assert.equal(takes("Nowhere/Land"), false);
  });
});

describe("the format of --from and --to", () => {
  const isClockTime = CLOCK_TIME_FORMATS["clock-time"];

  it("takes a date and time, in 24-hour time, and a day alone", () => {
    for (const text of [
      "2026-01-01 00:00:00",
      "2026-12-31 23:59:59",
      "2028-02-29",
      "2026-12-31",
    ]) {
      assert.equal(isClockTime(text), true, text);
    }
  });

  it("refuses a day the calendar does not have, a time past 23:59:59, and any other form", () => {
    for (const text of [
      "2026-02-29",
      "2026-13-01",
      "2026-12-31 24:00:00",
      "2026-12-31 23:60:00",
      "2026-12-31 23:59:60",
      "2026-12-31 11:59:59 PM",
      "2026-12-31T23:59:59",
      "2026-12-31 23:59",
      "12/31/2026",
      " 2026-12-31",
      "2026-12-31 ",
      "",
    ]) {
      assert.equal(isClockTime(text), false, text);
    }
  });
});

describe("timeWindow", () => {
  it("reads a year of days in UTC from the first second of its first day to the last of its last", () => {
    assert.deepEqual(windowIn("2026-01-01", "2026-12-31", "UTC"), {
      from: "2026-01-01T00:00:00Z",
      to: "2026-12-31T23:59:59Z",
    });
  });

  it("reads the same year on Chicago's clock, six hours behind UTC in winter", () => {
    assert.deepEqual(windowIn("2026-01-01", "2026-12-31", "America/Chicago"), {
      from: "2026-01-01T06:00:00Z",
      to: "2027-01-01T05:59:59Z",
    });
  });

  it("reads a date and time in summer on Chicago's clock, five hours behind UTC", () => {
    assert.deepEqual(
      windowIn("2026-07-04 09:30:00", "2026-07-04 17:00:00", "America/Chicago"),
      { from: "2026-07-04T14:30:00Z", to: "2026-07-04T22:00:00Z" },
    );
  });

  it("starts and ends a window at the jump, for a time the clock skips as it springs forward", () => {
    assert.deepEqual(
      windowIn("2026-03-08 02:30:00", undefined, "America/Chicago").from,
      "2026-03-08T08:00:00Z",
    );
    assert.deepEqual(
      windowIn(undefined, "2026-03-08 02:30:00", "America/Chicago").to,
      "2026-03-08T07:59:59Z",
    );
  });

  it("starts a window at the first and ends it at the second, for a time the clock shows twice as it falls back", () => {
    assert.deepEqual(
      windowIn("2026-11-01 01:30:00", "2026-11-01 01:30:00", "America/Chicago"),
      { from: "2026-11-01T06:30:00Z", to: "2026-11-01T07:30:00Z" },
    );
  });

  it("starts a day whose midnight the clock skips at the jump, and holds both of a day's hours the clock shows twice", () => {
    assert.deepEqual(windowIn("2026-04-24", "2026-04-24", "Africa/Cairo"), {
      from: "2026-04-23T22:00:00Z",
      to: "2026-04-24T20:59:59Z",
    });
    assert.deepEqual(windowIn("2026-10-29", "2026-10-29", "Africa/Cairo"), {
      from: "2026-10-28T21:00:00Z",
      to: "2026-10-29T21:59:59Z",
    });
  });

  it("holds the half hour Lord Howe Island's clock shows twice", () => {
    assert.deepEqual(
      windowIn(
        "2026-04-05 01:45:00",
        "2026-04-05 01:45:00",
        "Australia/Lord_Howe",
      ),
      { from: "2026-04-04T14:45:00Z", to: "2026-04-04T15:15:00Z" },
    );
  });

  it("leaves an end out when its option is", () => {
    assert.deepEqual(windowIn("2026-01-01", undefined, "UTC"), {
      from: "2026-01-01T00:00:00Z",
      to: null,
    });
    assert.deepEqual(windowIn(undefined, "2026-12-31", "UTC"), {
      from: null,
      to: "2026-12-31T23:59:59Z",
    });
    assert.equal(timeWindow({ zone: "UTC" }), null);
  });

  it("reads a year before 100 as that year, not as one of the 1900s", () => {
    assert.deepEqual(windowIn("0050-01-01", "0050-01-01", "UTC"), {
      from: "0050-01-01T00:00:00Z",
      to: "0050-01-01T23:59:59Z",
    });
  });

  it("refuses a window whose --from comes after its --to", () => {
    assert.throws(
      () =>
        timeWindow({
          from: "2027-01-01",
          to: "2026-12-31",
          zone: "America/Chicago",
        }),
      /--from, 2027-01-01, comes after --to, 2026-12-31/,
    );
  });

  it("refuses an end that is no date and time or day the calendar has, and a zone not as canonicalTimeZone gives it, naming it, as a program that calls it may give them", () => {
    const end =
      "must be a date and time written YYYY-MM-DD HH:MM:SS, in 24-hour time, or a day written YYYY-MM-DD, of a day the calendar has";
    const zone =
      "timeWindow's zone must be a time zone as canonicalTimeZone gives it, such as America/Chicago, or UTC";
    for (const [ends, message] of [
      [
        { from: "2026/01/01", zone: "UTC" },
        `timeWindow's from ${end}: it is 2026/01/01.`,
      ],
      [
        { to: "2026-02-30", zone: "UTC" },
        `timeWindow's to ${end}: it is 2026-02-30.`,
      ],
      [
        { from: "2026-01-01", to: "2026-12-31 24:00:00", zone: "UTC" },
        `timeWindow's to ${end}: it is 2026-12-31 24:00:00.`,
      ],
      [
        { from: 20260101, zone: "UTC" },
        `timeWindow's from ${end}: it is 20260101.`,
      ],
      [{ from: "2026-01-01", zone: "EST" }, `${zone}: it is EST.`],
      [
        { from: "2026-01-01", zone: "america/chicago" },
        `${zone}: it is america/chicago.`,
      ],
      [{ to: "2026-12-31" }, `${zone}: it is undefined.`],
    ]) {
      assert.throws(() => timeWindow(ends), { name: "TypeError", message });
    }
  });

  it("refuses a window of times the clock skips, such as the day Samoa's clock skipped", () => {
    assert.throws(
      () =>
        timeWindow({
          from: "2011-12-30",
          to: "2011-12-30",
          zone: "Pacific/Apia",
        }),
      /the clock of Pacific\/Apia skips every time from --from, 2011-12-30, to --to, 2011-12-30/,
    );
  });
});

describe("isInWindow", () => {
  const window = timeWindow({
    from: "2026-01-01",
    to: "2026-12-31",
    zone: "UTC",
  });

  it("holds both its ends, and nothing a second outside them", () => {
    assert.equal(isInWindow(window, utc("2026-01-01T00:00:00Z")), true);
    assert.equal(isInWindow(window, utc("2026-12-31T23:59:59Z")), true);
    assert.equal(isInWindow(window, utc("2025-12-31T23:59:59Z")), false);
    assert.equal(isInWindow(window, utc("2027-01-01T00:00:00Z")), false);
  });

  it("takes a copy of a window, as a program that keeps it as JSON may give", () => {
    const copy = JSON.parse(JSON.stringify(window));
    assert.equal(isInWindow(copy, utc("2026-06-01T00:00:00Z")), true);
    assert.equal(
      windowWords({ ...window }, null),
      "2026-01-01 00:00:00 UTC to 2026-12-31 23:59:59 UTC",
    );
  });

  it("holds every moment past an end left out", () => {
    const open = timeWindow({ from: "2026-01-01", zone: "UTC" });
    assert.equal(isInWindow(open, utc("2099-01-01T00:00:00Z")), true);
    assert.equal(isInWindow(open, utc("2025-12-31T23:59:59Z")), false);
  });

  it("refuses a value not of a window's form, null among them, naming it, as a program that calls it may give", () => {
    for (const [value, words] of [
      [null, "null"],
      [{}, "{}"],
      [
        { from: "2026-01-01", zone: "UTC" },
        "{ from: '2026-01-01', zone: 'UTC' }",
      ],
    ]) {
      assert.throws(() => isInWindow(value, utc("2026-06-01T00:00:00Z")), {
        name: "TypeError",
        message: `isInWindow's window must be one timeWindow gives: it is ${words}.`,
      });
    }
  });
});

describe("isTimeWindow", () => {
  it("tells a window timeWindow gives, each end given or left out, from any other value", () => {
    for (const ends of [
      { from: "2026-01-01", to: "2026-12-31" },
      { from: "2026-01-01" },
      { to: "2026-12-31" },
    ]) {
      const window = timeWindow({ ...ends, zone: "America/Chicago" });
      assert.equal(isTimeWindow(window), true, JSON.stringify(ends));
      assert.equal(isTimeWindow({ ...window }), true, JSON.stringify(ends));
    }
    const year = timeWindow({
      from: "2026-01-01",
      to: "2026-12-31",
      zone: "UTC",
    });
    for (const value of [
      null,
      undefined,
      "2026",
      {},
      { from: "2026-01-01", to: "2026-12-31", zone: "UTC" },
      { ...year, fromSeconds: null, toSeconds: null },
      { ...year, fromSeconds: year.toSeconds, toSeconds: year.fromSeconds },
      { ...year, fromSeconds: year.fromSeconds + 0.5 },
      { ...year, toSeconds: String(year.toSeconds) },
      { ...year, zone: "america/chicago" },
      { ...year, zone: undefined },
    ]) {
      assert.equal(isTimeWindow(value), false, String(JSON.stringify(value)));
    }
  });
});

describe("windowWords", () => {
  it("names each end on the zone's clock and in UTC", () => {
    assert.equal(
      windowWords(
        timeWindow({
          from: "2026-01-01",
          to: "2026-12-31",
          zone: "America/Chicago",
        }),
        null,
      ),
      "2026-01-01 00:00:00 America/Chicago (2026-01-01 06:00:00 UTC) to 2026-12-31 23:59:59 America/Chicago (2027-01-01 05:59:59 UTC)",
    );
  });

  it("names each end once in UTC, and an end left out by the epoch it reaches", () => {
    assert.equal(
      windowWords(timeWindow({ from: "2026-01-01", zone: "UTC" }), null),
      "2026-01-01 00:00:00 UTC to the last epoch completed",
    );
    assert.equal(
      windowWords(timeWindow({ to: "2026-12-31", zone: "UTC" }), null),
      "the first epoch to 2026-12-31 23:59:59 UTC",
    );
  });

  it("names every epoch, or the last ones --epochs asks for, with no window", () => {
    assert.equal(
      windowWords(null, null),
      "the first epoch to the last epoch completed",
    );
    assert.equal(windowWords(null, 20), "the last 20 epochs completed");
  });

  it("refuses a count of epochs that is neither null nor, with no window, a whole number above 0, as a program that calls it may give", () => {
    const year = timeWindow({
      from: "2026-01-01",
      to: "2026-12-31",
      zone: "UTC",
    });
    for (const [window, epochs] of [
      [year, undefined],
      [null, undefined],
      [null, 0],
      [null, 2.5],
      [null, "20"],
      [year, 5],
    ]) {
      assert.throws(() => windowWords(window, epochs), {
        name: "TypeError",
        message: `windowWords' epochs must be null, or, with no window, a whole number above 0: it is ${inspect(epochs)}.`,
      });
    }
  });

  it("refuses a value not of a window's form, naming it, as a program that calls it may give", () => {
    for (const [value, words] of [
      [{}, "{}"],
      ["2026", "2026"],
      [
        { from: "2026-01-01", to: "2026-12-31", zone: "UTC" },
        "{ from: '2026-01-01', to: '2026-12-31', zone: 'UTC' }",
      ],
    ]) {
      assert.throws(() => windowWords(value, null), {
        name: "TypeError",
        message: `windowWords' window must be one timeWindow gives, or null: it is ${words}.`,
      });
    }
  });
});
