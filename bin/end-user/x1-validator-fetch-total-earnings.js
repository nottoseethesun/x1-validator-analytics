#!/usr/bin/env node
/**
 * @fileoverview
 * Fetches inflation rewards for a specified vote account on the X1 blockchain (Solana fork)
 * from the previous completed epoch back to epoch 0 (full history by default), or within a
 * window of time, such as a tax year, prices each reward in USD at its own time, and
 * generates two CSVs: main per-epoch rewards (with cumulative columns) + separate analytics
 * summary. Optional JSON export available.
 *
 * @usage
 * `x1-validator-fetch-total-earnings --help`, the command the package installs, or
 * `node bin/end-user/x1-validator-fetch-total-earnings.js --help` in a clone, lists every
 * option, with examples of its common uses and its exit codes; the command line is
 * declared with commander, the package that parses command lines, in
 * `parseArguments` below. Installed, it runs in any folder: it finds the package's own files
 * from the path of its code, as settings/configLoader.js finds config-example.json one folder
 * above its own, and reads each path a user gives from the folder it runs in.
 *
 * @notes
 * - Processes from current-1 back to epoch 0 by default (full history); --epochs reads the
 *   last epochs only; --from and --to read the rewards whose blocks became final within a window
 *   of time, on the clock of --tz's zone, this computer's unless config.json's timeZone names
 *   another (settings/time-window.js, rewards/epochs.js).
 * - Reads each epoch's reward with getInflationReward, a method of the json-rpc api Solana
 *   defines, which X1 keeps.
 * - Per-epoch error handling: a failed query is skipped and counted, apart from an epoch the endpoint
 *   answers with no reward for the account, as it does for an epoch before the account began.
 * - Each request to the X1 endpoint gets its whole answer within requestTimeoutSeconds of
 *   config.json, 30 unless set, or counts as failed.
 * - Amounts are exact: XNT has nine decimal places, and every amount and XNT total keeps all nine.
 * - Each reward's price is XNT's in the USD stablecoin of the pool at liquidityPoolAddress, from
 *   GeckoTerminal's hourly candles: the close of the last candle that opened at or before the
 *   reward, less than a day before it (see rewards/xnt-price.js). GeckoTerminal's X1 candles start on
 *   2026-10-01, and its public api serves candles back to about 220 days ago: it answers a request
 *   only when its before-time is within the last 180 days, and a page reaches a thousand hourly
 *   candles back from that. A reward before either has empty price and value cells, with a
 *   warning; it never gets a stand-in price, and the USD totals leave it out. So does a reward
 *   in the hour not yet over, whose candle can still change, with a warning of its own: a run
 *   once the hour is over prices it.
 * - Main CSV includes "Cumulative XNT" and "Cumulative USD" running totals.
 * - Progress bar shown in quiet mode for long runs.
 * - --output, which is required, names the main CSV file, a path read from the folder the script
 *   runs in; the summary goes beside it, named from it (reports/report-files.js): for
 *   rewards.csv, rewards-analytics.csv.
 * - Optional JSON export, beside it too: rewards.json, with metadata, summary, and the full
 *   rewards array, and rewards-analytics.json, the summary.
 * - Before it asks the chain anything, the run checks that the folder of --output exists and
 *   takes a new file, and that neither --output nor a file it writes beside it is a folder, a
 *   link that leads nowhere or a file that cannot be written over; with --json, an --output
 *   that ends in .json, the name of the JSON file, is refused.
 * - CSV files include UTF-8 BOM for correct opening in LibreOffice/Excel.
 * - A failed query in epochs 0 to 15 is expected: X1's chain was rolled back early in its life, and its
 *   endpoint cannot give the rewards of some of those epochs, epoch 15 among them.
 * - The run reads final blocks only, and a reward falls in a window by when its block became final
 *   (rewards/finality.js).
 * - A reward's date is the block time of its effective slot, from getBlockTime(), written in UTC, or, for a
 *   reward whose block was made before the window's start but became final in it, the time it became final.
 *   A failed request for a block time is asked again twice, 2 seconds apart; when the chain still gives
 *   none, the run stops, naming the epoch.
 * - Settings come from the shipped defaults, config-example.json at the repo's top, with the user's
 *   config.json in the folder of the user's own files, ~/.config/x1-validator-analytics/, laid over them
 *   (see settings/configLoader.js and settings/own-folder.js). While the clone's top still holds a
 *   config.json, which no program reads now, every run but a help's stops, naming the program that
 *   moves it (tools/migration/clone-files.js).
 * - Requires Node 24 or later, as the repo's package.json says.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { Connection, PublicKey } from "@solana/web3.js";
import { Command, Option } from "commander";
import { endQuietlyWhenOutputCloses } from "crypto-price-fetchers/lib/closed-output";
import { checkConflicts } from "crypto-price-fetchers/lib/option-conflicts";
import {
  asWholeNumber,
  KINDS,
  kindParser,
} from "crypto-price-fetchers/lib/settings-schema";
import { fetchWithinTimeLimit } from "crypto-price-fetchers/lib/time-limited-fetch";
import {
  canonicalTimeZone,
  platformTimeZone,
} from "crypto-price-fetchers/lib/time-zone";
import { fileToWriteArgument } from "crypto-price-fetchers/lib/file-to-write";
import { leftInCloneStop } from "crypto-price-fetchers/util/migration/files-left-in-clone";
import moment from "moment";
import {
  loadConfig,
  readShippedSettings,
} from "../../settings/configLoader.js";
import { ownFolder } from "../../settings/own-folder.js";
import { PUBLIC_KEY, PUBLIC_KEY_FORMATS } from "../../settings/public-key.js";
import { computerTimeZone } from "../../settings/time-zone.js";
import {
  CLOCK_TIME,
  CLOCK_TIME_FORMATS,
  timeWindow,
  windowWords,
} from "../../settings/time-window.js";
import { writeMainCsv, writeAnalyticsCsv } from "../../reports/csvWriter.js";
import { writeJsonExport } from "../../reports/jsonWriter.js";
import { reportFiles } from "../../reports/report-files.js";
import { formatXnt } from "../../rewards/xnt-amount.js";
import { geckoTerminalSource, priceTimes } from "../../rewards/xnt-price.js";
import { rewardRows } from "../../rewards/rewards.js";
import { readEpochRewards } from "../../rewards/epochs.js";
import { countEpochs, summarizeRewards } from "../../reports/summary.js";

/**
 * Prices each reward at its own time, from GeckoTerminal's hourly candles.
 * A reward with no price is warned about, never given a stand-in price;
 * when GeckoTerminal cannot give the candles, no reward has a price.
 *
 * @param {Array<{timestamp: number}>} rewards - The rewards, each with its time in unix seconds: the time
 *   of the block that paid it, or, for a reward whose block was made before the window's start but became
 *   final in it, when it became final
 * @param {Object} source - Where and how GeckoTerminal is asked (`geckoTerminalSource`)
 * @returns {Promise<Array<number|null>>} Each reward's price in USD per XNT, or null where it has none
 */
