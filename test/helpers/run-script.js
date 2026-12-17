/**
 * Runs bin/end-user/x1-validator-fetch-total-earnings.js, the real script, in a child
 * process against stand-ins, and reads what it wrote; and starts the two
 * stand-ins a run asks, a stand-in X1 endpoint and a stand-in GeckoTerminal
 * with the hourly candles a test describes (`startStandIns`, `hourOf`,
 * `flatCandles`).
 * @module test/helpers/run-script
 *
 * The script runs in a temp folder of its own, removed afterwards, so it
 * writes nothing into the repo, with --output a file there, rewards.csv,
 * unless a test names another or none, and the folders and links a test
 * names made there. The user's config.json is written in a
 * folder of the test's own, inside that one, which `XDG_CONFIG_HOME`
 * names, laid out as the folder of the user's own files
 * (`./own-settings.js`), and the files of a user's that the clone may
 * hold at its top are hidden, so the run reads none of the owner's. That
 * config.json points its price lookup at a stand-in GeckoTerminal, and
 * --rpc-url points the run at a stand-in X1 endpoint, so the run asks
 * nothing outside the computer. `runScriptCopy` runs a copy of the script
 * instead, with shipped defaults of the test's own.
 */

import { execFile, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { parse } from "csv-parse/sync";
import { reportFiles } from "../../reports/report-files.js";
import { ownSettingsIn } from "./own-settings.js";
import { startStandInX1 } from "./stand-in-x1.js";
import {
  serveStandInGeckoTerminal,
  standInGeckoTerminal,
} from "./stand-in-gecko-terminal.js";

const execFileAsync = promisify(execFile);

/** The script under test. */
const SCRIPT = fileURLToPath(
  new URL(
    "../../bin/end-user/x1-validator-fetch-total-earnings.js",
    import.meta.url,
  ),
);

/** The repo's top folder. */
const REPO_TOP = fileURLToPath(new URL("../..", import.meta.url));

/** The folders of the script's code, from the repo's top, which a copy of it holds. */
const CODE_FOLDERS = Object.freeze(["bin", "settings", "reports", "rewards"]);

/**
 * Runs a copy of the script with shipped defaults of the test's own. The
 * script reads `config-example.json` at its own repo's top, a file git
 * keeps, so the copy is its code, `package.json` and the
 * `config-example.json` given, in a temp folder, with a link to the repo's
 * `node_modules`; it runs from a folder inside that one, with the user's
 * `config.json`, the text given, in a folder of the test's own there,
 * which `XDG_CONFIG_HOME` names. The temp folder is removed afterwards.
 *
 * @param {Object} run - The run
 * @param {string} run.shippedText - The copy's `config-example.json`
 * @param {string} run.configText - The user's `config.json`
 * @param {string[]} run.args - Its arguments
 * @returns {import('node:child_process').SpawnSyncReturns<string>} How it ended
 */
export function runScriptCopy({ shippedText, configText, args }) {
  const top = fs.mkdtempSync(
    path.join(os.tmpdir(), "x1-validator-analytics-copy-"),
  );
  const link = path.join(top, "node_modules");
  try {
    for (const folder of CODE_FOLDERS)
      fs.cpSync(path.join(REPO_TOP, folder), path.join(top, folder), {
        recursive: true,
      });
    fs.copyFileSync(
      path.join(REPO_TOP, "package.json"),
      path.join(top, "package.json"),
    );
    fs.writeFileSync(path.join(top, "config-example.json"), shippedText);
    fs.symlinkSync(path.join(REPO_TOP, "node_modules"), link, "dir");
    const dir = path.join(top, "run");
    fs.mkdirSync(dir);
    const own = ownSettingsIn(path.join(top, "config-home"), configText);
    return spawnSync(
      process.execPath,
      [
        path.join(
          top,
          "bin",
          "end-user",
          "x1-validator-fetch-total-earnings.js",
        ),
        ...args,
      ],
      {
        cwd: dir,
        encoding: "utf8",
        timeout: 30000,
        env: { ...process.env, ...own },
      },
    );
  } finally {
    if (fs.existsSync(link)) fs.unlinkSync(link);
    fs.rmSync(top, { recursive: true, force: true });
  }
}

/** The vote account the tests ask about: made up, a key no account on X1 is known to hold. */
export const VOTE_PUBKEY = "MadeUpVote111111111111111111111111111111111";

/** The reward each epoch pays, in lamports: 1.234567891 XNT, so an amount rounded to fewer than nine decimal places shows. */
export const REWARD_LAMPORTS = 1234567891;

/** An hour, in seconds. */
export const HOUR = 3600;

/** The stand-in chain's time, unless a test gives another: 12:00 UTC on 2026-11-10. */
export const NOW_SECONDS = Date.UTC(2026, 10, 10, 12, 0, 0) / 1000;

/**
 * The open time of the hourly candle that holds a time.
 *
 * @param {number} seconds - The time, in unix seconds
 * @returns {number} The hour's start, in unix seconds
 */
export function hourOf(seconds) {
  return Math.floor(seconds / HOUR) * HOUR;
}

/**
 * Hourly candles at one price, from one hour to another.
 *
 * @param {number} fromHour - The first candle's open time
 * @param {number} toHour - The last candle's open time
 * @param {number} price - Each candle's price
 * @returns {Array<Array<number>>} The candles, as [open time, price]
 */
export function flatCandles(fromHour, toHour, price) {
  const candles = [];
  for (let open = fromHour; open <= toHour; open += HOUR)
    candles.push([open, price]);
  return candles;
}

/**
 * Starts the two stand-ins: an X1 endpoint whose vote account is paid
 * `REWARD_LAMPORTS` each epoch, at `NOW_SECONDS` unless the chain's settings
 * give another time, and a GeckoTerminal.
 *
 * @param {Object} chainSettings - The stand-in chain's settings, beyond the vote account, reward and time
 * @param {function(Object): Object} marketFor - Makes the stand-in GeckoTerminal's market from the chain's settings
 * @returns {Promise<{x1: Object, gecko: Object, server: Object, close: function(): Promise<void>}>} The stand-ins
 */
export async function startStandIns(chainSettings, marketFor) {
  const x1 = await startStandInX1({
    votePubkey: VOTE_PUBKEY,
    rewardLamports: REWARD_LAMPORTS,
    nowSeconds: NOW_SECONDS,
    ...chainSettings,
  });
  const gecko = standInGeckoTerminal(marketFor(x1.chain));
  const server = await serveStandInGeckoTerminal(gecko);
  return {
    x1,
    gecko,
    server,
    close: async () => Promise.all([x1.close(), server.close()]),
  };
}

/**
 * Whether a path is a file, not a folder, as a test may make at a path
 * the script would write, and not a link that leads nowhere.
 *
 * @param {string} place - The path
 * @returns {boolean} Whether it is a file
 */
function isFile(place) {
  return fs.statSync(place, { throwIfNoEntry: false })?.isFile() === true;
}

/**
 * Reads a csv the script wrote, if it wrote it.
 *
 * @param {string} file - The file
 * @returns {Array<Object>|null} Its rows, by column name, or null when there is no such file
 */
function readCsv(file) {
  if (!isFile(file)) return null;
  return parse(fs.readFileSync(file, "utf8"), {
    bom: true,
    columns: true,
    skip_empty_lines: true,
  });
}

/**
 * Reads a json file the script wrote, if it wrote it.
 *
 * @param {string} file - The file
 * @returns {*} Its contents, or null when there is no such file
 */
function readJson(file) {
  return isFile(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}

/**
 * Runs the script once and reads its output files.
 *
 * @param {Object} run - The run
 * @param {string} run.rpcUrl - The stand-in X1 endpoint's url
 * @param {string} [run.geckoTerminalUrl] - The stand-in GeckoTerminal's url, which the user's config.json names
 * @param {string[]} [run.args=[]] - Arguments beyond --rpc-url, --vote-pubkey and --output
 * @param {?string} [run.output="rewards.csv"] - The --output given, a path read from the folder it runs in, or null for none
 * @param {Object} [run.config={}] - Settings for the user's config.json beyond the stand-in GeckoTerminal's url
 * @param {string} [run.configText] - The user's config.json, written as given in place of the settings, for a file that is not JSON
 * @param {number} [run.timeoutMs=0] - How long the run may take before it is stopped, in milliseconds; 0 for no limit
 * @param {string[]} [run.folders=[]] - The folders made in the folder it runs in
 * @param {Object<string, string>} [run.links={}] - Links made in the folder it runs in, after its folders, each at its path, to the path it names, which removing the folder it runs in leaves alone
 * @param {Object<string, string>} [run.env={}] - Environment variables for the run beyond the test's own, such as TZ, which sets this computer's time zone as Node reads it
 * @returns {Promise<{code: number, killed: boolean, stdout: string, stderr: string, rows: ?Array<Object>,
 *   analytics: ?Array<Object>, json: ?Object, analyticsJson: ?Array<Object>}>} How it ended, whether it was
 *   stopped for taking too long, and what it wrote: the main CSV, at --output, and the files beside it
 *   (`reportFiles`), each null when it is not there
 */
export async function runScript({
  rpcUrl,
  geckoTerminalUrl,
  args = [],
  output = "rewards.csv",
  config = {},
  configText,
  timeoutMs = 0,
  folders = [],
  links = {},
  env = {},
}) {
  const dir = fs.mkdtempSync(
    path.join(os.tmpdir(), "x1-validator-analytics-test-"),
  );
  try {
    for (const folder of folders)
      fs.mkdirSync(path.join(dir, folder), { recursive: true });
    for (const [link, target] of Object.entries(links))
      fs.symlinkSync(target, path.join(dir, link));
    const own = ownSettingsIn(
      path.join(dir, "config-home"),
      configText ??
        JSON.stringify({ geckoTerminalApiUrl: geckoTerminalUrl, ...config }),
    );
    const argv = [
      SCRIPT,
      "--rpc-url",
      rpcUrl,
      "--vote-pubkey",
      VOTE_PUBKEY,
      ...(output === null ? [] : ["--output", output]),
      ...args,
    ];
    let ended;
    try {
      ended = {
        code: 0,
        killed: false,
        ...(await execFileAsync(process.execPath, argv, {
          cwd: dir,
          timeout: timeoutMs,
          env: { ...process.env, ...own, ...env },
        })),
      };
    } catch (error) {
      ended = {
        code: error.code ?? 1,
        killed: error.killed === true,
        stdout: error.stdout ?? "",
        stderr: error.stderr ?? String(error),
      };
    }
    return { ...ended, ...readReports(dir, output) };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Reads the reports a run wrote: the main CSV, at --output, and each file
 * beside it (`reportFiles`).
 *
 * @param {string} dir - The folder the run ran in
 * @param {?string} output - The --output given, a path read from that folder, or null for none
 * @returns {{rows: ?Array<Object>, analytics: ?Array<Object>, json: ?Object, analyticsJson: ?Array<Object>}}
 *   Each file's contents, or null when it is not there
 */
function readReports(dir, output) {
  if (output === null)
    return { rows: null, analytics: null, json: null, analyticsJson: null };
  const main = path.resolve(dir, output);
  const files = reportFiles(main);
  return {
    rows: readCsv(main),
    analytics: readCsv(files.analyticsCsv),
    // An --output that ends in .json, taken without --json, is the main
    // CSV at the full JSON's path
    json: files.fullJson === main ? null : readJson(files.fullJson),
    analyticsJson: readJson(files.analyticsJson),
  };
}

/**
 * A metric's value in the analytics csv.
 *
 * @param {Array<Object>} analytics - The analytics csv's rows
 * @param {string} name - The metric's name
 * @returns {string|undefined} Its value
 */
export function metric(analytics, name) {
  return analytics.find((row) => row.Metric === name)?.Value;
}
