/**
 * Tests of the files the npm package holds, as `npm pack` lists them: the
 * modules the `exports` of package.json name, with every module of the
 * repo they import, and no other file but those npm puts in every package.
 * So a program that installs the package finds each module it imports,
 * and the package carries none of the tests, the script or the owner's
 * files. And each of those modules still gives every name it gave in
 * version 1.0.0, imported by the package's name, as a program of one's
 * own imports it.
 * @module test/package-files.test
 *
 * `npm pack --dry-run` lists the files without writing the archive, and
 * `--ignore-scripts` runs none of the package's scripts, so the test asks
 * nothing outside the computer.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** The repo's top folder. */
const REPO_TOP = path.resolve(import.meta.dirname, "..");

/** The files npm puts in every package, whatever its `files` names. */
const ALWAYS_PACKED = Object.freeze(["LICENSE", "README.md", "package.json"]);

/** A module's import, or export, of another module, with the other's path. */
const IMPORT = /^\s*(?:import|export)\s[^;]*?\sfrom\s*"([^"]+)"/gm;

/**
 * The names each module the package's `exports` name gave in version
 * 1.0.0, the first published, by its subpath, as importing each module of
 * that version listed them. Each later version of the same major gives
 * every one, so a program of one's own that imports it works as before
 * ([A Release](../docs/publish-to-npm.md#a-release)).
 */
const NAMES_OF_1_0_0 = Object.freeze({
  "./settings/time-window": [
    "CLOCK_TIME",
    "CLOCK_TIME_FORMATS",
    "isInWindow",
    "isTimeWindow",
    "timeWindow",
    "windowWords",
  ],
  "./settings/time-zone": [
    "TIME_ZONE",
    "TIME_ZONE_FORMATS",
    "TIME_ZONE_OR_COMPUTERS",
    "canonicalTimeZone",
    "clockText",
    "computerTimeZone",
    "jumpPast",
    "momentsShowing",
  ],
  "./rewards/epochs": ["LAST_EARLY_EPOCH", "readEpochRewards"],
  "./rewards/xnt-amount": ["LAMPORTS_PER_XNT", "formatXnt"],
  "./rewards/rewards": ["rewardRows"],
  "./reports/summary": ["analyticsMetrics", "countEpochs", "summarizeRewards"],
  "./reports/csvWriter": ["ANALYTICS_CSV", "writeAnalyticsCsv", "writeMainCsv"],
  "./reports/jsonWriter": ["ANALYTICS_JSON", "FULL_JSON", "writeJsonExport"],
});

/**
 * A module of the repo and every module of the repo it imports, each by its
 * path from the repo's top folder.
 *
 * @param {string} module - The module's path from the repo's top folder
 * @param {Set<string>} found - The modules found so far, which it adds to
 * @returns {Set<string>} The modules found
 */
function modulesOf(module, found) {
  if (found.has(module)) return found;
  found.add(module);
  const text = fs.readFileSync(path.join(REPO_TOP, module), "utf8");
  for (const [, imported] of text.matchAll(IMPORT)) {
    if (imported.startsWith(".")) {
      modulesOf(path.posix.join(path.posix.dirname(module), imported), found);
    }
  }
  return found;
}

describe("the npm package", () => {
  it("holds the modules its exports name, every module of the repo they import, and no other file but those npm puts in every package", () => {
    const manifest = path.join(REPO_TOP, "package.json");
    const { exports } = JSON.parse(fs.readFileSync(manifest, "utf8"));
    const modules = new Set();
    for (const target of Object.values(exports)) {
      modulesOf(path.posix.normalize(target), modules);
    }
    const listing = execFileSync(
      "npm",
      ["pack", "--dry-run", "--json", "--ignore-scripts"],
      { cwd: REPO_TOP, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    );
    const [packed] = Object.values(JSON.parse(listing));
    assert.deepEqual(
      packed.files.map((file) => file.path).sort(),
      [...ALWAYS_PACKED, ...modules].sort(),
    );
  });

  it("gives, from each module its exports name, every name that module gave in version 1.0.0, imported by the package's name", async () => {
    const manifest = path.join(REPO_TOP, "package.json");
    const { name, exports } = JSON.parse(fs.readFileSync(manifest, "utf8"));
    assert.deepEqual(
      Object.keys(exports).sort(),
      Object.keys(NAMES_OF_1_0_0).sort(),
    );
    for (const [subpath, names] of Object.entries(NAMES_OF_1_0_0)) {
      const module = await import(`${name}${subpath.slice(1)}`);
      for (const exported of names)
        assert.ok(Object.hasOwn(module, exported), `${subpath}: ${exported}`);
    }
  });
});