async function lookUpPrices(rewards, source) {
  let found;
  try {
    found = await priceTimes(
      rewards.map((reward) => reward.timestamp),
      source,
    );
  } catch (e) {
    console.warn(
      `Warning: no XNT prices, since GeckoTerminal could not give them (${e.message}). ` +
        "Every price and value cell is empty, and the USD totals are 0.",
    );
    return rewards.map(() => null);
  }
  if (found.hourNotOver > 0) {
    console.warn(
      `Warning: ${found.hourNotOver} of ${rewards.length} rewards fall in the hour not yet over, whose candle can ` +
        "still change, so they have no XNT price: their price and value cells are empty, and the USD totals leave " +
        "them out. A run once the hour is over prices them.",
    );
  }
  const unpriced =
    found.prices.filter((price) => price === null).length - found.hourNotOver;
  if (unpriced > 0) {
    const earliest =
      found.earliestCandleSeconds === null
        ? "none"
        : moment
            .unix(found.earliestCandleSeconds)
            .utc()
            .format("YYYY-MM-DD HH:mm");
    console.warn(
      `Warning: ${unpriced} of ${rewards.length} rewards have no XNT price, since GeckoTerminal gave no ` +
        `hourly candle for pool ${source.pool} in the day before them (its earliest given: ${earliest} UTC; ` +
        "its public api serves candles back to about 220 days ago). Their price and value cells are empty, and the USD " +
        "totals leave them out.",
    );
  }
  return found.prices;
}

