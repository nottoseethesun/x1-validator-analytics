/**
 * @fileoverview
 * The files of a user's that a clone of the repo kept at its top, where
 * no program reads them now.
 *
 * What: a clone of an earlier version kept the user's files beside the
 * shipped defaults, at its top: `config.json`, the script's settings and
 * the key store's list of services, and `api-keys.json`, the key store's
 * keys. Every program now reads them from the folder of the user's own
 * files (`settings/own-folder.js`), each at the same path under it.
 *
 * How: nothing runs as this module loads.
 *
 * Fit: crypto-price-fetchers' migration code takes this list
 * (`crypto-price-fetchers/util/migration/files-left-in-clone`): the
 * migrate program moves the files, each program that would read one stops
 * while it is left in the clone, and the tests hide them
 * (`crypto-price-fetchers/util/migration/clone-files-hidden`). It serves
 * a one-time migration, so it is in `tools/migration/`, apart from the
 * code that lasts, and the package on npm does not ship it.
 */

/**
 * Each file of a user's that a clone kept, by its path from the clone's
 * top folder, which is its path from the folder of the user's own files
 * too.
 */
export const CLONE_FILES = Object.freeze(["config.json", "api-keys.json"]);
