import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Disable expired bundle campaigns every 10 minutes.
// This ensures Convex subscriptions re-evaluate when a campaign's endDate
// passes, because the document change (enabled → false) triggers updates
// for all clients subscribed to active-campaign queries.
crons.interval(
  "disable expired bundle campaigns",
  { minutes: 10 },
  internal.bundleCampaigns.disableExpiredCampaigns,
  {},
);

// Safety net for offer campaigns. Each reconciliation books the next one at the
// exact moment a campaign starts or ends, so this daily run only matters if
// that chain is ever broken (a deploy that drops the scheduled job, say). It
// was every five minutes until that alone read 2.2 GB in a month and got the
// free-plan deployment disabled.
crons.interval(
  "reconcile offer campaigns",
  { hours: 24 },
  internal.promoCampaigns.reconcileCampaigns,
  {},
);

export default crons;