/** The files of a user's that the script reads, which a clone of an earlier version kept at its top (`tools/migration/clone-files.js`). */
const LEFT_IN_CLONE = Object.freeze(["config.json"]);

/** What the help says after the options: where the defaults come from, the window, examples, exit codes. */
const HELP_AFTER = `
The reports: --output names the main CSV file, a path read from the
folder the command runs in, in a folder that exists. The summary goes
beside it, named from it: for --output rewards-2026.csv,
rewards-2026-analytics.csv, and, with --json, rewards-2026.json and
rewards-2026-analytics.json too. A file already there is written over.
The examples run in the repo's top folder, and write in its output/
folder, where git keeps nothing but the folder, since the reports hold
your own data and the repo is public. Installed from npm, the command is
x1-validator-fetch-total-earnings, typed in any folder in place of node
bin/end-user/x1-validator-fetch-total-earnings.js, and --output is read
from that folder, as in x1-validator-fetch-total-earnings --vote-pubkey
<vote-account> --output rewards.csv.

The defaults of --rpc-url, --liquidity-pool-address, --verbose, --epochs
and --tz come from the settings: the shipped defaults in
config-example.json, beside the code, at the top of the clone or of the
installed package, with your config.json laid over
them, in ~/.config/x1-validator-analytics/, or in
x1-validator-analytics/ in the folder XDG_CONFIG_HOME names; --no-verbose
turns off a verbose the settings set, and a timeZone of null names this
computer's own zone. When config.json is refused, --help shows the
shipped defaults, and any other run stops: on a mistake in its options
when it has one, else on the file's problems. When config-example.json
is refused, every run stops on its problems, --help among them. While the
clone's top folder still holds a config.json, every run but --help stops,
naming node bin/migrate-to-config-under-home-dir.js, which moves it.

The window: a reward is kept when the block that paid it became final,
about 12 seconds after it was made, from --from to --to, both included,
read on the clock of --tz's zone. The reports date each reward by its
block's time in UTC, or, when its block was made before --from but
became final after it, by when it became final; the run prints a note
naming each reward that finality moves into or out of the window. A
date with its time holds a space, so it goes in quotes. A time the clock skips as it springs
forward starts the window at the first second after the jump, or ends
it at the last second before; a time it shows twice as it falls back
starts the window at the first and ends it at the second.

Examples:
  Every reward of a vote account, from its first epoch to the last one
  completed, written to output/rewards.csv, with the summary in
  output/rewards-analytics.csv:
    $ node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards.csv
  The rewards of the tax year 2026, from 2026-01-01 00:00:00 to
  2026-12-31 23:59:59 on this computer's clock:
    $ node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards-2026.csv --from 2026-01-01 --to 2026-12-31
  The same year on New York's clock, wherever the computer is:
    $ node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards-2026.csv --from 2026-01-01 --to 2026-12-31 --tz America/New_York
  From one date and time to another, each in quotes, in 24-hour time:
    $ node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards-q4.csv --from "2026-10-01 09:30:00" --to "2026-12-31 23:59:59"
  The last 20 epochs only, with each step logged:
    $ node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/last-20-epochs.csv --epochs 20 --verbose
  Every reward, with the JSON files too, output/rewards.json and
  output/rewards-analytics.json:
    $ node bin/end-user/x1-validator-fetch-total-earnings.js --vote-pubkey <vote-account> --output output/rewards.csv --json
  The same first run, through npm:
    $ npm start -- --vote-pubkey <vote-account> --output output/rewards.csv

Exit codes:
  0  the CSV files were written, or the account had no rewards in the
     epochs read; a reward query that failed is skipped, and the summary
     counts it, as unexpected outside epochs 0 to 15
  1  an option was wrong or missing, --from or --to came with --epochs,
     typed or set in config.json, the window holds no second, as when
     --from comes after --to, this computer's time zone is not one --tz
     takes and neither --tz nor config.json names one, an argument no
     option takes was given, such as a time typed after its date without
     quotes, a settings file was refused, the clone's top folder holds a
     config.json, the folder of --output does not exist or takes no new
     file, --output or a file the run writes beside it is a folder, a
     link that leads nowhere or a file that cannot be written over,
     --output ends in .json with --json, the vote account was not found,
     another request to the chain failed, the chain gave no block time
     for a reward or for the end of an epoch, the chain could not tell
     which slots were final by an end of the window, or when a reward's
     block became final, a file could not be written, or the program
     reading the output stopped reading before the files were written`;

