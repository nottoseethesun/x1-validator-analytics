/**
 * The system test of the npm package, on a fresh Ubuntu in a container of
 * LXD: the gate passes in a copy of the repo; the package `npm pack` makes
 * installs as the commands of the computer, by `npm install --global`,
 * each of which answers `--help` in a folder of the user's own, the unlock
 * script it installs keeps a password for the key manager, and none writes
 * in the package's own folder; and it installs as a dependency of a new
 * project, every package from npm's registry and none with an install
 * script waiting on its review, and there, the examples of
 * docs/run-programmatically.md that ask nothing outside the computer, a
 * window of time and the reports, run and print what the doc shows. When
 * npm's registry has the package, a second fresh container installs the
 * version the registry gives as `latest`, by
 * `npm install x1-validator-analytics` in a new project; the same examples
 * run there, and each command that version gives, none before 1.1.0,
 * answers `--help`. npm is the major version CI installs.
 * @module test/system/lxd-package.test
 *
 * It runs only when asked for by name, by `npm run test:system`, never in
 * `npm run check` or in CI (docs/publish-to-npm.md): it takes what a fresh
 * install takes from outside the computer, Ubuntu's image, Node from
 * nodejs.org unless nvm has downloaded it, the packages from npm's
 * registry, and what the gate downloads, and its steps run far past the
 * minute every other test has. The steps are those of crypto-price-fetchers'
 * lib/lxd-system-test.js. LXD runs on Linux alone, for a user it lets run
 * containers; where it cannot run one, the test prints a line that says so
 * and why, and is skipped.
 */

import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  GUEST_USER,
  asUser,
  copyRepo,
  installNode,
  launch,
  lxdNotice,
  lxdUnavailable,
  mustRun,
  newestNode,
  notFromTheRegistry,
  npmMajorOf,
  remove,
  writingFile,
} from "crypto-price-fetchers/lib/lxd-system-test";

/** The package's name on npm. */
const PACKAGE = "x1-validator-analytics";

/** How long each step of setting a container up may take. */
const SET_UP_LIMIT_MS = 15 * 60_000;

/** How long the gate may take in the container, and `npm ci` before it. */
const GATE_LIMIT_MS = 40 * 60_000;

/** How long an install of the package may take, with the runs of its examples after it. */
const INSTALL_LIMIT_MS = 15 * 60_000;

/** How long deleting a container may take. */
const REMOVE_LIMIT_MS = 2 * 60_000;

/** The container's user's home. */
const HOME = GUEST_USER.home;

/** The copy of the repo in the container. */
const GUEST_REPO = `${HOME}/${PACKAGE}`;

/** The folder of the container that the package's archive is packed into. */
const GUEST_PACKS = `${HOME}/packs`;

/** Where `npm install --global` puts the package in the container, under the user's global prefix (`installNode`). */
const GUEST_GLOBAL_PACKAGE = `${HOME}/.npm-global/lib/node_modules/${PACKAGE}`;

/** A folder of the container's user's own, where the commands run. */
const GUEST_WORK = `${HOME}/work`;

/** The command that sources the unlock script the package installed, by its path. */
const UNLOCK = `source "$(npm root --global)/${PACKAGE}/bin/unlock-api-keys.sh"`;

/** The doc whose examples run in the container. */
const DOC = "docs/run-programmatically.md";

/** The uses of the doc whose examples ask nothing outside the computer. */
const OFFLINE_USES = Object.freeze([
  "A Window of Time",
  "Rows, the Summary and the Reports",
]);

/** A block of JavaScript in the doc, with its code. */
const JS_BLOCK = /```js\n([\s\S]*?)```/;

/** A block of what the doc shows a program prints. */
const TEXT_BLOCK = /```text\n([\s\S]*?)```/;

/**
 * The repo's top folder here.
 *
 * @returns {string} Its path
 */
function repoTop() {
  return path.resolve(import.meta.dirname, "..", "..");
}

/**
 * The archive `npm pack` makes of the package, in the container.
 *
 * @returns {string} Its path
 */
function guestArchive() {
  const { version } = JSON.parse(
    fs.readFileSync(path.join(repoTop(), "package.json"), "utf8"),
  );
  return `${GUEST_PACKS}/${PACKAGE}-${version}.tgz`;
}

/**
 * The example of each use the doc shows that asks nothing outside the
 * computer: its code, and what the doc shows it prints.
 *
 * @returns {Array<{use: string, code: string, printed: string}>} The examples
 */
