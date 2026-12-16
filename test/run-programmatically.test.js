/**
 * Tests of the examples of the package's use from a program, in
 * `docs/run-programmatically.md`, which the README's section Run
 * Programmatically links: each use has one block of JavaScript, which
 * imports from the package only the subpaths its `exports` names, and
 * only the names those modules export; and each example runs as pasted,
 * and does what the doc says it does.
 * @module test/run-programmatically.test
 *
 * An example runs in a temp folder of its own, removed afterwards, whose
 * `node_modules` holds the package as a link to the repo, and
 * @solana/web3.js, which the example of the rewards installs beside it,
 * as a link to the repo's copy. So the example imports the package by its
 * name, through its `exports`, as a project that installed it from npm
 * does. The examples of the window of time and of the reports ask
 * nothing, so each prints what the doc shows; the example of the rewards
 * asks the stand-in X1 endpoint (`helpers/stand-in-x1.js`), whose url it
 * takes as an argument, as it takes the live endpoint's, and prints only
 * its own lines.
 */

import { after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { formatXnt } from "../rewards/xnt-amount.js";
import {
  NOW_SECONDS,
  REWARD_LAMPORTS,
  VOTE_PUBKEY,
} from "./helpers/run-script.js";
import { rewardSeconds, startStandInX1 } from "./helpers/stand-in-x1.js";

/** The repo's top folder. */
const REPO_TOP = path.resolve(import.meta.dirname, "..");

/** The package's name, which the examples import it by. */
const PACKAGE = "x1-validator-analytics";

/** How long an example may run, in milliseconds. */
const RUN_LIMIT_MS = 30_000;

/** The doc of the package's use from a program, from the repo's top folder. */
const DOC = "docs/run-programmatically.md";

/** A block of JavaScript in the doc, with its code. */
const JS_BLOCK = /```js\n([\s\S]*?)```/g;

/** A block of text in the doc, with what an example prints. */
const TEXT_BLOCK = /```text\n([\s\S]*?)```/g;

/** The doc's sections that show no use: its contents, and the install. */
const NOT_USES = Object.freeze(["Table of Contents", "Install"]);

/** The temp folders the examples ran in, removed after the tests. */
const folders = [];

after(() => {
  for (const folder of folders)
    fs.rmSync(folder, { recursive: true, force: true });
});

/**
 * The text of a file of the repo.
 *
 * @param {string} file - Its path, from the repo's top folder
 * @returns {string} Its text
 */
function repoText(file) {
  return fs.readFileSync(path.join(REPO_TOP, file), "utf8");
}

/**
 * Each use the doc shows, by its section's heading, with the blocks of
 * JavaScript it holds, and the blocks of text that show what they print.
 *
 * @returns {Map<string, {code: string[], printed: string[]}>} Each heading, with its blocks
 */
function examples() {
  const found = new Map();
  for (const part of repoText(DOC).split("\n## ").slice(1)) {
    const [heading] = part.split("\n");
    if (NOT_USES.includes(heading)) continue;
    const blocks = (pattern) =>
      [...part.matchAll(pattern)].map((match) => match[1]);
    found.set(heading, {
      code: blocks(JS_BLOCK),
      printed: blocks(TEXT_BLOCK),
    });
  }
  return found;
}

/**
 * The one block of a use the doc shows, and what the doc shows it prints.
 *
 * @param {string} heading - The use's heading
 * @returns {{code: string, printed: (string|undefined)}} The block's code, and its text block, if the doc shows one
 */
function example(heading) {
  const use = examples().get(heading);
  assert.ok(use !== undefined, `the doc shows no use "${heading}"`);
  return { code: use.code[0], printed: use.printed[0] };
}

/**
 * The imports of a block of code from the package: each with the
 * subpath it names and the names it takes, `default` for a default
 * import, and a named import by its name in the module, before any `as`.
 *
 * @param {string} code - The code
 * @returns {Array<{specifier: string, names: string[]}>} Each import
 */
function packageImports(code) {
  return [...code.matchAll(/^import ([^;]+?) from "([^"]+)";$/gm)]
    .filter(([, , specifier]) => specifier.startsWith(`${PACKAGE}/`))
    .map(([, clause, specifier]) => {
      const braces = clause.indexOf("{");
      const named =
        braces < 0
          ? []
          : clause
              .slice(braces + 1, clause.indexOf("}"))
              .split(",")
              .map((name) => name.trim().split(/\s+as\s+/)[0])
              .filter((name) => name !== "");
      const first = clause.split(",")[0].trim();
      const byDefault = first.startsWith("{") ? [] : ["default"];
      return { specifier, names: [...byDefault, ...named] };
    });
}

/**
 * Runs the example of a use, saved as `example.mjs` in a temp folder of
 * its own, whose `node_modules` holds the package and @solana/web3.js, as
 * links to the repo and to its copy of @solana/web3.js. It runs in a child
 * process that does not hold the test's thread, so the stand-in endpoint
 * the test serves can answer it, and outside any test runner's
 * environment.
 *
 * @param {string} heading - The use's heading
 * @param {string[]} [args=[]] - The example's arguments
 * @returns {Promise<{folder: string, status: number, stdout: string, stderr: string}>} The folder,
 *   the exit code, and what it printed
 */
function runExample(heading, args = []) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "x1-example-"));
  folders.push(folder);
  const modules = path.join(folder, "node_modules");
  fs.mkdirSync(path.join(modules, "@solana"), { recursive: true });
  fs.symlinkSync(REPO_TOP, path.join(modules, PACKAGE), "dir");
  fs.symlinkSync(
    path.join(REPO_TOP, "node_modules", "@solana", "web3.js"),
    path.join(modules, "@solana", "web3.js"),
    "dir",
  );
  fs.writeFileSync(path.join(folder, "example.mjs"), example(heading).code);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ["example.mjs", ...args],
      { cwd: folder, env, encoding: "utf8", timeout: RUN_LIMIT_MS },
      (error, stdout, stderr) => {
        const status = error === null ? 0 : error.code;
        resolve({ folder, status, stdout, stderr });
      },
    );
  });
}

