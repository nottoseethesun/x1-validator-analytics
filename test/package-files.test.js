/**
 * Tests of the package the repo publishes on npm, x1-validator-analytics:
 * the commands it gives, `x1-validator-fetch-total-earnings` and
 * `x1-validator-analytics-api-keys`, each a start file of
 * `bin/end-user/` that a clone runs; no script npm runs as it installs or
 * packs it; the files it ships, as `npm pack` lists them, which are those
 * start files, the modules its `exports` name, every file of the repo's
 * own they import, the shipped settings they read, the script that
 * unlocks the keys, and the docs, each a file git keeps, so no file of the
 * owner's ships; the packages its code imports, each one its
 * `dependencies` name; and each module its `exports` name giving every
 * name it gave in version 1.0.0, imported by the package's name, as a
 * program of one's own imports it.
 * @module test/package-files.test
 *
 * `npm pack --dry-run` lists the files without writing the archive, and
 * `--ignore-scripts` runs none of the package's scripts, so the test asks
 * nothing outside the computer. npm 12 prints an object of each package
 * packed, by its name, and npm 11 an array of them.
 * [Publish to npm](../docs/publish-to-npm.md) gives the rules these tests
 * hold the package to.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";

/** The repo's top folder. */
const REPO_TOP = path.resolve(import.meta.dirname, "..");

/**
 * The commands the package gives, each the start file of `bin/end-user/`
 * that a clone runs with node: the script and the key manager.
 */
const COMMANDS = Object.freeze({
  "x1-validator-fetch-total-earnings":
    "bin/end-user/x1-validator-fetch-total-earnings.js",
  "x1-validator-analytics-api-keys": "bin/end-user/manage-api-keys.js",
});

/** The first line of a command's start file, which has the system run it with Node. */
const NODE_SHEBANG = "#!/usr/bin/env node";

/** The settings the commands read beside their code: the shipped defaults, with the services whose keys the key store keeps. */
const SHIPPED_SETTINGS = Object.freeze(["config-example.json"]);

/** The script a terminal sources to keep the key store's password, which runs the key manager beside it. */
const UNLOCK_SCRIPT = "bin/unlock-api-keys.sh";

/** The files npm puts in every package, whatever its `files` names. */
const ALWAYS_PACKED = Object.freeze(["LICENSE", "README.md", "package.json"]);

/** The scripts npm runs as it installs or packs a package. */
const INSTALL_AND_PACK_SCRIPTS = Object.freeze([
  "preinstall",
  "install",
  "postinstall",
  "prepare",
  "prepack",
  "postpack",
]);

/**
 * A statement that may import, or export, from a module: from `import` or
 * `export` at a line's start to the first semicolon after it, which
 * Prettier ends every statement with.
 */
const STATEMENT = /^(?:import|export)\b[^;]*;/gm;

/**
 * The module a statement imports, or exports, from: the string that ends
 * it, after `from`, or after the `import` it starts with, as a statement
 * that imports a module for its effects alone does. So a word `from` in a
 * string, such as a help's `--from "2026-10-01"`, is never taken for one.
 */
const SPECIFIER = /(?:\bfrom|^import)\s*"([^"]+)";$/;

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
 * The repo's package.json.
 *
 * @returns {object} What it holds
 */
function manifest() {
  return JSON.parse(
    fs.readFileSync(path.join(REPO_TOP, "package.json"), "utf8"),
  );
}

/**
 * The files git keeps, from the repo's top folder.
 *
 * @returns {string[]} Their paths
 */
function keptFiles() {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: REPO_TOP,
    encoding: "utf8",
  })
    .split("\0")
    .filter((file) => file !== "");
}

/**
 * The paths of the files `npm pack --dry-run` lists for the package,
 * running none of its scripts.
 *
 * @returns {string[]} Each file's path, from the package's top folder
 */
function packedFiles() {
  const printed = JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--json", "--ignore-scripts"], {
      cwd: REPO_TOP,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }),
  );
  const [packed] = Array.isArray(printed) ? printed : Object.values(printed);
  return packed.files.map((file) => file.path);
}

/**
 * The modules a file of JavaScript imports, or exports from, each by the
 * name it gives.
 *
 * @param {string} text - The file's text
 * @returns {string[]} Each name, as written
 */
function importSpecifiers(text) {
  return [...text.matchAll(STATEMENT)]
    .map(([statement]) => statement.match(SPECIFIER))
    .filter((match) => match !== null)
    .map((match) => match[1]);
}

/**
 * The packages a file of JavaScript imports, by name: each import from a
 * package, but Node's own modules and the repo's own files.
 *
 * @param {string} text - The file's text
 * @returns {string[]} The packages, such as `crypto-price-fetchers` or `@solana/web3.js`
 */
function importedPackages(text) {
  return importSpecifiers(text)
    .filter((specifier) => !specifier.startsWith("."))
    .filter((specifier) => !specifier.startsWith("node:"))
    .filter((specifier) => !builtinModules.includes(specifier))
    .map((specifier) =>
      specifier
        .split("/")
        .slice(0, specifier.startsWith("@") ? 2 : 1)
        .join("/"),
    );
}

