/**
 * Tests of how a run of bin/end-user/x1-validator-fetch-total-earnings.js, the real
 * script, run in a child process against stand-ins, ends, writes its
 * reports and shows its progress: a run whose output's reader stops
 * reading; a run with no --output; the files it writes beside --output,
 * named from it; an --output whose folder does not exist or takes no new
 * file, or that is a folder, a link that leads nowhere or a file that
 * cannot be written over; a file beside --output that is a folder or a
 * link that leads nowhere; an --output that ends in .json with --json;
 * the progress bar's count; and --no-verbose turning off the verbose
 * config.json sets.
 * @module test/run-output.test
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { ownSettingsIn } from "./helpers/own-settings.js";
import {
  NOW_SECONDS,
  flatCandles,
  hourOf,
  runScript,
  startStandIns,
  VOTE_PUBKEY,
} from "./helpers/run-script.js";

/** The script under test. */
const SCRIPT = fileURLToPath(
  new URL(
    "../bin/end-user/x1-validator-fetch-total-earnings.js",
    import.meta.url,
  ),
);

/** The stand-in chain's current epoch: the run reads epochs 19 to 0. */
const CURRENT_EPOCH = 20;

/**
 * Why the tests that need a folder that takes no new file are skipped, or
 * false: they use /proc, a folder of Linux's that takes no new file even
 * from root, whom no folder's modes stop.
 */
const NO_PROC = !fs.existsSync("/proc") && "this system has no /proc";

/**
 * Why the test of a file that cannot be written over is skipped, or
 * false: root writes over a file whatever its modes.
 */
const ROOT = process.getuid?.() === 0 && "root writes over a read-only file";

