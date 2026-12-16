/**
 * @fileoverview
 * A time zone, as `--tz` and config.json's `timeZone` name it, and the
 * clock it keeps: the date and time it shows at a moment, and the moments
 * at which it shows a date and time.
 *
 * What: a zone is named in full, as Node's time zone database lists it,
 * such as America/Chicago, or as UTC, which that list leaves out, in any
 * letter case. A region's current name that the list spells another way,
 * such as Asia/Kolkata, which it spells Asia/Calcutta, is taken as the
 * zone it lists, and a name with a slash that `Intl` reads as UTC, such as
 * Etc/UTC, as UTC. Of the names with no slash, only UTC is taken: GMT and
 * Zulu are refused, though `Intl` reads both as UTC. An abbreviation,
 * such as CST, is refused: it can name
 * several clocks (CST is US Central, China and Cuba Standard Time), and a
 * fixed offset cannot follow daylight saving time. These are the rules of
 * the `--tz` of crypto-price-filler, the tool of crypto-price-fetchers, the
 * owner's repo of code his projects share, that fills a file's prices.
 *
 * How: Node's `Intl.DateTimeFormat` gives the date and time a zone's clock
 * shows at a moment, by the offset from UTC the zone had then, so daylight
 * saving time is followed. Its clock shows most dates and times once; a
 * time it skips as it springs forward, such as 02:30 in America/Chicago on
 * 2026-03-08, never; and a time it shows again as it falls back, such as
 * 01:30 there on 2026-11-01, twice. `momentsShowing` finds every moment at
 * which the clock shows a date and time, from each offset the zone has
 * within 15 hours of it, past the widest offsets from UTC, 12 hours
 * behind and 14 ahead; for a time the clock skips, `jumpPast` finds the
 * moment it jumps past it. A moment is counted in whole seconds since
 * 1970, as the chain writes a block's time.
 */

/** How far from a date and time the moments that show it are looked for, in hours: past the widest offsets from UTC. */
const SEARCH_HOURS = 15;

/** An hour, in seconds. */
const HOUR_SECONDS = 3600;

/**
 * Every time zone `--tz` takes, by its name in lower case: the names
 * Node's time zone database lists (`Intl.supportedValuesOf`), each a
 * region such as America/Chicago, and UTC.
 *
 * @returns {Map<string, string>} Each zone's name, by that name in lower case
 */
function zonesByLowerCase() {
  return new Map(
    [...Intl.supportedValuesOf("timeZone"), "UTC"].map((zone) => [
      zone.toLowerCase(),
      zone,
    ]),
  );
}

/**
 * The listed zone a region's other name resolves to, such as Asia/Calcutta
 * for Asia/Kolkata, or UTC, for such a name as Etc/UTC: a name with a
 * slash, which no abbreviation has, that `Intl` reads, resolving to a zone
 * on the list, or to UTC.
 *
 * @param {string} name - The name given
 * @param {Map<string, string>} zones - The zones, by name in lower case (`zonesByLowerCase`)
 * @returns {?string} The zone, or null
 */
