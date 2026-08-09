import { ensurePartitions } from "../db/partitions";
import { dropExpiredPartitions } from "../db/retention";

const HOUR_MS = 60 * 60 * 1000;

export function startScheduler(): void {
  runMaintenance();
  setInterval(runMaintenance, HOUR_MS);
}

async function runMaintenance(): Promise<void> {
  try {
    await ensurePartitions();
    await dropExpiredPartitions();
  } catch (err) {
    console.error("maintenance error:", err);
  }
}
