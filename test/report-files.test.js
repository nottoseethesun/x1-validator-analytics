/**
 * Tests of the files a run writes beside the main CSV file its `--output`
 * names (`reports/report-files.js`): each in the folder of `--output`,
 * named from its name without its extension.
 * @module test/report-files.test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { reportFiles } from "../reports/report-files.js";

describe("reportFiles", () => {
  it("names the summary, all of it as JSON and the summary as JSON from --output's name, in its folder", () => {
    assert.deepEqual(
      { ...reportFiles("output/rewards-2026.csv") },
      {
        analyticsCsv: "output/rewards-2026-analytics.csv",
        fullJson: "output/rewards-2026.json",
        analyticsJson: "output/rewards-2026-analytics.json",
      },
    );
  });

  it("keeps --output's path as it is given: a name alone, a path from a folder above, or a full path", () => {
    assert.equal(
      reportFiles("rewards.csv").analyticsCsv,
      "rewards-analytics.csv",
    );
    assert.equal(
      reportFiles("../taxes/rewards.csv").analyticsCsv,
      "../taxes/rewards-analytics.csv",
    );
    assert.equal(
      reportFiles("/home/owner/taxes/rewards.csv").fullJson,
      "/home/owner/taxes/rewards.json",
    );
  });

  it("drops only the last extension, and none from a name without one", () => {
    assert.equal(reportFiles("rewards.2026.csv").fullJson, "rewards.2026.json");
    assert.equal(reportFiles("rewards").analyticsCsv, "rewards-analytics.csv");
  });

  it("gives the full JSON as --output itself only for an --output that ends in .json", () => {
    assert.equal(reportFiles("rewards.json").fullJson, "rewards.json");
    for (const output of ["rewards.csv", "rewards", "rewards.json.csv"]) {
      const files = reportFiles(output);
      assert.ok(!Object.values(files).includes(output), output);
    }
  });
});
