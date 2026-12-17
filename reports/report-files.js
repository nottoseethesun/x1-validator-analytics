/**
 * @fileoverview
 * The files a run of the script writes beside the main CSV file, which its
 * `--output` names: the summary, and, with `--json`, the JSON files, each
 * in the folder of `--output`, named from it. The user names one file, a
 * path read from the folder the script runs in, so a run in any folder
 * writes where the user chose, and runs with different `--output` files
 * keep their reports apart.
 *
 * The name of `--output` without its extension, such as `rewards-2026`
 * for `rewards-2026.csv`, names the rest: `rewards-2026-analytics.csv`,
 * the summary; `rewards-2026.json`, all of it as JSON; and
 * `rewards-2026-analytics.json`, the summary as JSON. Of these, only the
 * full JSON can be `--output` itself, when `--output` ends in `.json`,
 * which the script refuses with `--json`.
 */

import path from "node:path";

/**
 * The files a run writes beside the main CSV file.
 *
 * @param {string} output - The main CSV file, as `--output` names it
 * @returns {{analyticsCsv: string, fullJson: string, analyticsJson: string}}
 *   Each file's path, in the folder of `output`, read from the same folder
 *   `output` is
 */
export function reportFiles(output) {
  const { dir, name } = path.parse(output);
  return Object.freeze({
    analyticsCsv: path.join(dir, `${name}-analytics.csv`),
    fullJson: path.join(dir, `${name}.json`),
    analyticsJson: path.join(dir, `${name}-analytics.json`),
  });
}