function renamedZone(name, zones) {
  if (!name.includes("/")) return null;
  let resolved;
  try {
    resolved = new Intl.DateTimeFormat("en-US", {
      timeZone: name,
    }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
  return zones.get(resolved.toLowerCase()) ?? null;
}

/**
 * A time zone's name as Node's list spells it, or UTC, matched in any
 * letter case; or, for another name with a slash that `Intl` reads, the
 * listed zone it resolves to, or UTC.
 *
 * @param {*} name - The name given
 * @returns {?string} The zone, or null for anything else, an abbreviation
 *   such as CST, a name with no slash but UTC, such as GMT or Zulu, a name
 *   with a space before or after it, and text that is no name among them
 */
export function canonicalTimeZone(name) {
  if (typeof name !== "string") return null;
  const zones = zonesByLowerCase();
  return zones.get(name.toLowerCase()) ?? renamedZone(name, zones);
}

/**
 * This computer's time zone, as Node reads it: from the TZ environment
 * variable when it is set, else from the system's settings.
 *
 * @returns {string|undefined} Its name, which `canonicalTimeZone` may
 *   refuse, such as Etc/Unknown when Node finds none, or undefined when
 *   TZ names no zone Node knows
 */
export function computerTimeZone() {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** The format that checks a time zone's name, for the schema checks. */
export const TIME_ZONE_FORMATS = Object.freeze({
  "time-zone": (text) => canonicalTimeZone(text) !== null,
});

/** The kind of value of `--tz`, with the words a refusal uses. */
export const TIME_ZONE = Object.freeze({
  type: "string",
  format: "time-zone",
  description: "a time zone named in full, such as America/Chicago, or UTC",
});

/** The kind of value of config.json's `timeZone`: a zone, or null for this computer's own. */
export const TIME_ZONE_OR_COMPUTERS = Object.freeze({
  type: ["string", "null"],
  format: "time-zone",
  description:
    "a time zone named in full, such as America/Chicago, or UTC, or null for this computer's own",
});

/**
 * The seconds since 1970 at a date and time in UTC, for any year,
 * those before 100 among them, which `Date.UTC` reads as 1900 and after.
 *
 * @param {Object<string, number>} at - The date and time: year, month (1 to 12), day, hour, minute and second
 * @returns {number} The seconds
 */
function utcSeconds({ year, month, day, hour, minute, second }) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  return date.getTime() / 1000;
}

/**
 * A zone's clock: reads the date and time it shows at a moment, written
 * as the seconds since 1970 at that date and time in UTC.
 *
 * @param {string} zone - The zone, as `canonicalTimeZone` gives it
 * @returns {function(number): number} The clock, from a moment in seconds since 1970
 */
function clockOf(zone) {
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  return (moment) =>
    utcSeconds(
      Object.fromEntries(
        format
          .formatToParts(new Date(moment * 1000))
          .map(({ type, value }) => [type, Number(value)]),
      ),
    );
}

/**
 * The date and time a zone's clock shows at a moment.
 *
 * @param {string} zone - The zone, as `canonicalTimeZone` gives it
 * @param {number} moment - The moment, in seconds since 1970
 * @returns {string} The date and time, written YYYY-MM-DD HH:MM:SS
 */
export function clockText(zone, moment) {
  return new Date(clockOf(zone)(moment) * 1000)
    .toISOString()
    .slice(0, 19)
    .replace("T", " ");
}

/**
 * The moments at which a zone's clock shows a date and time, earliest
 * first: one, as a rule; none for a time the clock skips as it springs
 * forward; two for a time it shows again as it falls back.
 *
 * @param {string} zone - The zone, as `canonicalTimeZone` gives it
 * @param {number} shown - The date and time, written as the seconds since 1970 at that date and time in UTC
 * @returns {number[]} The moments, in seconds since 1970
 */
export function momentsShowing(zone, shown) {
  const clock = clockOf(zone);
  const offsets = new Set();
  for (let hour = -SEARCH_HOURS; hour <= SEARCH_HOURS; hour += 1) {
    const moment = shown + hour * HOUR_SECONDS;
    offsets.add(clock(moment) - moment);
  }
  return [...offsets]
    .map((offset) => shown - offset)
    .filter((moment) => clock(moment) === shown)
    .sort((a, b) => a - b);
}

/**
 * The moment a zone's clock jumps past a date and time it skips as it
 * springs forward: the first second at which it shows a later one. Its
 * clock shows an earlier time 15 hours before the time, and a later one 15
 * hours after it, and the moment is found by halving the time between.
 *
 * @param {string} zone - The zone, as `canonicalTimeZone` gives it
 * @param {number} shown - The date and time, written as the seconds since 1970 at that date and time in UTC
 * @returns {number} The moment, in seconds since 1970
 */
export function jumpPast(zone, shown) {
  const clock = clockOf(zone);
  let before = shown - SEARCH_HOURS * HOUR_SECONDS;
  let after = shown + SEARCH_HOURS * HOUR_SECONDS;
  while (after - before > 1) {
    const middle = Math.floor((before + after) / 2);
    if (clock(middle) > shown) after = middle;
    else before = middle;
  }
  return after;
}