/**
 * The parsers of the options that take a value, made from the kinds of
 * value `config.json`'s schema gives the same settings (`settings/configLoader.js`),
 * with crypto-price-fetchers' `kindParser`, so a typed value and the same
 * value in the file meet one rule, and `--output`'s, the file to write,
 * which no setting gives: crypto-price-fetchers' `fileToWriteArgument`.
 * A refusal names the option.
 */
const PARSE = Object.freeze({
  publicKey: kindParser(PUBLIC_KEY, (text) => text, PUBLIC_KEY_FORMATS),
  url: kindParser(KINDS.url),
  epochs: kindParser(KINDS.wholeAbove0, asWholeNumber),
  output: fileToWriteArgument,
  clockTime: kindParser(CLOCK_TIME, (text) => text, CLOCK_TIME_FORMATS),
  timeZone: kindParser(
    KINDS.timeZone,
    (text) => canonicalTimeZone(text) ?? text,
  ),
});

/** A time of day, as a time typed after its date without quotes reaches the command line: apart. */
const TIME_OF_DAY = /^\d\d:\d\d:\d\d$/;

/**
 * Refuses an argument no option takes. The command line lets such an
 * argument pass commander (`allowExcessArguments`), whose own refusal
 * cannot say how to mend it, so that this refusal can: a time typed after
 * its date without quotes, which the shell splits from it, gets words of
 * its own.
 *
 * @param {import('commander').Command} command - The command, parsed
 * @returns {void}
 */
function refuseStrayArguments(command) {
  const [stray] = command.args;
  if (stray === undefined) return;
  command.error(
    TIME_OF_DAY.test(stray)
      ? `error: unexpected argument '${stray}': a date with its time is one value, in quotes, as --to "2026-12-31 23:59:59"`
      : `error: unexpected argument '${stray}': the command line takes none but its options' values`,
    { exitCode: 1, code: "commander.excessArguments" },
  );
}

/**
 * The name of this computer's time zone as Node reads it, for the words
 * of the help and of a refusal.
 *
 * @returns {string} The name, or words saying Node cannot read one
 */
function computersZoneWords() {
  return computerTimeZone() ?? "which Node cannot read";
}

/**
 * The --tz option, whose default is config.json's timeZone, or, when that
 * is null, this computer's own zone, as crypto-price-fetchers'
 * `platformTimeZone` reads it, or null when that is none --tz takes,
 * which its help names.
 *
 * @param {Object} config - The settings (`loadConfig`)
 * @returns {Option} The option
 */
