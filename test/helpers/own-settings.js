/**
 * The environment that hands a program a test starts none of the owner's
 * files: an `XDG_CONFIG_HOME` of the tests' own, and the files of a
 * user's that a clone kept at its top hidden.
 * @module test/helpers/own-settings
 *
 * A program reads the user's `config.json` and `api-keys.json` in the
 * folder of the user's own files, in the home folder
 * (`settings/own-folder.js`), in the folder `XDG_CONFIG_HOME` names when
 * it names one. So each run is handed, in `XDG_CONFIG_HOME`, a folder of
 * the test's own: one no test writes (`noOwnSettings`), with the user's
 * `config.json` there handed to the run empty, through
 * crypto-price-fetchers' preload of stand-in settings
 * (`crypto-price-fetchers/lib/stand-in-settings`), or one the test writes
 * its settings into (`ownSettingsIn`). A program stops while a file of a
 * user's is left at the clone's top (`tools/migration/clone-files.js`),
 * which a clone of the owner's may hold, so each run is also handed
 * crypto-price-fetchers' preload that hides those files
 * (`crypto-price-fetchers/util/migration/clone-files-hidden`), loaded
 * before the stand-ins' (`cloneFilesHidden`).
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  STAND_IN_SETTINGS_PRELOAD,
  standInSettings,
} from "crypto-price-fetchers/lib/stand-in-settings";
import {
  CLONE_FILES_HIDDEN_PRELOAD,
  cloneFilesHidden as cloneFilesNamed,
} from "crypto-price-fetchers/util/migration/clone-files-hidden";
import { ownSettingsFile } from "../../settings/own-folder.js";
import { CLONE_FILES } from "../../tools/migration/clone-files.js";

/**
 * The repo's top folder.
 *
 * @returns {string} Its path
 */
export function repoTop() {
  return fileURLToPath(new URL("../..", import.meta.url));
}

/**
 * The environment that hides from a run the files of a user's that a
 * clone kept at its top: crypto-price-fetchers' preload, which a run of
 * node loads from `NODE_OPTIONS`, and the variable that names the files,
 * each by its full path in this clone.
 *
 * @returns {{NODE_OPTIONS: string, CLONE_FILES_HIDDEN: string}} The variables
 */
export function cloneFilesHidden() {
  return {
    NODE_OPTIONS: `--import=${CLONE_FILES_HIDDEN_PRELOAD}`,
    ...cloneFilesNamed(repoTop(), CLONE_FILES),
  };
}

/**
 * Writes a `config.json` of a test's own into a folder of the test's,
 * laid out as the folder of the user's own files, and gives the
 * environment that has a run read it there, with the clone's files
 * hidden (`cloneFilesHidden`).
 *
 * @param {string} configHome - The test's folder, for `XDG_CONFIG_HOME` to name
 * @param {string} text - The file's text
 * @returns {{XDG_CONFIG_HOME: string, NODE_OPTIONS: string, CLONE_FILES_HIDDEN: string}} The variables, to lay into the run's environment
 */
export function ownSettingsIn(configHome, text) {
  const file = ownSettingsFile({ XDG_CONFIG_HOME: configHome });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return { XDG_CONFIG_HOME: configHome, ...cloneFilesHidden() };
}

/**
 * The environment that hands a run none of the owner's files: a folder of
 * the tests' own in `XDG_CONFIG_HOME`, which no test writes, whose
 * `config.json` is handed to the run empty through crypto-price-fetchers'
 * preload of stand-in settings, and the files of a user's a clone kept
 * hidden (`cloneFilesHidden`): `NODE_OPTIONS` loads both preloads, the
 * stand-ins' last, so a stand-in at a hidden path is found.
 *
 * @returns {Object<string, string>} The variables
 */
export function noOwnSettings() {
  const configHome = path.join(
    os.tmpdir(),
    "x1-validator-analytics-test-no-config-home",
  );
  const hidden = cloneFilesHidden();
  return {
    XDG_CONFIG_HOME: configHome,
    ...hidden,
    NODE_OPTIONS: `${hidden.NODE_OPTIONS} --import=${STAND_IN_SETTINGS_PRELOAD}`,
    ...standInSettings({
      [ownSettingsFile({ XDG_CONFIG_HOME: configHome })]: "{}",
    }),
  };
}