describe("x1-validator-fetch-total-earnings.js, how a run ends", () => {
  let standIns;
  let x1;
  let gecko;

  before(async () => {
    standIns = await startStandIns({ currentEpoch: CURRENT_EPOCH }, () => ({
      candles: flatCandles(
        hourOf(NOW_SECONDS - 30 * 86400),
        hourOf(NOW_SECONDS),
        0.2,
      ),
    }));
    ({ x1, server: gecko } = standIns);
  });

  after(async () => {
    if (standIns !== undefined) await standIns.close();
  });

  it("ends with exit code 1 when the program reading its output stops reading before the files are written", async () => {
    const dir = fs.mkdtempSync(
      path.join(os.tmpdir(), "x1-validator-analytics-test-"),
    );
    try {
      const own = ownSettingsIn(
        path.join(dir, "config-home"),
        JSON.stringify({ geckoTerminalApiUrl: gecko.url }),
      );
      const code = await new Promise((resolve, reject) => {
        const child = spawn(
          process.execPath,
          [
            SCRIPT,
            "--rpc-url",
            x1.url,
            "--vote-pubkey",
            VOTE_PUBKEY,
            "--output",
            "rewards.csv",
          ],
          {
            cwd: dir,
            env: { ...process.env, ...own },
            stdio: ["ignore", "pipe", "ignore"],
          },
        );
        // The reader takes the first line and stops, as head -1 does
        child.stdout.once("data", () => child.stdout.destroy());
        child.on("error", reject);
        child.on("exit", (exitCode) => resolve(exitCode));
      });
      assert.equal(fs.existsSync(path.join(dir, "rewards.csv")), false);
      assert.equal(code, 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("requires --output, naming it, before it asks the chain anything", async () => {
    const asksBefore = x1.chain.requests;
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      output: null,
    });
    assert.equal(run.code, 1);
    assert.ok(
      run.stderr.includes(
        "error: required option '-o, --output <file>' not specified",
      ),
      run.stderr,
    );
    assert.equal(x1.chain.requests, asksBefore);
  });

  it("writes the summary beside --output, and, with --json, all of it and the summary as JSON, each named from --output", async () => {
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      output: "reports/xnt-2026.csv",
      folders: ["reports"],
      args: ["--epochs", "3", "--json"],
    });
    assert.equal(run.code, 0, run.stderr);
    for (const line of [
      "Main CSV written to: reports/xnt-2026.csv (3 reward entries)",
      "Analytics summary CSV written to: reports/xnt-2026-analytics.csv",
      "Full JSON export written to: reports/xnt-2026.json",
      "Analytics JSON export written to: reports/xnt-2026-analytics.json",
    ])
      // The progress bar clears its line with \r before the first one
      assert.ok(run.stdout.split(/[\r\n]/).includes(line), line);
    assert.equal(run.rows.length, 3);
    assert.equal(run.json.rewards.length, 3);
    assert.deepEqual(
      run.analyticsJson.map((row) => row.Metric),
      run.analytics.map((row) => row.Metric),
    );
  });

  it("refuses an --output that ends in .json, in any letter case, with --json, whose file it would be, before it asks the chain anything, and takes it without --json", async () => {
    for (const [output, json] of [
      ["rewards.json", "rewards.json"],
      ["Rewards.JSON", "Rewards.json"],
    ]) {
      const asksBefore = x1.chain.requests;
      const run = await runScript({
        rpcUrl: x1.url,
        geckoTerminalUrl: gecko.url,
        output,
        args: ["--json"],
      });
      assert.equal(run.code, 1, output);
      assert.ok(
        run.stderr.includes(
          `option '-o, --output <file>' argument '${output}' is invalid. With --json, the run writes all of it as JSON to ${json}, so --output must not end in .json.`,
        ),
        run.stderr,
      );
      assert.equal(x1.chain.requests, asksBefore, output);
    }
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      output: "rewards.json",
      args: ["--epochs", "1"],
    });
    assert.equal(run.code, 0, run.stderr);
    assert.equal(run.rows.length, 1);
  });

  it("refuses a run whose file beside --output is a folder, naming the file and what it would hold, before it asks the chain anything", async () => {
    for (const [file, what, args] of [
      ["rewards-analytics.csv", "the summary", []],
      ["rewards.json", "all of it as JSON", ["--json"]],
      ["rewards-analytics.json", "the summary as JSON", ["--json"]],
    ]) {
      const asksBefore = x1.chain.requests;
      const run = await runScript({
        rpcUrl: x1.url,
        geckoTerminalUrl: gecko.url,
        folders: [file],
        args,
      });
      assert.equal(run.code, 1, file);
      assert.ok(
        run.stderr.includes(
          `Error: The run writes ${what} to ${file}, beside --output. It is a folder, not a file.`,
        ),
        run.stderr,
      );
      assert.equal(x1.chain.requests, asksBefore, file);
    }
  });

  it("refuses a run whose file beside --output is a link that leads nowhere, before it asks the chain anything", async () => {
    const asksBefore = x1.chain.requests;
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      links: {
        "rewards-analytics.csv": path.join(
          os.tmpdir(),
          "no-such-folder-x1",
          "rewards-analytics.csv",
        ),
      },
    });
    assert.equal(run.code, 1);
    assert.ok(
      run.stderr.includes(
        "Error: The run writes the summary to rewards-analytics.csv, beside --output. It is a link that leads nowhere (ENOENT).",
      ),
      run.stderr,
    );
    assert.equal(x1.chain.requests, asksBefore);
  });

  it("refuses an --output in a folder that does not exist before it asks the chain anything", async () => {
    const asksBefore = x1.chain.requests;
    const output = path.join(os.tmpdir(), "no-such-folder-x1", "r.csv");
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      output,
    });
    assert.equal(run.code, 1);
    assert.ok(
      run.stderr.includes(
        `option '-o, --output <file>' argument '${output}' is invalid. Its folder, ${path.dirname(output)}, does not exist.`,
      ),
      run.stderr,
    );
    assert.equal(x1.chain.requests, asksBefore);
  });

  it("counts its progress out of the epochs there are, when --epochs asks for more", async () => {
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      args: ["--epochs", "100"],
    });
    assert.equal(run.code, 0);
    assert.match(run.stdout, /\/20 epochs\)/);
    assert.doesNotMatch(run.stdout, /\/100 epochs\)/);
  });

  it("logs no step with --no-verbose when config.json sets verbose", async () => {
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      config: { verbose: true },
      args: ["--epochs", "5", "--no-verbose"],
    });
    assert.equal(run.code, 0);
    assert.doesNotMatch(run.stdout, /Querying inflation reward for epoch/);
    assert.match(run.stdout, /\(5\/5 epochs\)/);
  });

  it("refuses an --output that is a folder, naming --output, before it asks the chain anything", async () => {
    const folder = fs.mkdtempSync(`${os.tmpdir()}/x1-output-folder-`);
    try {
      const asksBefore = x1.chain.requests;
      const run = await runScript({
        rpcUrl: x1.url,
        geckoTerminalUrl: gecko.url,
        output: folder,
      });
      assert.equal(run.code, 1);
      assert.ok(
        run.stderr.includes(
          `option '-o, --output <file>' argument '${folder}' is invalid. It is a folder, not a file.`,
        ),
        run.stderr,
      );
      assert.equal(x1.chain.requests, asksBefore);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  it(
    "refuses an --output that is a file that cannot be written over, naming --output, before it asks the chain anything",
    {
      skip: ROOT,
    },
    async () => {
      const folder = fs.mkdtempSync(`${os.tmpdir()}/x1-output-read-only-`);
      const file = path.join(folder, "rewards.csv");
      try {
        fs.writeFileSync(file, "");
        fs.chmodSync(file, 0o444);
        const asksBefore = x1.chain.requests;
        const run = await runScript({
          rpcUrl: x1.url,
          geckoTerminalUrl: gecko.url,
          output: file,
        });
        assert.equal(run.code, 1);
        assert.ok(
          run.stderr.includes(
            `option '-o, --output <file>' argument '${file}' is invalid. It is a file that cannot be written over (EACCES).`,
          ),
          run.stderr,
        );
        assert.equal(x1.chain.requests, asksBefore);
      } finally {
        fs.rmSync(folder, { recursive: true, force: true });
      }
    },
  );

  it("refuses an --output that is a link that leads nowhere, naming --output, before it asks the chain anything", async () => {
    const folder = fs.mkdtempSync(`${os.tmpdir()}/x1-output-link-`);
    const link = path.join(folder, "rewards.csv");
    try {
      fs.symlinkSync(path.join(folder, "nowhere", "rewards.csv"), link);
      const asksBefore = x1.chain.requests;
      const run = await runScript({
        rpcUrl: x1.url,
        geckoTerminalUrl: gecko.url,
        output: link,
      });
      assert.equal(run.code, 1);
      assert.ok(
        run.stderr.includes(
          `option '-o, --output <file>' argument '${link}' is invalid. It is a link that leads nowhere (ENOENT).`,
        ),
        run.stderr,
      );
      assert.equal(x1.chain.requests, asksBefore);
    } finally {
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  describe("in /proc, which takes no new file", { skip: NO_PROC }, () => {
    it("refuses an --output whose folder takes no new file, naming --output, before it asks the chain anything", async () => {
      const asksBefore = x1.chain.requests;
      const run = await runScript({
        rpcUrl: x1.url,
        geckoTerminalUrl: gecko.url,
        output: "/proc/x1-validator-analytics-test.csv",
      });
      assert.equal(run.code, 1);
      assert.ok(
        run.stderr.includes(
          "option '-o, --output <file>' argument '/proc/x1-validator-analytics-test.csv' is invalid. Its folder, /proc, takes no new file",
        ),
        run.stderr,
      );
      assert.equal(x1.chain.requests, asksBefore);
    });
  });
});
