/**
 * Tests of how x1-validator-analytics installs its dependencies:
 * crypto-price-fetchers from npm, by a range of its versions, as every
 * other package, and none from git or a url, which npm 12 refuses; and no
 * install script for npm 12 to run or skip.
 * @module test/dependencies.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("..", import.meta.url));

/**
 * Reads a JSON file of the repo's top folder.
 *
 * @param {string} name - The file's name, package.json or package-lock.json
 * @returns {Object} Its contents
 */
function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(REPO_TOP, name), "utf8"));
}

/**
 * The minor version of a 2.x version or a caret range of 2.x versions.
 *
 * @param {string} version - Such as "^2.2.0" or "2.2.0"
 * @returns {(number|null)} Its minor version, or null for any other version or range
 */
function minorOfTwo(version) {
  const match = /^\^?2\.(\d+)\.\d+$/.exec(version);
  return match === null ? null : Number(match[1]);
}

describe("crypto-price-fetchers", () => {
  it("is installed from npm by a range of its versions from 2.2.0, the first whose runners of actionlint and zizmor try each download three times, each on a connection of its own, and the lockfile installs 2.2.0 or later", () => {
    const range =
      readJson("package.json").dependencies["crypto-price-fetchers"];
    assert.ok(range.startsWith("^"), `${range} is a caret range`);
    const minor = minorOfTwo(range);
    assert.ok(minor !== null && minor >= 2, `${range} is a range from 2.2.0`);
    const installed =
      readJson("package-lock.json").packages[
        "node_modules/crypto-price-fetchers"
      ].version;
    const installedMinor = minorOfTwo(installed);
    assert.ok(
      installedMinor !== null && installedMinor >= 2,
      `the lockfile installs ${installed}`,
    );
  });
});

describe("the dependencies", () => {
  it("each come from the npm registry, by a range of versions, and none from git or a url, which npm 12 refuses to install", () => {
    const named = readJson("package.json");
    for (const group of ["dependencies", "devDependencies"]) {
      for (const [name, spec] of Object.entries(named[group])) {
        assert.doesNotMatch(
          spec,
          /^(github:|gitlab:|bitbucket:|git\+|git:|git@|https?:|file:)|^[\w.-]+\/[\w.-]+/,
          `${group} → ${name} is ${spec}`,
        );
      }
    }
    const lock = readJson("package-lock.json");
    for (const [where, entry] of Object.entries(lock.packages)) {
      if (where === "" || entry.resolved === undefined) continue;
      assert.match(entry.resolved, /^https:\/\/registry\.npmjs\.org\//, where);
    }
  });

  it("have no install script, so npm 12 skips none and package.json needs no allowScripts", () => {
    for (const [where, entry] of Object.entries(
      readJson("package-lock.json").packages,
    )) {
      assert.notEqual(
        entry.hasInstallScript,
        true,
        `${where} has an install script; allow or refuse it in allowScripts`,
      );
    }
    assert.equal(
      Object.hasOwn(readJson("package.json"), "allowScripts"),
      false,
    );
  });
});