/**
 * The files of the repo's own that a file of JavaScript imports.
 *
 * @param {string} file - The file, from the repo's top folder
 * @returns {string[]} Each file it imports, from the repo's top folder
 */
function importedFiles(file) {
  const text = fs.readFileSync(path.join(REPO_TOP, file), "utf8");
  return importSpecifiers(text)
    .filter((specifier) => specifier.startsWith("."))
    .map((specifier) => path.posix.join(path.posix.dirname(file), specifier));
}

/**
 * Files of the repo's own and every file of the repo's own they import,
 * at any depth.
 *
 * @param {string[]} files - The files, from the repo's top folder
 * @returns {Set<string>} Those files and every one they import
 */
function withImports(files) {
  const found = new Set();
  const pending = [...files];
  while (pending.length > 0) {
    const next = pending.pop();
    if (found.has(next)) continue;
    found.add(next);
    pending.push(...importedFiles(next));
  }
  return found;
}

describe("the npm package", () => {
  it("gives each program of bin/end-user/ as a command, x1-validator-fetch-total-earnings and x1-validator-analytics-api-keys, each the start file a clone runs, whose first line has the system run it with Node, and which git keeps runnable", () => {
    assert.deepEqual(manifest().bin, COMMANDS);
    const programs = fs
      .readdirSync(path.join(REPO_TOP, "bin", "end-user"))
      .filter((name) => name.endsWith(".js"))
      .map((name) => `bin/end-user/${name}`);
    assert.deepEqual(Object.values(COMMANDS).sort(), programs.sort());
    for (const start of Object.values(COMMANDS)) {
      const text = fs.readFileSync(path.join(REPO_TOP, start), "utf8");
      assert.equal(text.split("\n")[0], NODE_SHEBANG, start);
      const mode = execFileSync("git", ["ls-files", "-s", start], {
        cwd: REPO_TOP,
        encoding: "utf8",
      }).split(" ")[0];
      assert.equal(mode, "100755", start);
    }
  });

  it("has no script npm runs as it installs or packs the package, so installing it runs none of its code: husky's hook is installed by prelint, in a working copy", () => {
    const { scripts } = manifest();
    for (const script of INSTALL_AND_PACK_SCRIPTS)
      assert.equal(Object.hasOwn(scripts, script), false, script);
    assert.equal(scripts.prelint, "husky");
  });

  it("ships its commands' start files, the modules its exports name, every file of the repo's own they import, the shipped settings, the script that unlocks the keys, and the docs, and nothing else: no test, workflow, migrate program or file of the owner's", () => {
    const { exports } = manifest();
    const modules = Object.values(exports).map((target) =>
      path.posix.normalize(target),
    );
    const imported = withImports([...Object.values(COMMANDS), ...modules]);
    const docs = keptFiles().filter((file) => file.startsWith("docs/"));
    assert.deepEqual(
      packedFiles().sort(),
      [
        ...ALWAYS_PACKED,
        ...imported,
        ...SHIPPED_SETTINGS,
        UNLOCK_SCRIPT,
        ...docs,
      ].sort(),
    );
  });

  it("ships only files git keeps, so no file of the owner's, which git ignores, such as a config.json, can ship", () => {
    const kept = new Set(keptFiles());
    for (const file of packedFiles()) assert.ok(kept.has(file), file);
  });

  it("imports, in the code it ships, no package but those its dependencies name, since npm installs no development package for those who install it", () => {
    const { dependencies } = manifest();
    for (const file of packedFiles().filter((name) => name.endsWith(".js"))) {
      const text = fs.readFileSync(path.join(REPO_TOP, file), "utf8");
      for (const name of importedPackages(text))
        assert.ok(
          Object.hasOwn(dependencies, name),
          `${file} imports ${name}, which the dependencies do not name`,
        );
    }
  });

  it("gives, from each module its exports name, every name that module gave in version 1.0.0, imported by the package's name", async () => {
    const { name, exports } = manifest();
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

  it("finds the packages and the repo's own files a file imports, and leaves out Node's modules and a word from in a string", () => {
    const text = [
      'import fs from "fs";',
      'import path from "node:path";',
      "import {",
      "  writeMainCsv,",
      "  writeAnalyticsCsv as writeSummary,",
      '} from "../../reports/csvWriter.js";',
      'import * as web3 from "@solana/web3.js";',
      'export { canonicalTimeZone } from "crypto-price-fetchers/lib/time-zone";',
      'import "./side-effect.js";',
      'export const NOTE = "read from the file";',
      "export const HELP = `",
      '    $ x1-validator-fetch-total-earnings --from "2026-10-01 09:30:00"',
      "`;",
    ].join("\n");
    assert.deepEqual(importSpecifiers(text), [
      "fs",
      "node:path",
      "../../reports/csvWriter.js",
      "@solana/web3.js",
      "crypto-price-fetchers/lib/time-zone",
      "./side-effect.js",
    ]);
    assert.deepEqual(importedPackages(text), [
      "@solana/web3.js",
      "crypto-price-fetchers",
    ]);
  });
});
