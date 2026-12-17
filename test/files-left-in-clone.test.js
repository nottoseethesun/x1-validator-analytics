/**
 * Tests of this repo's use of crypto-price-fetchers' migration code
 * (`crypto-price-fetchers/util/migration/files-left-in-clone`), whose
 * own tests cover finding the files of a user's that a clone kept at its
 * top, the problem that names them and their move: this repo's list of
 * those files (`tools/migration/clone-files.js`), each ignored by git, the
 * migrate program's help, and the stop of each program while one is left
 * in the clone, which a run that asks for a help passes.
 * A program is handed such a file through a stand-in, the others hidden
 * (`test/helpers/own-settings.js`), which a clone of the owner's may hold,
 * so no test finds or moves a file of the owner's; the migrate program is
 * run only for its help, which moves nothing.
 * @module test/files-left-in-clone.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { MIGRATE_COMMAND } from "crypto-price-fetchers/util/migration/files-left-in-clone";
import { CLONE_FILES } from "../tools/migration/clone-files.js";
import { noOwnSettings, repoTop } from "./helpers/own-settings.js";

/** A vote account's public key, which the script takes before it would ask the chain anything. */
const VOTE_PUBKEY = "MadeUpVote111111111111111111111111111111111";

/**
 * Runs a program of the repo with none of the owner's files, and, when a
 * file is named, that file of a user's at the clone's top, as a stand-in.
 *
 * @param {string} start - The program, by its path from the repo's top folder
 * @param {string[]} args - Its arguments
 * @param {string} [file] - The file of a user's to hand it at the clone's top, by its path from there
 * @returns {{status: number, stdout: string, stderr: string}} How it ended
 */
function run(start, args, file) {
  const env = { ...process.env, ...noOwnSettings() };
  delete env.API_KEYS_PASSWORD;
  if (file !== undefined) {
    env.STAND_IN_SETTINGS = JSON.stringify({
      ...JSON.parse(env.STAND_IN_SETTINGS),
      [path.join(repoTop(), file)]: "{}",
    });
  }
  const ended = spawnSync(
    process.execPath,
    [path.join(repoTop(), start), ...args],
    { cwd: repoTop(), env, input: "", encoding: "utf8", timeout: 30000 },
  );
  return { status: ended.status, stdout: ended.stdout, stderr: ended.stderr };
}

describe("the files of a user's that a clone kept", () => {
  it("are each ignored by git at their place in the clone, so one left there is never committed", () => {
    for (const file of CLONE_FILES) {
      const checked = spawnSync("git", ["check-ignore", "-q", file], {
        cwd: repoTop(),
      });
      assert.equal(checked.status, 0, file);
    }
  });

  it("are each named by the migrate program's help, with the folder of the user's own files it moves them to", () => {
    const ended = run("bin/migrate-to-config-under-home-dir.js", ["--help"]);
    assert.equal(ended.status, 0, ended.stderr);
    for (const file of CLONE_FILES) {
      assert.ok(ended.stdout.includes(file), file);
    }
    assert.ok(
      ended.stdout.includes(
        path.join(noOwnSettings().XDG_CONFIG_HOME, "x1-validator-analytics"),
      ),
      ended.stdout,
    );
    assert.ok(ended.stdout.includes(MIGRATE_COMMAND), ended.stdout);
  });
});

describe("a program whose file of a user's is left at the clone's top", () => {
  for (const { start, args, file } of [
    {
      start: "bin/end-user/x1-validator-fetch-total-earnings.js",
      args: ["--vote-pubkey", VOTE_PUBKEY],
      file: "config.json",
    },
    { start: "bin/end-user/manage-api-keys.js", args: [], file: "config.json" },
    {
      start: "bin/end-user/manage-api-keys.js",
      args: [],
      file: "api-keys.json",
    },
  ]) {
    it(`${start} stops, with exit code 1, naming ${file} and the program that moves it`, () => {
      const ended = run(start, args, file);
      assert.equal(ended.status, 1, ended.stderr);
      assert.ok(
        ended.stderr.includes(
          `${path.join(repoTop(), file)} is no longer read`,
        ),
        ended.stderr,
      );
      assert.ok(ended.stderr.includes(MIGRATE_COMMAND), ended.stderr);
    });

    it(`${start} answers --help all the same, with ${file} at the clone's top`, () => {
      const ended = run(start, ["--help"], file);
      assert.equal(ended.status, 0, ended.stderr);
      assert.match(ended.stdout, /^Usage: /);
    });
  }
});
