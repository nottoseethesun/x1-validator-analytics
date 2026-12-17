/**
 * @fileoverview
 * The script's settings: the shipped defaults, `config-example.json` at
 * the repo's top, with the user's `config.json`, in the folder of the
 * user's own files (`settings/own-folder.js`), laid over them, each
 * checked against its JSON Schema.
 *
 * What: `config-example.json`, which git keeps, holds the shipped
 * defaults: every setting, each with its default, so no default is
 * written in the code. Each setting in the user's `config.json` takes the
 * place of the same one there, so the file needs only the settings that
 * differ, and a run without one takes the shipped defaults, with a notice
 * that names where it would be. Before the script takes a setting, crypto-price-fetchers'
 * shared reader of settings files (`crypto-price-fetchers/lib/settings-file`),
 * which every tool of the owner's projects reads its settings with,
 * checks each file against `SETTINGS_SCHEMA`, a JSON Schema built from
 * crypto-price-fetchers' kinds of value
 * (`crypto-price-fetchers/lib/settings-schema`), as LP Ranger checks its
 * settings: a file that is not JSON, a setting the script does not read,
 * such as a misspelled one, a value of the wrong kind, or a setting the
 * shipped defaults leave out stops the run, with every problem listed,
 * one line each.
 *
 * The XNT price comes from GeckoTerminal's hourly candles for the pool at
 * liquidityPoolAddress, which must pair XNT (wrapped, at xntTokenAddress)
 * with the USD stablecoin at usdStablecoinAddress; the shipped defaults
 * are XDEX's WXNT / USDC.X pool and its two mints. requestTimeoutSeconds
 * is how long a request to the X1 endpoint may take to answer in full
 * before it counts as failed: a whole number of seconds up to 2147483, the
 * longest time limit Node's timers keep. timeZone is the zone on whose
 * clock --from and --to are read, named as crypto-price-fetchers'
 * `canonicalTimeZone` takes it (`settings/time-zone.js`), null for this
 * computer's own. epochs, null for every epoch, timeZone and the other
 * settings the command line names are the defaults of its options.
 */

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import {
  laySettings,
  readOwnSettings,
  readShippedSettings as readShippedFile,
} from "crypto-price-fetchers/lib/settings-file";
import { KINDS } from "crypto-price-fetchers/lib/settings-schema";
import { ownSettingsFile } from "./own-folder.js";
import { PUBLIC_KEY_FORMATS, PUBLIC_KEY } from "./public-key.js";

/** The settings file's name, as a refusal of it names it. */
const SETTINGS_FILE = "config.json";

/**
 * The kind of value of `timeZone`: a zone, as crypto-price-fetchers'
 * `KINDS.timeZone` takes it, whose format, `time-zone`, its reader of
 * settings files checks, or null for this computer's own.
 */
const TIME_ZONE_OR_COMPUTERS = Object.freeze({
  ...KINDS.timeZone,
  type: ["string", "null"],
  description: `${KINDS.timeZone.description}, or null for this computer's own`,
});

/**
 * The shipped defaults, at the repo's top, which git keeps: every
 * setting, with its default.
 *
 * @returns {string} The file's path
 */
function shippedFile() {
  return fileURLToPath(new URL("../config-example.json", import.meta.url));
}

/**
 * The JSON Schema of `config.json`: each setting the script reads, of its
 * kind, and `apiKeys`, the services whose keys the programs send, which
 * crypto-price-fetchers' key store reads; no other key.
 */
export const SETTINGS_SCHEMA = Object.freeze({
  type: "object",
  additionalProperties: false,
  properties: {
    rpcUrl: KINDS.url,
    requestTimeoutSeconds: KINDS.timeLimitSeconds,
    liquidityPoolAddress: PUBLIC_KEY,
    geckoTerminalApiUrl: KINDS.url,
    geckoTerminalNetwork: KINDS.text,
    xntTokenAddress: PUBLIC_KEY,
    usdStablecoinAddress: PUBLIC_KEY,
    outputFile: KINDS.text,
    verbose: KINDS.bool,
    epochs: KINDS.wholeAbove0OrNone,
    timeZone: TIME_ZONE_OR_COMPUTERS,
    apiKeys: {
      type: "array",
      uniqueItems: true,
      items: KINDS.text,
      description:
        "a list of the services whose keys the programs send, each once",
    },
  },
});

/**
 * Reads the shipped defaults, checked against the schema, with every
 * setting required.
 *
 * @param {string} [file] - The shipped defaults: `config-example.json` at the repo's top, unless a test names another
 * @returns {Object} The settings
 * @throws {Error} When the file is missing, cannot be read, is not JSON, or has a problem the schema finds, a setting left out among them, every problem listed
 */
export function readShippedSettings(file = shippedFile()) {
  return readShippedFile({
    shippedFile: file,
    schema: SETTINGS_SCHEMA,
    formats: PUBLIC_KEY_FORMATS,
    shippedName: "config-example.json",
  });
}

/**
 * Reads the settings: the user's `config.json`, checked against
 * `SETTINGS_SCHEMA`, over the shipped defaults.
 *
 * @param {Object} shipped - The shipped defaults (`readShippedSettings`)
 * @param {string} [file] - The settings file: `config.json` in the folder of the user's own files (`ownSettingsFile`), worked out when it is read, unless a test names another
 * @param {function(string): void} [warn] - Prints the notice that there is no settings file: the console's warning, unless a test reads it
 * @returns {Object} The settings
 * @throws {Error} When the file cannot be read, is not JSON, or has a problem the schema finds, every problem listed
 */
export function loadConfig(
  shipped,
  file = ownSettingsFile(),
  warn = (notice) => console.warn(notice),
) {
  if (!fs.existsSync(file)) {
    warn(`No ${file}: the run takes the shipped defaults.`);
  }
  const own = readOwnSettings({
    ownFile: file,
    schema: SETTINGS_SCHEMA,
    formats: PUBLIC_KEY_FORMATS,
    ownName: SETTINGS_FILE,
  });
  return laySettings(shipped, own);
}