function timeZoneOption(config) {
  const option = new Option(
    "--tz <zone>",
    "the time zone on whose clock --from and --to are read, named in full, such as America/Chicago, or UTC; an abbreviation, such as CST, is refused",
  ).argParser(PARSE.timeZone);
  if (config.timeZone !== null) {
    return option.default(canonicalTimeZone(config.timeZone));
  }
  const computers = platformTimeZone();
  return option.default(
    computers,
    `this computer's, ${computers ?? computersZoneWords()}`,
  );
}

/**
 * Reads the command line, declared with commander.
 *
 * @param {Object} config - The settings (`loadConfig`), which give the defaults.
 * @param {string[]} [argv=process.argv] - The arguments, as `process.argv` holds them
 * @returns {{votePubkey: string, rpcUrl: string, liquidityPoolAddress: string, output: string, verbose: boolean, epochs: (number|null), from: (string|undefined), to: (string|undefined), tz: (string|null), json: boolean}} The options
 */
function parseArguments(config, argv = process.argv) {
  const command = new Command()
    .name("x1-validator-fetch-total-earnings")
    .description(
      "Reads every inflation reward an X1 vote account received, prices each in USD at its own time, " +
        "and writes them to the CSV file --output names, with running totals, and a summary beside it.",
    )
    // refuseStrayArguments, after the parse, refuses such an argument
    .allowExcessArguments()
    .requiredOption(
      "--vote-pubkey <pubkey>",
      "the vote account's public key (required)",
      PARSE.publicKey,
    )
    .requiredOption(
      "-o, --output <file>",
      "the main CSV file to write (required), in a folder that exists; the summary, and the JSON files, go beside it",
      PARSE.output,
    )
    .option(
      "--rpc-url <url>",
      "the X1 rpc endpoint to ask",
      PARSE.url,
      config.rpcUrl,
    )
    .option(
      "--liquidity-pool-address <address>",
      "the pool whose hourly candles on GeckoTerminal price XNT: one that pairs XNT with the USD stablecoin config.json's usdStablecoinAddress names",
      PARSE.publicKey,
      config.liquidityPoolAddress,
    )
    .option("-v, --verbose", "log each step", config.verbose)
    .option("--no-verbose", "log no step, whatever config.json sets")
    .option(
      "-n, --epochs <count>",
      "how many epochs to read, back from the last one completed; every epoch when unset; not with --from or --to",
      PARSE.epochs,
      config.epochs,
    )
    .addOption(
      new Option(
        "--from <time>",
        "the start of the window of time whose rewards to read: a date and time, YYYY-MM-DD HH:MM:SS in 24-hour time, in quotes, or a day, YYYY-MM-DD, from its 00:00:00; from the first epoch when unset",
      )
        .argParser(PARSE.clockTime)
        .conflicts("epochs"),
    )
    .addOption(
      new Option(
        "--to <time>",
        "the end of the window, its last second: a date and time, YYYY-MM-DD HH:MM:SS in 24-hour time, in quotes, or a day, YYYY-MM-DD, to its 23:59:59; up to the last epoch completed when unset",
      )
        .argParser(PARSE.clockTime)
        .conflicts("epochs"),
    )
    .addOption(timeZoneOption(config))
    .option(
      "--json",
      "also write all of it as JSON, and the summary, beside --output: for rewards.csv, rewards.json and rewards-analytics.json",
      false,
    )
    .addHelpText("after", HELP_AFTER)
    .parse(argv);
  refuseStrayArguments(command);
  checkConflicts(command, "config.json");
  return command.opts();
}

/**
 * The window of time whose rewards the run keeps, from --from, --to and
 * --tz, before the chain is asked anything.
 *
 * @param {Object} argv - The options (`parseArguments`)
 * @returns {?Object} The window (`timeWindow`), or null when neither --from nor --to is given
 * @throws {Error} When the window holds no second, or its zone, this computer's, is not one --tz takes
 */
