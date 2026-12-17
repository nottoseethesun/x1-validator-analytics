/**
 * @fileoverview
 * The window of time whose rewards a run keeps: `--from` and `--to`, each
 * a date and time on the clock of a time zone, `--tz`'s, read into the
 * moments the window starts and ends.
 *
 * What: each is written YYYY-MM-DD HH:MM:SS, in 24-hour time, or as a day
 * alone, YYYY-MM-DD, which stands for its 00:00:00 with --from and its
 * 23:59:59 with --to, so `--from 2026-01-01 --to 2026-12-31` is every
 * second of the year 2026. The window starts at the first second at which
 * the zone's clock shows --from or a later time, and ends at the last
 * second at which it shows --to or an earlier one, both seconds in the
 * window. So a time the clock skips as it springs forward, such as 02:30 in
 * America/Chicago on 2026-03-08, starts the window at 03:00:00, the first
 * second the clock shows after its jump, or ends it at 01:59:59, the last
 * second before; and a time it shows twice as it falls back, such as 01:30
 * there on 2026-11-01, starts the window at the first and ends it at the
 * second, so the window holds both. Either end may be left out: the window
 * then reaches back to the first epoch, or up to the last one completed. A
 * window that holds no second is refused: its --from after its --to, or
 * every time from one to the other a time the clock skips.
 *
 * How: a day is read with crypto-price-fetchers' `dayStartSeconds`
 * (`crypto-price-fetchers/lib/calendar-day`), which refuses a day the
 * calendar does not have, such as 2026-02-30; a time of day, from 00:00:00
 * to 23:59:59. The zone's clock is read with `settings/time-zone.js`, and
 * its name checked with crypto-price-fetchers' `canonicalTimeZone`
 * (`crypto-price-fetchers/lib/time-zone`). The
 * script's parsers refuse an end or a zone it cannot take before it reads
 * the window; a program of one's own that calls `timeWindow`, `isInWindow`
 * or `windowWords` gets a TypeError naming the value, never a window, an
 * answer or words that leave it out. A window is one `timeWindow` gives,
 * or a copy of one: `isTimeWindow` tells it from any other value by its
 * form.
 */

import { inspect } from "node:util";
import { dayStartSeconds } from "crypto-price-fetchers/lib/calendar-day";
import { canonicalTimeZone } from "crypto-price-fetchers/lib/time-zone";
import { clockText, jumpPast, momentsShowing } from "./time-zone.js";

/** A day, in seconds. */
const DAY_SECONDS = 24 * 60 * 60;

/**
 * Reads a date and time as --from and --to take it.
 *
 * @param {*} text - The text
 * @returns {?{day: number, time: ?number}} The day, as the seconds since
 *   1970 at its start in UTC, and the time of day, in seconds, or null for
 *   a day alone; or null for text that is neither form, or names a day the
 *   calendar does not have or a time of day past 23:59:59
 */
function readClockTime(text) {
  const match = /^(\d{4}-\d\d-\d\d)(?: (\d\d):(\d\d):(\d\d))?$/.exec(text);
  if (match === null) return null;
  const day = dayStartSeconds(match[1]);
  if (day === null) return null;
  if (match[2] === undefined) return { day, time: null };
  const [hour, minute, second] = match.slice(2).map(Number);
  if (hour > 23 || minute > 59 || second > 59) return null;
  return { day, time: hour * 3600 + minute * 60 + second };
}

/** The format that checks a date and time as --from and --to take it, for the schema checks. */
export const CLOCK_TIME_FORMATS = Object.freeze({
  "clock-time": (text) => readClockTime(text) !== null,
});

/** The kind of value of --from and --to, with the words a refusal uses. */
export const CLOCK_TIME = Object.freeze({
  type: "string",
  format: "clock-time",
  description:
    "a date and time written YYYY-MM-DD HH:MM:SS, in 24-hour time, or a day written YYYY-MM-DD",
});

/**
 * The first second at which a zone's clock shows a date and time or a
 * later one.
 *
 * @param {string} zone - The zone
 * @param {number} shown - The date and time, as the seconds since 1970 at that date and time in UTC
 * @returns {number} The second, in seconds since 1970
 */
function firstSecondFrom(zone, shown) {
  const moments = momentsShowing(zone, shown);
  return moments.length > 0 ? moments[0] : jumpPast(zone, shown);
}

/**
 * The last second at which a zone's clock shows a date and time or an
 * earlier one.
 *
 * @param {string} zone - The zone
 * @param {number} shown - The date and time, as the seconds since 1970 at that date and time in UTC
 * @returns {number} The second, in seconds since 1970
 */
function lastSecondTo(zone, shown) {
  const moments = momentsShowing(zone, shown);
  return moments.length > 0 ? moments.at(-1) : jumpPast(zone, shown) - 1;
}

/**
 * Reads an end of the window, which a program of one's own may give in a
 * form the script's parser would refuse.
 *
 * @param {string} name - The end's name: from or to
 * @param {*} text - The end, as given
 * @returns {{day: number, time: ?number}} The day and the time of day, as `readClockTime` reads them
 * @throws {TypeError} When it is not a date and time or a day the calendar has
 */
function clockTimeOf(name, text) {
  const read = readClockTime(text);
  if (read === null) {
    throw new TypeError(
      `timeWindow's ${name} must be ${CLOCK_TIME.description}, of a day the calendar has: it is ${String(text)}.`,
    );
  }
  return read;
}

