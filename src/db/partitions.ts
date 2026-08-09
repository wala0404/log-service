import { pool } from "./pool";

export async function ensurePartitions(
  daysBack = 3,
  daysForward = 3
): Promise<void> {
  for (let d = -daysBack; d <= daysForward; d++) {
    const day = new Date();
    day.setUTCHours(0, 0, 0, 0);
    day.setUTCDate(day.getUTCDate() + d);

    const next = new Date(day);
    next.setUTCDate(next.getUTCDate() + 1);

    const start = day.toISOString().slice(0, 10);
    const end   = next.toISOString().slice(0, 10);
    const name  = `logs_${start.replace(/-/g, "_")}`;

    await pool.query(`
      CREATE TABLE IF NOT EXISTS ${name}
      PARTITION OF logs
      FOR VALUES FROM ('${start}') TO ('${end}');
    `);
  }
}