function runWindow(argv) {
  if (argv.from === undefined && argv.to === undefined) return null;
  if (argv.tz === null) {
    throw new Error(
      `This computer's time zone, ${computersZoneWords()}, is not one --tz takes: name the zone with --tz, or with config.json's timeZone, such as America/Chicago, or UTC.`,
    );
  }
  return timeWindow({ from: argv.from, to: argv.to, zone: argv.tz });
}

/**
 * A fetch that gives up on a request whose answer has not arrived in full
 * within the time limit, for web3.js, which sends its requests with no
 * limit of its own: crypto-price-fetchers' `fetchWithinTimeLimit`, which
 * names the endpoint when the time runs out.
 *
 * @param {number} limitSeconds - How long a request may take, in seconds: config.json's requestTimeoutSeconds, a whole number from 1 to 2147483, as its schema holds it
 * @returns {function(string, Object=): Promise<Response>} The fetch
 */
function fetchWithTimeLimit(limitSeconds) {
  return (url, options) =>
    fetchWithinTimeLimit(url, options, {
      timeoutMs: limitSeconds * 1000,
      name: `The X1 endpoint at ${url}`,
    });
}

/**
 * Creates and returns a Solana Connection object, which asks for final
 * blocks, `finalized`, in each request that takes a commitment, and whose
 * requests each get their whole answer within the time limit or fail.
 *
 * @param {string} rpcUrl - The RPC endpoint URL.
 * @param {number} requestTimeoutSeconds - How long a request may take, in seconds.
 * @returns {Connection} Initialized Solana Connection.
 */
function createConnection(rpcUrl, requestTimeoutSeconds) {
  return new Connection(rpcUrl, {
    commitment: "finalized",
    fetch: fetchWithTimeLimit(requestTimeoutSeconds),
  });
}

/**
 * Retrieves and logs basic RPC health information if verbose mode is enabled.
 *
 * @param {Connection} connection - Solana connection instance.
 * @param {boolean} verbose - Whether to print detailed logs.
 * @returns {Promise<void>}
 */
async function logRpcHealth(connection, verbose) {
  if (!verbose) return;

  try {
    const epochInfo = await connection.getEpochInfo();
    console.log(`RPC Health - Current Epoch: ${epochInfo.epoch}`);
    console.log(`Absolute Slot: ${epochInfo.absoluteSlot}`);
    console.log(
      `Epoch Start Slot: ${epochInfo.absoluteSlot - epochInfo.slotIndex}`,
    );
  } catch (e) {
    console.error("RPC health check failed:", e.message);
  }
}

/**
 * Retrieves the current vote account balance and logs it in XNT.
 *
 * @param {Connection} connection - Solana connection instance.
 * @param {PublicKey} votePubkey - Vote account public key.
 * @returns {Promise<bigint>} Balance in lamports.
 */
async function getVoteBalance(connection, votePubkey) {
  const balanceLamports = BigInt(await connection.getBalance(votePubkey));
  console.log("Vote account balance:", formatXnt(balanceLamports), "XNT");
  return balanceLamports;
}

/**
 * Finds the vote account among the chain's current and delinquent ones, so
 * that a key that names none stops the run before it reads any epoch.
 *
 * @param {Connection} connection - Solana connection instance.
 * @param {PublicKey} votePubkey - Vote account public key.
 * @returns {Object} Vote account object.
 * @throws {Error} If vote account is not found.
 */
async function findVoteAccount(connection, votePubkey) {
  const voteAccounts = await connection.getVoteAccounts();
  const myVoteAccount = [
    ...voteAccounts.current,
    ...voteAccounts.delinquent,
  ].find((acc) => acc.votePubkey === votePubkey.toBase58());

  if (!myVoteAccount) {
    throw new Error(`Vote account not found: ${votePubkey.toBase58()}`);
  }

  return myVoteAccount;
}

