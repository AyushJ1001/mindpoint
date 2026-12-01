#!/usr/bin/env node

// Checks production Convex usage against early-warning thresholds.
//
// Convex usage limits accept only whole gigabytes for database reads, and 1 GB
// is the free plan's whole monthly allowance, so Convex cannot warn early on
// the metric that disabled production in November 2026 (see PR #292). This
// script fills that gap. A daily scheduled check runs it.
//
// Needs a logged-in Convex user (`npx convex login`); deploy keys cannot read
// team usage.
//
// Exit 0: under every threshold. Exit 1: a threshold was crossed.
// Exit 2: usage could not be read.
//
// Override thresholds with DAY_DB_GB, MONTH_DB_GB and MONTH_CALLS.

const { execFileSync } = require("node:child_process");
const path = require("node:path");

const DEPLOYMENT = process.env.CONVEX_USAGE_DEPLOYMENT ?? "cheery-ant-881";
const DAY_DB_GB = Number(process.env.DAY_DB_GB ?? 0.05);
const MONTH_DB_GB = Number(process.env.MONTH_DB_GB ?? 0.5);
const MONTH_CALLS = Number(process.env.MONTH_CALLS ?? 500_000);

function readUsage() {
  try {
    const output = execFileSync(
      "npx",
      ["-y", "convex@latest", "deployment", "usage", "--json", "--deployment", DEPLOYMENT],
      {
        cwd: path.join(__dirname, ".."),
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        timeout: 120_000,
      },
    );
    const usage = JSON.parse(output);
    // Totals are only complete once Convex has finished seeding them; a
    // partial reading would look healthy, so report it as unreadable.
    if (usage.seedStatus !== "complete") {
      console.error(
        `ERROR: Convex usage is incomplete (seedStatus: ${usage.seedStatus ?? "missing"}); try again later.`,
      );
      process.exit(2);
    }
    return usage.metrics;
  } catch {
    console.error(
      "ERROR: could not read Convex usage. Is Convex still logged in? Run: npx convex login",
    );
    process.exit(2);
  }
}

const metrics = readUsage();
const db = metrics.databaseIoGb.usage;
const calls = metrics.functionCalls.usage;
const count = (value) => Math.round(value).toLocaleString("en-US");

console.log(
  `Database reads: ${db.current_day.toFixed(4)} GB today (warn > ${DAY_DB_GB}), ` +
    `${db.current_month.toFixed(4)} GB this month (warn > ${MONTH_DB_GB}, free plan ~1 GB)`,
);
console.log(
  `Function calls: ${count(calls.current_day)} today, ${count(calls.current_month)} this month ` +
    `(warn > ${count(MONTH_CALLS)}, free plan 1M)`,
);

const crossed =
  db.current_day > DAY_DB_GB ||
  db.current_month > MONTH_DB_GB ||
  calls.current_month > MONTH_CALLS;
console.log(crossed ? "STATUS: WARNING" : "STATUS: OK");
process.exit(crossed ? 1 : 0);
