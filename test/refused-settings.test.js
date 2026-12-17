/**
 * Tests of x1-validator-fetch-total-earnings.js, the real script, given an
 * option or a config.json it refuses, run in a child process against a
 * stand-in X1 endpoint and a stand-in GeckoTerminal, so they ask nothing
 * outside the computer.
 * @module test/refused-settings.test
 *
 * Each run stops with exit code 1, naming the option or the setting at
 * fault, before it asks the chain anything: a typed value meets its
 * option's parser, and config.json meets its JSON Schema
 * (`settings/configLoader.js`), whose kinds of value the parsers are made from.
 * `--help` still answers, with exit code 0 and the shipped defaults, when
 * config.json is refused, and every run stops when the shipped defaults
 * leave a setting out; those runs are of a copy of the script with a
 * config-example.json of the test's own (`runScriptCopy`).
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { startStandInX1 } from "./helpers/stand-in-x1.js";
import {
  NOW_SECONDS,
  REWARD_LAMPORTS,
  runScript,
  runScriptCopy,
  startStandIns,
  VOTE_PUBKEY,
} from "./helpers/run-script.js";

/** The shipped defaults, as committed. */
const COMMITTED_SHIPPED = Object.freeze(
  JSON.parse(
    fs.readFileSync(new URL("../config-example.json", import.meta.url), "utf8"),
  ),
);

describe("x1-validator-fetch-total-earnings.js, given a wrong option", () => {
  for (const [args, option] of [
    [["--vote-pubkey", "abc"], "--vote-pubkey <pubkey>"],
    [["--vote-pubkey", "0OIl" + "1".repeat(40)], "--vote-pubkey <pubkey>"],
    [["--liquidity-pool-address", "not-a-key"], "--liquidity-pool-address"],
    [["--rpc-url", "notaurl"], "--rpc-url <url>"],
    [["--rpc-url", "ftp://example.com"], "--rpc-url <url>"],
  ]) {
    it(`refuses ${args.join(" ")} with exit code 1, naming the option, before it asks anything`, async () => {
      const run = await runScript({
        rpcUrl: "http://127.0.0.1:1",
        geckoTerminalUrl: "http://127.0.0.1:1",
        args,
      });
      assert.equal(run.code, 1);
      assert.match(run.stderr, /argument '.*' is invalid/);
      assert.ok(run.stderr.includes(option), run.stderr);
      assert.doesNotMatch(run.stderr, /ECONNREFUSED/);
    });
  }
});