/**
 * Fetches the current epoch number from the chain. web3.js gives it as a
 * BigInt; an epoch number is small, so it is counted as a number here.
 *
 * @param {Connection} connection - Solana connection instance.
 * @returns {Promise<number>} Current epoch number.
 */
async function getCurrentEpoch(connection) {
  const epochInfo = await connection.getEpochInfo();
  return Number(epochInfo.epoch);
}

/**
 * Prints the final summary statistics.
 *
 * @param {Object} summary - The run's summary (`summarizeRewards` in reports/summary.js).
 */
function printSummary(summary) {
  console.log("\nSummary:");
  console.log(`  Final date range: ${summary.dateRange}`);
  console.log(`  Window: ${summary.window}`);
  console.log(`  Days covered: ${summary.days}`);
  console.log(`  Total XNT earned: ${summary.totalXnt}`);
  console.log(`  Average $XNT earned per day: ${summary.averageDailyXnt}`);
  console.log(`  Total epochs processed: ${summary.totalEpochsProcessed}`);
  console.log(`  Total epochs with rewards: ${summary.epochsWithRewards}`);
  console.log(`  Epochs without a reward: ${summary.epochsWithoutReward}`);
  console.log(`  Rewards without an XNT price: ${summary.rewardsWithoutPrice}`);
  console.log(
    `  Percentage of Expected Epochs with Rewards (from the first reward on, less failed queries): ${summary.percentageExpectedWithRewards}%`,
  );
  console.log(`  Average $XNT per epoch: ${summary.averagePerEpochXnt}`);
  console.log(`  Failed epoch queries: ${summary.failedEpochs}`);
  console.log(
    `  Unexpected failed epoch queries: ${summary.unexpectedFailures} (outside epochs 0 to 15)`,
  );
  if (summary.lowEpochFailures > 0) {
    console.log(
      `  Note: ${summary.lowEpochFailures} failed queries in epochs 0 to 15 are expected: X1's chain was rolled back early in its life, and its endpoint cannot give the rewards of some of those epochs.`,
    );
  }
}

/**
 * Why the run cannot write a file beside --output, before it asks the
 * chain anything. --output itself is checked as commander parses it, by
 * crypto-price-fetchers' `fileToWriteArgument`: its folder exists and
 * takes a new file, and what is already at its path is no folder, link
 * that leads nowhere or file that cannot be written over. Each file the
 * run writes beside it (`reportFiles`), the summary, then, with --json,
 * the JSON files, is in that folder, and is checked the same way. With
 * --json, an --output that ends in .json, in any letter case, is refused,
 * since the full JSON would be written over it, or, where a file's name
 * is read in any letter case, as on macOS, be the same file.
 *
 * @param {{output: string, json: boolean}} argv - The options
 * @returns {?string} The message, or null when the run can write every
 *   file beside --output
 */
function unwritableReports(argv) {
  const files = reportFiles(argv.output);
  if (argv.json && path.extname(argv.output).toLowerCase() === ".json")
    return `option '-o, --output <file>' argument '${argv.output}' is invalid. With --json, the run writes all of it as JSON to ${files.fullJson}, so --output must not end in .json.`;
  const beside = [
    [files.analyticsCsv, "the summary"],
    ...(argv.json
      ? [
          [files.fullJson, "all of it as JSON"],
          [files.analyticsJson, "the summary as JSON"],
        ]
      : []),
  ];
  for (const [file, what] of beside) {
    try {
      fileToWriteArgument(file);
    } catch (error) {
      return `The run writes ${what} to ${file}, beside --output. ${error.message}`;
    }
  }
  return null;
}

/**
 * Main entry point: orchestrates the entire process.
 */
