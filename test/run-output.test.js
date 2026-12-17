/**
 * Tests of how a run of bin/end-user/fetch-total-validator-earnings.js, the real
 * script, run in a child process against stand-ins, ends and shows its
 * progress: a run whose output's reader stops reading, an --output whose
 * folder does not exist or takes no new file, or that is a folder, a link
 * that leads nowhere or a file that cannot be written over, a run
 * in a folder without output/csv/ or, with --json, output/json/, or whose
 * output/csv/ takes no new file, the progress bar's count, and
 * --no-verbose turning off the verbose config.json sets.
 * @module test/run-output.test
 */

import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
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
  new URL("../bin/end-user/fetch-total-validator-earnings.js", import.meta.url),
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

describe("fetch-total-validator-earnings.js, how a run ends", () => {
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
      fs.writeFileSync(
        path.join(dir, "config.json"),
        JSON.stringify({ geckoTerminalApiUrl: gecko.url }),
      );
      fs.mkdirSync(path.join(dir, "output", "csv"), { recursive: true });
      const code = await new Promise((resolve, reject) => {
        const child = spawn(
          process.execPath,
          [SCRIPT, "--rpc-url", x1.url, "--vote-pubkey", VOTE_PUBKEY],
          { cwd: dir, stdio: ["ignore", "pipe", "ignore"] },
        );
        // The reader takes the first line and stops, as head -1 does
        child.stdout.once("data", () => child.stdout.destroy());
        child.on("error", reject);
        child.on("exit", (exitCode) => resolve(exitCode));
      });
      assert.equal(
        fs.existsSync(
          path.join(dir, "output", "csv", "xnt_rewards_with_prices.csv"),
        ),
        false,
      );
      assert.equal(code, 1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("refuses an --output in a folder that does not exist before it asks the chain anything", async () => {
    const asksBefore = x1.chain.requests;
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      args: ["--output", path.join(os.tmpdir(), "no-such-folder-x1", "r.csv")],
    });
    assert.equal(run.code, 1);
    assert.ok(
      run.stderr.includes(
        `option '-o, --output <file>' argument '${path.join(os.tmpdir(), "no-such-folder-x1", "r.csv")}' is invalid. Its folder, ${path.join(os.tmpdir(), "no-such-folder-x1")}, does not exist.`,
      ),
      run.stderr,
    );
    assert.equal(x1.chain.requests, asksBefore);
  });

  it("refuses a run in a folder without output/csv/, where it writes the summary, before it asks the chain anything", async () => {
    const asksBefore = x1.chain.requests;
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      folders: ["output/json"],
    });
    assert.equal(run.code, 1);
    assert.match(
      run.stderr,
      /writes the summary to output\/csv\/xnt_rewards_analytics\.csv, in the folder it runs in, and its folder, .*, does not exist/,
    );
    assert.equal(x1.chain.requests, asksBefore);
  });

  it("refuses a run with --json in a folder without output/json/ before it asks the chain anything", async () => {
    const asksBefore = x1.chain.requests;
    const run = await runScript({
      rpcUrl: x1.url,
      geckoTerminalUrl: gecko.url,
      args: ["--json"],
      folders: ["output/csv"],
    });
    assert.equal(run.code, 1);
    assert.match(
      run.stderr,
      /writes --json's files to output\/json\/xnt_rewards\.json, in the folder it runs in, and its folder, .*, does not exist/,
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
        args: ["--output", folder],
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
          args: ["--output", file],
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
        args: ["--output", link],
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
        args: ["--output", "/proc/x1-validator-analytics-test.csv"],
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

    it("refuses a run whose output/csv/, where it writes the summary, takes no new file, before it asks the chain anything", async () => {
      const asksBefore = x1.chain.requests;
      const run = await runScript({
        rpcUrl: x1.url,
        geckoTerminalUrl: gecko.url,
        folders: ["output/json"],
        links: { "output/csv": "/proc" },
      });
      assert.equal(run.code, 1);
      assert.match(
        run.stderr,
        /writes the summary to output\/csv\/xnt_rewards_analytics\.csv, in the folder it runs in, and its folder, .*, takes no new file/,
      );
      assert.equal(x1.chain.requests, asksBefore);
    });
  });
});
