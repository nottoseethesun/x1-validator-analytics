/**
 * @fileoverview
 * Module for writing CSV files: main per-epoch rewards CSV (with cumulative columns)
 * and separate analytics summary CSV.
 *
 * Exports:
 * - writeMainCsv: Writes main rewards CSV with cumulative XNT/USD columns.
 * - writeAnalyticsCsv: Writes summary metrics CSV.
 *
 * All CSV files include a UTF-8 BOM (U+FEFF) for correct opening in LibreOffice/Excel,
 * and end with the newline csv-stringify writes after the last row. A reward with
 * no XNT price has empty price and value cells. Each writer writes only the file
 * its caller names, and prints nothing: the script prints where it wrote.
 */

import { stringify } from "csv-stringify/sync";
import fs from "fs";
import { analyticsMetrics } from "./summary.js";

/**
 * Writes the main per-epoch rewards CSV with cumulative columns.
 *
 * @param {Array} rows - The report's rows (`rewardRows` in rewards/rewards.js), oldest first.
 * @param {string} outputPath - Path to main CSV file.
 */
export function writeMainCsv(rows, outputPath) {
  const columns = [
    "Epoch",
    "Reward Date (UTC)",
    "XNT Amount",
    "Cumulative XNT",
    "XNT Price (USD)",
    "Value (USD)",
    "Cumulative USD",
  ];
  const data = [
    columns,
    ...rows.map((r) => [
      r.epoch,
      r.rewardDate,
      r.xntAmount,
      r.cumulativeXNT,
      r.priceUSD ?? "",
      r.valueUSD ?? "",
      r.cumulativeUSD,
    ]),
  ];

  const csvContent = stringify(data);
  fs.writeFileSync(outputPath, "﻿" + csvContent, "utf8");
}

/**
 * The path, from the folder it ran in, that the script wrote the summary
 * to in version 1.0.0, which exported it. It is kept, as it was, so that
 * a program of one's own that imports it works as before; the script now
 * writes the summary beside the file its `--output` names
 * (`reports/report-files.js`).
 */
export const ANALYTICS_CSV = "output/csv/xnt_rewards_analytics.csv";

/**
 * Writes the summary analytics CSV with all metrics.
 *
 * @param {Object} summary - The run's summary (`summarizeRewards` in summary.js).
 * @param {string} analyticsPath - Path to analytics CSV file.
 */
export function writeAnalyticsCsv(summary, analyticsPath) {
  const csvContent = stringify([
    ["Metric", "Value"],
    ...analyticsMetrics(summary),
  ]);
  fs.writeFileSync(analyticsPath, "﻿" + csvContent, "utf8");
}