async function main() {
  const shipped = readShippedSettings();
  let config;
  let refused = null;
  try {
    config = loadConfig(shipped);
  } catch (error) {
    refused = error;
    config = shipped;
  }
  const argv = parseArguments(config);
  if (refused !== null) throw refused;
  const window = runWindow(argv);
  const unwritable = unwritableReports(argv);
  if (unwritable !== null) throw new Error(unwritable);
  // endQuietlyWhenOutputCloses ends a run whose output's reader stops
  // reading, as head does, with the exit code set so far: 1 until the
  // files are written, or the account is found to have no rewards
  process.exitCode = 1;

  const connection = createConnection(
    argv.rpcUrl,
    config.requestTimeoutSeconds,
  );
  const votePubkey = new PublicKey(argv.votePubkey);

  await logRpcHealth(connection, argv.verbose);
  await getVoteBalance(connection, votePubkey);

  await findVoteAccount(connection, votePubkey);

  const currentEpoch = await getCurrentEpoch(connection);

  const words = windowWords(window, argv.epochs);
  console.log(`Window: ${words}`);
  const { rewards, outcomes } = await readEpochRewards(
    connection,
    votePubkey,
    currentEpoch,
    {
      log: argv.verbose ? "steps" : "progress",
      maxEpochs: argv.epochs,
      window,
    },
  );

  if (rewards.length === 0) {
    process.exitCode = 0;
    console.log("No rewards found.");
    console.log("Tip: Check validator dashboard for credit history.");
    return;
  }

  // Sort oldest → newest
  rewards.sort((a, b) => a.timestamp - b.timestamp);

  const prices = await lookUpPrices(
    rewards,
    geckoTerminalSource({
      apiUrl: config.geckoTerminalApiUrl,
      network: config.geckoTerminalNetwork,
      pool: argv.liquidityPoolAddress,
      xntToken: config.xntTokenAddress,
      usdToken: config.usdStablecoinAddress,
    }),
  );

  // Amounts, prices, values and running totals, worked out once
  const rows = rewardRows(rewards, prices);
  const summary = summarizeRewards(rows, countEpochs(outcomes), words);

  // The JSON export names the lowest epoch among the rewards kept, those
  // the summary counts
  const firstRewardEpoch = Math.min(...rewards.map((reward) => reward.epoch));
  writeReports(rows, summary, { currentEpoch, firstRewardEpoch }, argv);
  process.exitCode = 0;
  printSummary(summary);
}

/**
 * Writes the reports, and prints where: the rows to the CSV file
 * `--output` names, the summary to the analytics CSV beside it, and, with
 * `--json`, both as JSON beside it too (`reportFiles`).
 *
 * @param {Array<Object>} rows - The report's rows (`rewardRows`), oldest first
 * @param {Object} summary - The run's summary (`summarizeRewards`)
 * @param {{currentEpoch: number, firstRewardEpoch: number}} chain - What the chain said about the vote account
 * @param {{output: string, json: boolean}} argv - The parsed options
 */
function writeReports(rows, summary, chain, argv) {
  const files = reportFiles(argv.output);
  writeMainCsv(rows, argv.output);
  console.log(
    `Main CSV written to: ${argv.output} (${rows.length} reward entries)`,
  );
  writeAnalyticsCsv(summary, files.analyticsCsv);
  console.log(`Analytics summary CSV written to: ${files.analyticsCsv}`);
  if (!argv.json) return;
  writeJsonExport(rows, summary, chain, {
    fullPath: files.fullJson,
    analyticsPath: files.analyticsJson,
  });
  console.log(`Full JSON export written to: ${files.fullJson}`);
  console.log(`Analytics JSON export written to: ${files.analyticsJson}`);
}

endQuietlyWhenOutputCloses();
const left = leftInCloneStop(
  process.argv,
  fileURLToPath(new URL("../..", import.meta.url)),
  LEFT_IN_CLONE,
  ownFolder(),
);
if (left === null) {
  main().catch((err) => {
    console.error("Error:", err.message);
    process.exit(1);
  });
} else {
  console.error(`Error: ${left}`);
  process.exitCode = 1;
}
