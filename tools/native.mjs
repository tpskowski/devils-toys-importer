// Explicit opt-in only. An author who installs the standalone executable
// can also use it through the old commands and the unchanged test suite.
import { spawnSync } from "node:child_process";
import path from "node:path";

export const native = process.env.DEVILS_TOYS_CAMPAIGN_BIN;
export function checkNative(root, systemRoot) {
  const args = ["campaign", "check", path.resolve(root), "--json"];
  if (systemRoot) args.push("--system", path.resolve(systemRoot));
  const result = spawnSync(native, args, { encoding: "utf8", maxBuffer: 16 * 1024 ** 2 });
  if (result.error) throw result.error;
  if (![0, 1].includes(result.status) || !result.stdout)
    throw new Error(result.stderr || "Native campaign checker did not return a report.");
  const report = JSON.parse(result.stdout);
  if (
    !Array.isArray(report.problems) ||
    !Array.isArray(report.notes) ||
    result.status !== Number(report.problems.length > 0)
  )
    throw new Error("Unexpected response from the native campaign checker. Check the version of devils-toys.");
  return report;
}

export function buildNative(args) {
  const result = spawnSync(native, ["campaign", "build", ...args], { stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status ?? 1;
}