describe("x1-validator-fetch-total-earnings.js, with a config.json it cannot take", () => {
  it("refuses requestTimeoutSeconds that is not a whole number of seconds from 1 to 2147483, with exit code 1", async () => {
    // A chain that pays the account every epoch, and no candles
    const standIns = await startStandIns({}, () => ({ candles: [] }));
    try {
      for (const limit of ["abc", 0, -5, 2.01, 3000000]) {
        const run = await runScript({
          rpcUrl: standIns.x1.url,
          geckoTerminalUrl: standIns.server.url,
          config: { requestTimeoutSeconds: limit },
        });
        assert.equal(standIns.x1.chain.requests, 0, "the chain was asked");
        assert.equal(run.code, 1);
        assert.ok(
          run.stderr
            .split("\n")
            .includes(
              `Error: config.json → requestTimeoutSeconds must be a whole number of seconds from 1 to 2147483, the longest Node's timers keep; it is ${JSON.stringify(limit)}`,
            ),
          run.stderr,
        );
      }
    } finally {
      await standIns.close();
    }
  });

  it("stops with exit code 1, naming the file by its path in the folder of the user's own files, when config.json is not JSON", async () => {
    /*-
     *  No epoch pays the account, so a run that went on with the defaults
     *  would ask no GeckoTerminal, and --rpc-url keeps it on the stand-in
     *  chain.
     */
    const x1 = await startStandInX1({
      votePubkey: VOTE_PUBKEY,
      rewardLamports: REWARD_LAMPORTS,
      nowSeconds: NOW_SECONDS,
      noRewardThrough: 500,
    });
    try {
      const run = await runScript({
        rpcUrl: x1.url,
        configText: "{ epochs: 3 }",
        args: ["--epochs", "1"],
      });
      assert.equal(x1.chain.requests, 0, "the chain was asked");
      assert.equal(run.code, 1);
      assert.match(
        run.stderr,
        /^Error: \S+\/config-home\/x1-validator-analytics\/config\.json is not valid JSON: /m,
      );
    } finally {
      await x1.close();
    }
  });

  it('checks config.json\'s epochs as a typed --epochs is checked, stopping with exit code 1 on 0, -3 and "two"', async () => {
    // A chain that pays the account every epoch, and no candles
    const standIns = await startStandIns({}, () => ({ candles: [] }));
    try {
      for (const epochs of [0, -3, "two"]) {
        const run = await runScript({
          rpcUrl: standIns.x1.url,
          geckoTerminalUrl: standIns.server.url,
          config: { epochs },
          timeoutMs: 60_000,
        });
        assert.equal(standIns.x1.chain.requests, 0, "the chain was asked");
        assert.equal(run.code, 1, `epochs ${JSON.stringify(epochs)}`);
        assert.match(
          run.stderr,
          /config\.json → epochs must be a whole number above 0, or null for none/,
        );
      }
    } finally {
      await standIns.close();
    }
  });

  it("refuses a timeZone that is an abbreviation, never correcting it", async () => {
    for (const timeZone of ["CST", " CST "]) {
      const run = await runScript({
        rpcUrl: "http://127.0.0.1:1",
        geckoTerminalUrl: "http://127.0.0.1:1",
        config: { timeZone },
      });
      assert.equal(run.code, 1, JSON.stringify(timeZone));
      assert.ok(
        run.stderr.includes(
          `config.json → timeZone must be a time zone named in full, such as America/Chicago, or UTC, or null for this computer's own; it is ${JSON.stringify(timeZone)}`,
        ),
        run.stderr,
      );
      assert.doesNotMatch(run.stderr, /ECONNREFUSED/);
    }
  });

  it("names every problem in config.json at once, before it asks the chain anything", async () => {
    const run = await runScript({
      rpcUrl: "http://127.0.0.1:1",
      geckoTerminalUrl: "http://127.0.0.1:1",
      config: {
        rpcURL: "https://rpc.mainnet.x1.xyz",
        liquidityPoolAddress: "not-a-key",
        verbose: "yes",
      },
    });
    assert.equal(run.code, 1);
    assert.ok(
      run.stderr.includes(
        [
          "Error: config.json → rpcURL is not a setting this tool reads",
          'config.json → liquidityPoolAddress must be a public key, 32 bytes written in base58; it is "not-a-key"',
          'config.json → verbose must be true or false; it is "yes"\n',
        ].join("\n"),
      ),
      run.stderr,
    );
    assert.doesNotMatch(run.stderr, /ECONNREFUSED/);
  });

  it("refuses an outputFile, which version 1.0.0 read, naming it, since --output names the file now", async () => {
    const run = await runScript({
      rpcUrl: "http://127.0.0.1:1",
      geckoTerminalUrl: "http://127.0.0.1:1",
      config: { outputFile: "output/csv/xnt_rewards_with_prices.csv" },
    });
    assert.equal(run.code, 1);
    assert.ok(
      run.stderr.includes(
        "Error: config.json → outputFile is not a setting this tool reads",
      ),
      run.stderr,
    );
    assert.doesNotMatch(run.stderr, /ECONNREFUSED/);
  });
});

describe("x1-validator-fetch-total-earnings.js, an empty --output and --help", () => {
  it("refuses an empty --output as it parses, naming the option, before it asks anything", async () => {
    const run = await runScript({
      rpcUrl: "http://127.0.0.1:1",
      geckoTerminalUrl: "http://127.0.0.1:1",
      output: "",
    });
    assert.equal(run.code, 1);
    assert.ok(
      run.stderr.includes(
        "error: option '-o, --output <file>' argument '' is invalid. It names no file.",
      ),
      run.stderr,
    );
  });

  it("answers --help with exit code 0, its defaults the shipped ones, read from config-example.json, in a folder whose config.json is refused", () => {
    const run = runScriptCopy({
      shippedText: JSON.stringify({
        ...COMMITTED_SHIPPED,
        rpcUrl: "https://rpc.moved.example",
      }),
      configText: JSON.stringify({ requestTimeoutSeconds: 0 }),
      args: ["--help"],
    });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^Usage: /m);
    assert.ok(
      run.stdout
        .replace(/\s+/g, " ")
        .includes('(default: "https://rpc.moved.example")'),
      run.stdout,
    );
  });

  it("stops every run, --help among them, with exit code 1, naming the setting, when config-example.json leaves one out", () => {
    const { rpcUrl, ...rest } = COMMITTED_SHIPPED;
    assert.equal(typeof rpcUrl, "string");
    const run = runScriptCopy({
      shippedText: JSON.stringify(rest),
      configText: "{}",
      args: ["--help"],
    });
    assert.equal(run.status, 1);
    assert.equal(run.stdout, "");
    assert.equal(
      run.stderr,
      "Error: config-example.json → rpcUrl is missing\n",
    );
  });
});