describe("the examples of the package's use from a program", () => {
  it("are in the doc that the README's section Run Programmatically links", () => {
    const readme = repoText("README.md");
    const start = readme.indexOf("\n### Run Programmatically\n");
    assert.ok(start >= 0, "the README has no section Run Programmatically");
    const section = readme.slice(start, readme.indexOf("\n## ", start + 1));
    assert.ok(section.includes(`](${DOC})`), section);
  });

  it("open with the install, and give each use one block of JavaScript, which imports from the package", () => {
    assert.ok(repoText(DOC).includes(`\nnpm install ${PACKAGE}\n`));
    const uses = examples();
    assert.ok(uses.size > 0);
    for (const [heading, { code }] of uses) {
      assert.equal(code.length, 1, heading);
      assert.ok(packageImports(code[0]).length > 0, heading);
    }
  });

  it("import only the subpaths the package exports, and only names those modules export", async () => {
    const exported = JSON.parse(repoText("package.json")).exports;
    for (const [heading, { code }] of examples()) {
      for (const { specifier, names } of packageImports(code[0])) {
        const subpath = `.${specifier.slice(PACKAGE.length)}`;
        assert.ok(Object.hasOwn(exported, subpath), `${heading}: ${subpath}`);
        const module = await import(specifier);
        for (const name of names)
          assert.ok(
            Object.hasOwn(module, name),
            `${heading}: ${specifier} exports no ${name}`,
          );
      }
    }
  });

  it("come from a package each of whose exports a program imports by the package's name", async () => {
    const exported = JSON.parse(repoText("package.json")).exports;
    for (const [subpath, file] of Object.entries(exported)) {
      assert.equal(file, `${subpath}.js`, subpath);
      const module = await import(`${PACKAGE}${subpath.slice(1)}`);
      assert.ok(Object.keys(module).length > 0, subpath);
    }
  });

  it("read the year 2026 on New York's clock into a window, and find in it a moment of New Year's Day in UTC, printing what the doc shows", async () => {
    const run = await runExample("A Window of Time");
    assert.equal(run.stderr, "");
    assert.equal(run.status, 0);
    assert.equal(run.stdout, example("A Window of Time").printed);
  });

  it("read the rewards of a vote account whose blocks became final in a window, from an X1 endpoint, printing only the example's own lines", async () => {
    const x1 = await startStandInX1({
      votePubkey: VOTE_PUBKEY,
      rewardLamports: REWARD_LAMPORTS,
      nowSeconds: NOW_SECONDS,
    });
    try {
      const run = await runExample("A Validator's Rewards", [
        VOTE_PUBKEY,
        x1.url,
      ]);
      const from = Date.UTC(2026, 10, 1) / 1000;
      const to = Date.UTC(2026, 10, 7, 23, 59, 59) / 1000;
      const paid = Array.from(
        { length: x1.chain.currentEpoch },
        (_, epoch) => ({
          epoch,
          seconds: rewardSeconds(x1.chain, epoch),
        }),
      ).filter(({ seconds }) => seconds >= from && seconds <= to);
      assert.ok(paid.length > 5, "the stand-in chain pays in the window");
      const amount = formatXnt(BigInt(REWARD_LAMPORTS));
      const lines = paid.map(
        ({ epoch, seconds }) =>
          `Epoch ${epoch}, dated ${new Date(seconds * 1000).toISOString()}: ${amount} XNT`,
      );
      assert.equal(run.stderr, "");
      assert.equal(run.status, 0);
      assert.equal(
        run.stdout,
        [...lines, `${paid.length} epochs read`, ""].join("\n"),
      );
    } finally {
      await x1.close();
    }
  });

  it("write the four reports at the paths given, from the rows and the summary, printing the summary the doc shows", async () => {
    const run = await runExample("Rows, the Summary and the Reports");
    assert.equal(run.stderr, "");
    assert.equal(run.status, 0);
    assert.equal(
      run.stdout,
      example("Rows, the Summary and the Reports").printed,
    );
    const written = (file) =>
      fs.readFileSync(path.join(run.folder, file), "utf8");
    assert.deepEqual(written("rewards.csv").split("\n"), [
      "﻿Epoch,Reward Date (UTC),XNT Amount,Cumulative XNT,XNT Price (USD),Value (USD),Cumulative USD",
      "470,2026-12-10 20:03:41,31.250000000,31.250000000,0.812300,25.3844,25.3844",
      "471,2026-12-11 19:47:12,30.987654321,62.237654321,,,25.3844",
      "",
    ]);
    assert.ok(written("analytics.csv").startsWith("﻿Metric,Value\n"));
    const full = JSON.parse(written("rewards.json"));
    assert.equal(full.metadata.firstRewardEpoch, 470);
    assert.equal(full.summary.window, "the last 3 epochs completed");
    assert.deepEqual(
      full.rewards.map(({ priceUSD }) => priceUSD),
      ["0.812300", null],
    );
    const analytics = JSON.parse(written("analytics.json"));
    assert.deepEqual(analytics[1], {
      Metric: "Window",
      Value: "the last 3 epochs completed",
    });
  });
});
