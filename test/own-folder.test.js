/**
 * Tests of the folder of the user's own files (`settings/own-folder.js`):
 * the project's folder in the home folder, which crypto-price-fetchers'
 * `settingsFolder` gives, and the user's `config.json` there. Each test
 * hands the functions an environment of its own, so none reads this
 * process's, and no folder is made.
 * @module test/own-folder.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { ownFolder, ownSettingsFile } from "../settings/own-folder.js";

describe("the folder of the user's own files", () => {
  it("is x1-validator-analytics in the folder XDG_CONFIG_HOME names, when it names one by its full path", () => {
    assert.equal(
      ownFolder({ XDG_CONFIG_HOME: "/srv/settings" }),
      path.join("/srv/settings", "x1-validator-analytics"),
    );
  });

  it("is x1-validator-analytics in ~/.config when XDG_CONFIG_HOME names no folder, or one by a relative path, which the XDG Base Directory Specification says to ignore", () => {
    const home = path.join(os.homedir(), ".config", "x1-validator-analytics");
    for (const environment of [{}, { XDG_CONFIG_HOME: "settings" }])
      assert.equal(ownFolder(environment), home);
  });

  it("holds the user's config.json at its top", () => {
    assert.equal(
      ownSettingsFile({ XDG_CONFIG_HOME: "/srv/settings" }),
      path.join("/srv/settings", "x1-validator-analytics", "config.json"),
    );
  });
});
