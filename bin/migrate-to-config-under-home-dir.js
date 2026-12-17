#!/usr/bin/env node
/**
 * @fileoverview
 * Moves the files of a user's that a clone of the repo kept at its top to
 * the folder of the user's own files, where every program reads them:
 * `node bin/migrate-to-config-under-home-dir.js`, run in the clone's top
 * folder.
 *
 * What: each program that would read a file left in the clone stops, and
 * names this program. It moves each file the clone holds of those
 * `CLONE_FILES` lists (`../tools/migration/clone-files.js`), `config.json`
 * and `api-keys.json`, to the same path in the folder of the user's own
 * files (`../settings/own-folder.js`), and prints each move; when any file
 * is there already, it moves none, and names each, for the user to keep
 * the one wanted. `--help` gives its files, its folder, examples and exit
 * codes.
 *
 * How: crypto-price-fetchers' `runMigration`
 * (`crypto-price-fetchers/util/migration/files-left-in-clone`) is the
 * command line, with its help, its words and its exit codes.
 *
 * Fit: only a clone has such files, so the package on npm does not ship
 * this program.
 */

import { fileURLToPath } from "node:url";
import { endQuietlyWhenOutputCloses } from "crypto-price-fetchers/lib/closed-output";
import { runMigration } from "crypto-price-fetchers/util/migration/files-left-in-clone";
import { CLONE_FILES } from "../tools/migration/clone-files.js";
import { ownFolder } from "../settings/own-folder.js";

endQuietlyWhenOutputCloses();
process.exitCode = await runMigration(process.argv, {
  projectTop: fileURLToPath(new URL("..", import.meta.url)),
  files: CLONE_FILES,
  ownFolder: ownFolder(),
});
