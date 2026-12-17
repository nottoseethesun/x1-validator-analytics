#!/usr/bin/env node
/**
 * The api key manager of x1-validator-analytics: the command
 * `x1-validator-analytics-api-keys`, which the package installs, or
 * `npm run api-keys` in a clone.
 * @module bin/end-user/manage-api-keys
 *
 * What: lists the api keys of the services this project's `config.json`
 * names under `apiKeys`, each saved or not, never showing their
 * characters, and asks for each one not saved, keeping it encrypted in
 * `api-keys.json`. The script asks no service that takes a key today, so
 * the list is empty; a service added to it, such as `x1ninja`, is then
 * asked for. `npm run api-keys -- set <service>` replaces one, and
 * `check-password` is what `bin/unlock-api-keys.sh` runs; `--help` gives
 * the rest.
 *
 * How: the manager is crypto-price-fetchers' (`api-key-store`), run with
 * the folder two above this one as the project's top folder, which holds
 * the shipped `config-example.json`: the clone's top, or the package's
 * folder where npm installed it. Given the command, `KEY_MANAGER_COMMAND`,
 * the store words each help and message for the form the user types:
 * installed, the command and the unlock script by its full path; in a
 * clone, `npm run api-keys` and `source ./bin/unlock-api-keys.sh`, with
 * the help naming the command too. The user's `config.json`
 * and `api-keys.json` are in the folder of the user's own files, in the
 * home folder (`../../settings/own-folder.js`). While a clone holds either
 * file at its top, where no program reads them now, every run but a
 * help's stops, with exit code 1, and names the program that moves them
 * (`leftInCloneStop`, `crypto-price-fetchers/util/migration/files-left-in-clone`).
 */

import { fileURLToPath } from "node:url";
import { runKeyManager } from "crypto-price-fetchers/api-key-store";
import { endQuietlyWhenOutputCloses } from "crypto-price-fetchers/lib/closed-output";
import { leftInCloneStop } from "crypto-price-fetchers/util/migration/files-left-in-clone";
import { ownFolder } from "../../settings/own-folder.js";

/** The project's top folder, two above this one: the clone's top, or the installed package's folder. */
const PROJECT_TOP = fileURLToPath(new URL("../..", import.meta.url));

/** The key manager's command, as the package installs it (package.json's `bin`). */
const KEY_MANAGER_COMMAND = "x1-validator-analytics-api-keys";

/** The key store's files of a user's, which a clone of an earlier version kept at its top (`tools/migration/clone-files.js`). */
const LEFT_IN_CLONE = Object.freeze(["config.json", "api-keys.json"]);

endQuietlyWhenOutputCloses();

const own = ownFolder();
const left = leftInCloneStop(process.argv, PROJECT_TOP, LEFT_IN_CLONE, own);
if (left === null) {
  process.exitCode = await runKeyManager(process.argv, {
    projectTop: PROJECT_TOP,
    ownFolder: own,
    command: KEY_MANAGER_COMMAND,
  });
} else {
  console.error(`Error: ${left}`);
  process.exitCode = 1;
}