function offlineExamples() {
  const doc = fs.readFileSync(path.join(repoTop(), DOC), "utf8");
  return OFFLINE_USES.map((use) => {
    const part = doc
      .split("\n## ")
      .find((section) => section.startsWith(`${use}\n`));
    assert.ok(part !== undefined, `${DOC} shows no use "${use}"`);
    return {
      use,
      code: part.match(JS_BLOCK)[1],
      printed: part.match(TEXT_BLOCK)[1],
    };
  });
}

/**
 * Runs a command in the container as its user, and throws when it fails.
 *
 * @param {string} container - The container
 * @param {string[]} command - The command and its arguments
 * @param {{cwd?: string, limitMs: number}} options - The folder it runs in, the user's home unless named, and how long it may take
 * @returns {Promise<string>} What it printed as its output
 */
function asTheUser(container, command, { cwd = HOME, limitMs }) {
  return mustRun(command.join(" "), "lxc", asUser(container, command, cwd), {
    limitMs,
  });
}

/**
 * Sets a container up: launched, with the newest release of this
 * computer's major version of Node, and npm of the repo's major version.
 *
 * @param {string} container - The container
 * @param {number} limitMs - How long each step may take
 * @returns {Promise<void>}
 */
async function setUp(container, limitMs) {
  await launch(container, limitMs);
  const version = await newestNode(process.versions.node.split(".")[0]);
  const npmMajor = npmMajorOf(repoTop());
  await installNode(container, { version, npmMajor, limitMs });
}

/**
 * The commands package.json's `bin` gives, by name.
 *
 * @param {?Object<string, string>} bin - The `bin` of a package.json, which a version that gives no command, such as 1.0.0, lacks
 * @returns {string[]} The commands' names
 */
function commandsOf(bin) {
  return bin === undefined ? [] : Object.keys(bin);
}

/**
 * Installs the package from the archive as the commands of the container,
 * by `npm install --global`, and runs them in a folder of the user's own:
 * each answers `--help`; the unlock script the package installed, sourced
 * by its path, answers `--help`, and keeps a password piped in for the
 * key manager, whose message names its command; and none writes anything
 * in the package's own folder.
 *
 * @param {string} container - The container
 * @returns {Promise<void>}
 */
async function installAndRunCommands(container) {
  const limitMs = INSTALL_LIMIT_MS;
  const user = (command, cwd = GUEST_WORK) =>
    asTheUser(container, command, { cwd, limitMs });
  await user(["mkdir", "-p", GUEST_WORK], HOME);
  await user(["npm", "install", "--global", guestArchive()]);
  const listing = ["find", GUEST_GLOBAL_PACKAGE, "-printf", "%P %s %T@\\n"];
  const before = await user(listing);
  const { bin } = JSON.parse(
    fs.readFileSync(path.join(repoTop(), "package.json"), "utf8"),
  );
  for (const command of commandsOf(bin)) {
    const help = await user([command, "--help"]);
    assert.ok(help.startsWith(`Usage: ${command} `), `${command}: ${help}`);
  }
  assert.match(
    await user(["bash", "-c", `${UNLOCK} --help`]),
    /^Usage: source /,
  );
  const keeping = [
    "bash",
    "-c",
    `${UNLOCK} && ${PACKAGE}-api-keys check-password`,
  ];
  const kept = await mustRun(
    "Keeping a password with the unlock script the package installed",
    "lxc",
    asUser(container, keeping, GUEST_WORK),
    { limitMs, input: "a stand-in password\n" },
  );
  assert.match(
    kept,
    new RegExp(
      `No api key is saved in \\S+ yet; ${PACKAGE}-api-keys saves them with this password\\.\\n$`,
    ),
  );
  assert.equal(await user(listing), before);
}

/**
 * In a new project of the container, installs the package from where it
 * is named, checks that every package came from npm's registry but the
 * package itself when it comes from an archive, and that none has an
 * install script waiting on its review, then runs each example
 * that asks nothing outside the computer and checks that it prints what
 * the doc shows.
 *
 * @param {string} container - The container
 * @param {string} from - What `npm install` is given: the archive, or the package's name
 * @returns {Promise<void>}
 */
async function installAndRunExamples(container, from) {
  const project = `${HOME}/project`;
  const limitMs = INSTALL_LIMIT_MS;
  const user = (command) =>
    asTheUser(container, command, { cwd: project, limitMs });
  await asTheUser(container, ["mkdir", "-p", project], { limitMs });
  await user(["npm", "init", "-y"]);
  await user(["npm", "install", from]);
  const lock = JSON.parse(await user(["cat", "package-lock.json"]));
  const archived = `${PACKAGE} from file:`;
  assert.deepEqual(
    notFromTheRegistry(lock).filter((entry) => !entry.startsWith(archived)),
    [],
  );
  assert.match(
    await user(["npm", "install-scripts", "ls"]),
    /No packages with unreviewed install scripts\./,
  );
  for (const { use, code, printed } of offlineExamples()) {
    const file = `${project}/${use.replaceAll(/\W+/g, "-")}.mjs`;
    await user(writingFile(file, code));
    assert.equal(await user(["node", file]), printed, use);
  }
}

