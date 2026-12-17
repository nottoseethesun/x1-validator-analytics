/**
 * @fileoverview
 * Module for exporting full data as a JSON file, which the script writes
 * when its --json flag is set. Also exports a separate analytics JSON
 * mirroring the analytics CSV. A reward with no XNT price has a price and
 * value of null. The writer writes only the files its caller names, and
 * prints nothing; the script writes both beside the file its `--output`
 * names (`reports/report-files.js`), and prints where.
 */

import fs from "fs";
import { analyticsMetrics } from "./summary.js";

/**
 * The path, from the folder it ran in, that the script wrote the full
 * data JSON to in version 1.0.0, which exported it. It is kept, as it
 * was, so that a program of one's own that imports it works as before;
 * the script now writes the JSON beside the file its `--output` names
 * (`reports/report-files.js`).
 */
export const FULL_JSON = "output/json/xnt_rewards.json";

/**
 * The path, from the folder it ran in, that the script wrote the
 * analytics JSON to in version 1.0.0, kept as `FULL_JSON` is.
 */
export const ANALYTICS_JSON = "output/json/xnt_rewards_analytics.json";

/**
 * Writes the full data and the analytics as JSON files.
 *
 * @param {Array} rows - The report's rows (`rewardRows` in rewards/rewards.js), oldest first.
 * @param {Object} summary - The run's summary (`summarizeRewards` in summary.js).
 * @param {Object} chain - What the chain said about the vote account.
 * @param {number} chain.currentEpoch - Current chain epoch.
 * @param {number} chain.firstRewardEpoch - The lowest epoch among the rewards kept: those the summary counts.
 * @param {Object} paths - Where to write them.
 * @param {string} paths.fullPath - Path to the full data JSON file.
 * @param {string} paths.analyticsPath - Path to the analytics JSON file.
 */
export function writeJsonExport(
  rows,
  summary,
  { currentEpoch, firstRewardEpoch },
  { fullPath, analyticsPath },
) {
  // 1. Full data JSON
  const fullJsonData = {
    metadata: {
      generatedAt: new Date().toISOString(),
      currentEpoch,
      firstRewardEpoch,
      totalEpochsProcessed: summary.totalEpochsProcessed,
      epochsWithoutReward: summary.epochsWithoutReward,
      failedEpochs: summary.failedEpochs,
      lowEpochFailures: summary.lowEpochFailures,
      unexpectedFailures: summary.unexpectedFailures,
      expectedEpochs: summary.expectedEpochs,
      epochsWithRewards: summary.epochsWithRewards,
      rewardsWithoutPrice: summary.rewardsWithoutPrice,
      percentageWithRewards: summary.percentageWithRewards,
      percentageExpectedWithRewards: summary.percentageExpectedWithRewards,
    },
    summary: {
      dateRange: summary.dateRange,
      window: summary.window,
      daysCovered: summary.days,
      totalXNTEarned: summary.totalXnt,
      averageDailyXNT: summary.averageDailyXnt,
      averagePerEpochXNT: summary.averagePerEpochXnt,
      percentageOfExpectedEpochsWithRewards:
        summary.percentageExpectedWithRewards +
        "% (from the first reward on, less failed queries)",
      epochsWithoutReward: summary.epochsWithoutReward,
      failedEpochQueries: summary.failedEpochs,
      unexpectedFailedEpochQueries:
        summary.unexpectedFailures + " (outside epochs 0 to 15)",
      earlyEpochFailuresExpectedFromRollback: summary.lowEpochFailures,
    },
    rewards: rows.map((r) => ({
      epoch: r.epoch,
      rewardDate: r.rewardDate,
      xntAmount: r.xntAmount,
      cumulativeXNT: r.cumulativeXNT,
      priceUSD: r.priceUSD,
      valueUSD: r.valueUSD,
      cumulativeUSD: r.cumulativeUSD,
    })),
  };

  fs.writeFileSync(fullPath, JSON.stringify(fullJsonData, null, 2) + "\n");

  // 2. Analytics-only JSON - exact mirror of CSV
  const analyticsData = analyticsMetrics(summary).map(([Metric, Value]) => ({
    Metric,
    Value,
  }));

  fs.writeFileSync(
    analyticsPath,
    JSON.stringify(analyticsData, null, 2) + "\n",
  );
}