/**
 * The window of time whose rewards a run keeps.
 *
 * @param {Object} ends - Its ends, as the command line took them
 * @param {string} [ends.from] - --from, if given, which `CLOCK_TIME` holds
 * @param {string} [ends.to] - --to, if given, which `CLOCK_TIME` holds
 * @param {string} ends.zone - The zone whose clock they are read on, as `canonicalTimeZone` gives it
 * @returns {?{fromSeconds: ?number, toSeconds: ?number, zone: string}}
 *   The first and the last second of the window, in seconds since 1970,
 *   null for an end left out, and the zone; or null when both are left out
 * @throws {TypeError} When an end is not a date and time or a day the calendar has, which `CLOCK_TIME`
 *   holds, or the zone is not as `canonicalTimeZone` gives it
 * @throws {Error} When the window holds no second: --from comes after --to, or the clock skips every time from one to the other
 */
export function timeWindow({ from, to, zone }) {
  if (from === undefined && to === undefined) return null;
  const start = from === undefined ? null : clockTimeOf("from", from);
  const end = to === undefined ? null : clockTimeOf("to", to);
  if (canonicalTimeZone(zone) !== zone) {
    throw new TypeError(
      `timeWindow's zone must be a time zone as canonicalTimeZone gives it, such as America/Chicago, or UTC: it is ${String(zone)}.`,
    );
  }
  const startShown = start === null ? null : start.day + (start.time ?? 0);
  const endShown =
    end === null ? null : end.day + (end.time ?? DAY_SECONDS - 1);
  const fromSeconds =
    startShown === null ? null : firstSecondFrom(zone, startShown);
  const toSeconds = endShown === null ? null : lastSecondTo(zone, endShown);
  if (fromSeconds !== null && toSeconds !== null && fromSeconds > toSeconds) {
    throw new Error(
      startShown > endShown
        ? `The window holds no second: --from, ${from}, comes after --to, ${to}.`
        : `The window holds no second: the clock of ${zone} skips every time from --from, ${from}, to --to, ${to}.`,
    );
  }
  return Object.freeze({ fromSeconds, toSeconds, zone });
}

/**
 * A value as a refusal names it: an object as Node shows it, so a window
 * made by hand shows its keys, and anything else as text.
 *
 * @param {*} value - The value
 * @returns {string} The words
 */
function shown(value) {
  return typeof value === "object" && value !== null
    ? inspect(value)
    : String(value);
}

/**
 * Whether a value is a window as `timeWindow` gives it: its first and last
 * second, each a whole number of seconds since 1970 or null for an end
 * left out, at least one of them given and the first no later than the
 * last, and its zone as `canonicalTimeZone` gives it.
 *
 * @param {*} window - The value
 * @returns {boolean} Whether it is
 */
export function isTimeWindow(window) {
  if (typeof window !== "object" || window === null) return false;
  const { fromSeconds, toSeconds, zone } = window;
  const ends = [fromSeconds, toSeconds];
  if (!ends.every((end) => end === null || Number.isInteger(end))) {
    return false;
  }
  if (fromSeconds === null) return toSeconds !== null && isZone(zone);
  return (toSeconds === null || fromSeconds <= toSeconds) && isZone(zone);
}

/**
 * Whether a value is a zone as `canonicalTimeZone` gives it.
 *
 * @param {*} zone - The value
 * @returns {boolean} Whether it is
 */
function isZone(zone) {
  return typeof zone === "string" && canonicalTimeZone(zone) === zone;
}

/**
 * Whether a moment falls in the window, its two ends included.
 *
 * @param {{fromSeconds: ?number, toSeconds: ?number}} window - The window (`timeWindow`)
 * @param {number} seconds - The moment, in seconds since 1970
 * @returns {boolean} Whether it does
 * @throws {TypeError} When `window` is not one `timeWindow` gives (`isTimeWindow`)
 */
export function isInWindow(window, seconds) {
  if (!isTimeWindow(window)) {
    throw new TypeError(
      `isInWindow's window must be one timeWindow gives: it is ${shown(window)}.`,
    );
  }
  return (
    (window.fromSeconds === null || seconds >= window.fromSeconds) &&
    (window.toSeconds === null || seconds <= window.toSeconds)
  );
}

/**
 * The words for one end of the window: its date and time on the zone's
 * clock, and, in a zone other than UTC, in UTC.
 *
 * @param {number} seconds - The end, in seconds since 1970
 * @param {string} zone - The zone
 * @returns {string} The words
 */
function endWords(seconds, zone) {
  const shown = `${clockText(zone, seconds)} ${zone}`;
  return zone === "UTC" ? shown : `${shown} (${clockText("UTC", seconds)} UTC)`;
}

/**
 * The words for the epochs a run reads, for the console and the summary:
 * the window's ends, or the last epochs --epochs asks for.
 *
 * @param {?Object} window - The window (`timeWindow`), or null for none
 * @param {?number} epochs - --epochs, or null for none; with a window, null
 * @returns {string} The words, such as "2026-01-01 00:00:00 UTC to the last epoch completed"
 * @throws {TypeError} When `window` is neither null nor one `timeWindow` gives, or `epochs` is
 *   neither null nor, with no window, a whole number above 0
 */
export function windowWords(window, epochs) {
  if (window !== null && !isTimeWindow(window)) {
    throw new TypeError(
      `windowWords' window must be one timeWindow gives, or null: it is ${shown(window)}.`,
    );
  }
  const counted = window === null && Number.isInteger(epochs) && epochs > 0;
  if (epochs !== null && !counted) {
    throw new TypeError(
      `windowWords' epochs must be null, or, with no window, a whole number above 0: it is ${inspect(epochs)}.`,
    );
  }
  if (counted) return `the last ${epochs} epochs completed`;
  const from = window?.fromSeconds ?? null;
  const to = window?.toSeconds ?? null;
  const start = from === null ? "the first epoch" : endWords(from, window.zone);
  const end =
    to === null ? "the last epoch completed" : endWords(to, window.zone);
  return `${start} to ${end}`;
}