/** Why LXD cannot run a container here, or null when it can. */
const UNAVAILABLE = lxdUnavailable();

if (UNAVAILABLE !== null) {
  console.log(lxdNotice(`The LXD test of ${PACKAGE}'s package`, UNAVAILABLE));
}

/**
 * The version npm's registry gives as the package's `latest`, or null
 * when it has none, as before the package's first release.
 *
 * @returns {?string} The version
 */
function registryLatest() {
  const view = spawnSync("npm", ["view", PACKAGE, "version"], {
    encoding: "utf8",
  });
  return view.status === 0 && view.stdout.trim() !== ""
    ? view.stdout.trim()
    : null;
}

/** The registry's latest version, asked only where LXD can run the test. */
const LATEST = UNAVAILABLE === null ? registryLatest() : null;

describe(
  "the package, on a fresh Ubuntu in a container of LXD",
  { skip: UNAVAILABLE ?? false },
  () => {
    const container = `${PACKAGE}-test-${process.pid}`;

    before(
      async () => {
        const limitMs = SET_UP_LIMIT_MS;
        await setUp(container, limitMs);
        const guestFolder = GUEST_REPO;
        await copyRepo(container, { repoTop: repoTop(), guestFolder, limitMs });
        await asTheUser(container, ["mkdir", "-p", GUEST_PACKS], { limitMs });
        const pack = [
          "npm",
          "pack",
          "--ignore-scripts",
          "--pack-destination",
          GUEST_PACKS,
        ];
        await asTheUser(container, pack, { cwd: GUEST_REPO, limitMs });
      },
      { timeout: 4 * SET_UP_LIMIT_MS },
    );

    after(() => remove(container), { timeout: REMOVE_LIMIT_MS });

    it(
      "passes the gate, npm run check, in a copy of the repo, after npm ci",
      { timeout: GATE_LIMIT_MS },
      async () => {
        const options = { cwd: GUEST_REPO, limitMs: GATE_LIMIT_MS };
        await asTheUser(container, ["npm", "ci"], options);
        await asTheUser(container, ["npm", "run", "check"], options);
      },
    );

    it(
      "installs from the archive npm packs as the commands of the computer, each answering --help, the unlock script it installs keeping a password for the key manager, and none writing in the package's own folder",
      { timeout: INSTALL_LIMIT_MS },
      () => installAndRunCommands(container),
    );

    it(
      "installs from the archive npm packs as a dependency of a new project, every other package from npm's registry and none with an install script waiting on its review, and runs the doc's examples that ask nothing outside, printing what the doc shows",
      { timeout: INSTALL_LIMIT_MS },
      () => installAndRunExamples(container, guestArchive()),
    );
  },
);

describe(
  `the version npm's registry gives as latest, installed by npm install ${PACKAGE} in a new project, on a fresh Ubuntu in a container of LXD`,
  {
    skip:
      UNAVAILABLE ??
      (LATEST === null ? `npm's registry has no ${PACKAGE} yet` : false),
  },
  () => {
    const container = `${PACKAGE}-registry-test-${process.pid}`;

    before(() => setUp(container, SET_UP_LIMIT_MS), {
      timeout: 3 * SET_UP_LIMIT_MS,
    });

    after(() => remove(container), { timeout: REMOVE_LIMIT_MS });

    it(
      "installs the registry's latest version, every package from npm's registry and none with an install script waiting on its review, runs the doc's examples that ask nothing outside, printing what the doc shows, and each command it gives answers --help",
      { timeout: INSTALL_LIMIT_MS },
      async () => {
        await installAndRunExamples(container, PACKAGE);
        const project = `${HOME}/project`;
        const user = (command) =>
          asTheUser(container, command, {
            cwd: project,
            limitMs: INSTALL_LIMIT_MS,
          });
        const manifest = `node_modules/${PACKAGE}/package.json`;
        const { version, bin } = JSON.parse(await user(["cat", manifest]));
        assert.equal(version, LATEST);
        for (const command of commandsOf(bin)) {
          const help = await user([`node_modules/.bin/${command}`, "--help"]);
          assert.ok(
            help.startsWith(`Usage: ${command} `),
            `${command}: ${help}`,
          );
        }
      },
    );
  },
);
