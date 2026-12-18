/**
 * Tests that hold the repo's tracked files to the owner's rules, by the
 * checks of crypto-price-fetchers, the owner's repo of code his projects
 * share (`crypto-price-fetchers/lib/repo-checks`): every EVM address in
 * EIP-55's form, every npm target named in `docs/project-commands.md`,
 * every test file and helper named in the docs, every link in the docs,
 * and every path in a code span that starts at the doc's own folder,
 * pointing at a file, folder or heading the repo keeps, and a
 * config-example.json beside every config.json, holding what a committed
 * config.json holds. Tests of their own check that git ignores the
 * owner's files in output/, by output/'s own `.gitignore` (`ignoredBy`).
 * @module test/repo-checks.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  addressesNotInEip55,
  configExampleProblems,
  localReferencesMissing,
  npmTargetsMissingFromDocs,
  testFilesMissingFromDocs,
} from "crypto-price-fetchers/lib/repo-checks";

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/** Whether git ignores a path, from the repo's top folder. */
const ignored = (place) =>
  spawnSync("git", ["check-ignore", "-q", "--no-index", place], {
    cwd: REPO_TOP,
  }).status === 0;

/**
 * Names the ignore file whose rule decides a path, by its rules alone:
 * git's `check-ignore -v --no-index` prints the file, from the repo's top
 * folder, its line, the rule and the path, and a rule that starts with
 * `!` takes the path back.
 *
 * @param {string} place - The path, from the repo's top folder
 * @returns {?string} The ignore file whose rule ignores the path, or null when no rule ignores it
 */
function ignoredBy(place) {
  const run = spawnSync("git", ["check-ignore", "-v", "--no-index", place], {
    cwd: REPO_TOP,
    encoding: "utf8",
  });
  if (run.status !== 0) return null;
  const [source, , rule] = run.stdout.split("\t")[0].split(":");
  return rule.startsWith("!") ? null : source;
}

describe("the repo's tracked files", () => {
  it("write every EVM address in EIP-55's form", () => {
    assert.deepEqual(addressesNotInEip55(REPO_TOP), []);
  });

  it("name every npm target in docs/project-commands.md", () => {
    assert.deepEqual(
      npmTargetsMissingFromDocs(REPO_TOP, "docs/project-commands.md"),
      [],
    );
  });

  it("name every test file and test helper in docs/engineering.md or CLAUDE.md", () => {
    assert.deepEqual(
      testFilesMissingFromDocs(REPO_TOP, ["docs/engineering.md", "CLAUDE.md"]),
      [],
    );
  });

  it("point the docs' links, and the paths that start at a doc's own folder, only at files, folders and headings the repo keeps", () => {
    assert.deepEqual(localReferencesMissing(REPO_TOP), []);
  });

  it("commit no config.json, and ship a config-example.json beside each one the .gitignore names", () => {
    assert.deepEqual(configExampleProblems(REPO_TOP), []);
  });
});

describe("the owner's files in output/", () => {
  it("git ignores every file written in output/, at any depth, a JSON report among them, and keeps its .gitignore", () => {
    assert.equal(ignored("output/rewards.csv"), true);
    assert.equal(ignored("output/rewards.json"), true);
    assert.equal(ignored("output/rewards-analytics.json"), true);
    assert.equal(ignored("output/csv/x.csv"), true);
    assert.equal(ignored("output/json/x.json"), true);
    assert.equal(ignored("output/.gitignore"), false);
  });

  it("keeps the owner's files out by output/'s own .gitignore, at any depth, not by the repo's top .gitignore, and keeps that .gitignore", () => {
    for (const place of [
      "output/rewards.csv",
      "output/rewards-analytics.json",
      "output/csv/x.csv",
      "output/json/x.json",
    ])
      assert.deepEqual([place, ignoredBy(place)], [place, "output/.gitignore"]);
    assert.equal(ignoredBy("output/.gitignore"), null);
  });
});

describe("the owner's CSV files", () => {
  it("git ignores a CSV file anywhere in the repo, whatever the case of its extension's letters", () => {
    assert.equal(ignored("rewards.csv"), true);
    assert.equal(ignored("test/rewards.csv"), true);
    assert.equal(ignored("docs/notes/rewards.CSV"), true);
    assert.equal(ignored("settings/rewards.Csv"), true);
  });
});
