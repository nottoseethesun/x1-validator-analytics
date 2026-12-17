/**
 * @fileoverview
 * The folder of the user's own files, in the user's home: `config.json`,
 * which holds the script's settings and the key store's list of services,
 * and the key store's `api-keys.json`.
 *
 * What: the programs run from a clone of the repo, or from the folder npm
 * installs the package in, which npm empties and fills again at each
 * update. So the user's files are kept apart from either, in the
 * project's folder in the user's home, which every update leaves as it
 * is: `x1-validator-analytics/` in the folder `XDG_CONFIG_HOME` names, or
 * in `~/.config` when it names none. The shipped defaults,
 * `config-example.json`, stay at the repo's top, beside the code.
 *
 * How: crypto-price-fetchers' `settingsFolder`
 * (`crypto-price-fetchers/lib/home-folders`) works out the project's
 * folder, from the environment it is given when it is called, so nothing
 * here runs at load; none makes a folder.
 *
 * Fit: `settings/configLoader.js` reads the user's `config.json` from
 * `ownSettingsFile`, and the key manager hands `ownFolder` to
 * crypto-price-fetchers' key store.
 */

import path from "node:path";
import { settingsFolder } from "crypto-price-fetchers/lib/home-folders";

/** The project's name, which its folder in the home folder takes. */
const PROJECT = "x1-validator-analytics";

/** The name of the user's settings file there. */
const SETTINGS_FILE = "config.json";

/**
 * The folder of the user's own files.
 *
 * @param {Object<string, string|undefined>} [environment=process.env] - The variables to read: the process's, unless a test gives others
 * @returns {string} `x1-validator-analytics` in the folder `XDG_CONFIG_HOME` names, or in `~/.config`
 */
export function ownFolder(environment = process.env) {
  return settingsFolder(PROJECT, environment);
}

/**
 * The user's settings file, which the script lays over its shipped
 * defaults.
 *
 * @param {Object<string, string|undefined>} [environment=process.env] - The variables to read: the process's, unless a test gives others
 * @returns {string} `config.json` in the folder of the user's own files
 */
export function ownSettingsFile(environment = process.env) {
  return path.join(ownFolder(environment), SETTINGS_FILE);
}
