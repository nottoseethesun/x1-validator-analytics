/**
 * Tests that every command line this repo runs answers `--help`, and `-h`,
 * as the repo's CLAUDE.md asks: its options, then examples of its common
 * uses, then its exit codes.
 * @module test/command-line-help.test
 *
 * The checks are crypto-price-fetchers' (`crypto-price-fetchers/lib/command-line-help`),
 * the owner's repo of code his projects share, so every repo holds its help
 * to the same rule. Each command line runs in a child process, from the
 * repo's top folder, with no way to the owner's keys, and with an empty
 * `config.json` of the test's own in place of the owner's, the files a
 * clone of the owner's may hold at its top hidden (`noOwnSettings`,
 * `test/helpers/own-settings.js`); a help is printed
 * before anything is read from the chain. `COMMAND_LINES` lists the
 * script, the key manager and its commands, the migrate program,
 * `bin/unlock-api-keys.sh`, which bash runs, and the bins of
 * crypto-price-fetchers the npm targets run: `run-actionlint` and
 * `run-zizmor`, which the lint, `npm run audit:actionlint` and
 * `npm run audit:zizmor` run. A second test holds the list to the
 * repo, so a command line added later is held to the rule too. Each
 * command line's help also runs into a pipe closed before the help is
 * written, as `head` closes it, and must end with exit code 0 and nothing
 * on stderr. And the help of each command the package installs, run from
 * the clone, names that command in place of the clone's form.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  filesRunBy,
  filesUsingCommander,
  helpIntoClosedPipe,
  helpOf,
  helpProblems,
} from "crypto-price-fetchers/lib/command-line-help";
import { noOwnSettings } from "./helpers/own-settings.js";

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** What each command line's help runs with: none of the owner's files (`noOwnSettings`). */
const NO_OWN_SETTINGS = Object.freeze(noOwnSettings());

/** crypto-price-fetchers' bins, by name, each with the file it runs, from its package.json. */
const DEPENDENCY_BINS = Object.freeze(
  Object.fromEntries(
    Object.entries(
      JSON.parse(
        fs.readFileSync(
          path.join(
            REPO_TOP,
            "node_modules/crypto-price-fetchers/package.json",
          ),
          "utf8",
        ),
      ).bin,
    ).map(([name, file]) => [
      name,
      `node_modules/crypto-price-fetchers/${file}`,
    ]),
  ),
);

/**
 * Every command line: the file it runs, the program that runs that file,
 * node unless `program` names a shell, and the subcommand, if any, whose
 * help is asked for.
 */
const COMMAND_LINES = Object.freeze(
  [
    { file: "bin/end-user/x1-validator-fetch-total-earnings.js", command: [] },
    { file: "bin/end-user/manage-api-keys.js", command: [] },
    { file: "bin/end-user/manage-api-keys.js", command: ["set"] },
    { file: "bin/end-user/manage-api-keys.js", command: ["check-password"] },
    { file: "bin/migrate-to-config-under-home-dir.js", command: [] },
    { program: "bash", file: "bin/unlock-api-keys.sh", command: [] },
    { file: DEPENDENCY_BINS["run-actionlint"], command: [] },
    { file: DEPENDENCY_BINS["run-zizmor"], command: [] },
  ].map((commandLine) => ({ ...commandLine, env: NO_OWN_SETTINGS })),
);

describe("every command line's help", () => {
  for (const commandLine of COMMAND_LINES) {
    const name = [commandLine.file, ...commandLine.command].join(" ");
    it(`${name} answers --help with its options, examples of its uses and its exit codes, and -h with the same`, () => {
      const help = helpOf(REPO_TOP, commandLine, "--help");
      assert.deepEqual(helpProblems(help), []);
      assert.deepEqual(helpOf(REPO_TOP, commandLine, "-h"), help);
    });
  }
});

/**
 * The words with which each command's help, run from the clone, names its
 * other form, the command the package installs, each read with its
 * spaces as one.
 */
const BOTH_FORMS = Object.freeze({
  "bin/end-user/x1-validator-fetch-total-earnings.js":
    "Installed from npm, the command is x1-validator-fetch-total-earnings, typed in any folder in place of node bin/end-user/x1-validator-fetch-total-earnings.js",
  "bin/end-user/manage-api-keys.js":
    "Installed from npm, the command is x1-validator-analytics-api-keys, typed in any folder in place of npm run api-keys --.",
});

describe("each command's help", () => {
  it("names, run from the clone, the command the package installs in its place, for each command package.json's bin gives", () => {
    const { bin } = JSON.parse(
      fs.readFileSync(path.join(REPO_TOP, "package.json"), "utf8"),
    );
    assert.deepEqual(Object.values(bin).sort(), Object.keys(BOTH_FORMS).sort());
    for (const [command, file] of Object.entries(bin)) {
      const help = helpOf(
        REPO_TOP,
        { file, command: [], env: NO_OWN_SETTINGS },
        "--help",
      );
      assert.equal(help.status, 0, help.stderr);
      const words = help.stdout.replace(/\s+/g, " ");
      assert.ok(words.includes(BOTH_FORMS[file]), `${command}: ${words}`);
    }
  });
});

describe("every command line's help into a closed pipe", () => {
  for (const commandLine of COMMAND_LINES) {
    const name = [commandLine.file, ...commandLine.command].join(" ");
    it(`${name} ends quietly, with exit code 0, when the program reading its help has closed the pipe`, async () => {
      assert.deepEqual(await helpIntoClosedPipe(REPO_TOP, commandLine), {
        status: 0,
        stderr: "",
      });
    });
  }
});

describe("the list of command lines", () => {
  it("holds every file an npm target runs, every bin it runs, and every file that declares a command with commander", () => {
    const listed = new Set(COMMAND_LINES.map(({ file }) => file));
    for (const file of filesRunBy(REPO_TOP, ".")) {
      assert.ok(listed.has(path.posix.normalize(file)), `${file} is listed`);
    }
    const scripts = JSON.parse(
      fs.readFileSync(path.join(REPO_TOP, "package.json"), "utf8"),
    ).scripts;
    for (const script of Object.values(scripts)) {
      for (const command of script.split("&&")) {
        const name = command.trim().split(" ")[0];
        const bin = Object.hasOwn(DEPENDENCY_BINS, name)
          ? DEPENDENCY_BINS[name]
          : undefined;
        assert.ok(bin === undefined || listed.has(bin), `${name} is listed`);
      }
    }
    for (const file of filesUsingCommander(REPO_TOP)) {
      assert.ok(listed.has(file), `${file} declares a command; list it`);
    }
  });
});
