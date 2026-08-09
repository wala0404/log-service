import { pool } from "./pool";
import { config } from "../config";

export async function dropExpiredPartitions(): Promise<void> {
  const cutoff = new Date();
  cutoff.setUTCHours(0, 0, 0, 0);
  cutoff.setUTCDate(cutoff.getUTCDate() - config.retentionDays);

  const result = await pool.query(
    `SELECT c.relname AS name
     FROM pg_inherits i
     JOIN pg_class c   ON c.oid = i.inhrelid
     JOIN pg_class p   ON p.oid = i.inhparent
     WHERE p.relname = 'logs'`
  );

  for (const row of result.rows) {
    const name = row.name as string;
    const match = name.match(/^logs_(\d{4})_(\d{2})_(\d{2})$/);
    if (!match) continue;

    const [, y, m, d] = match;
    const partDate = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));

    if (partDate < cutoff) {
      await pool.query(`DROP TABLE IF EXISTS ${name}`);
      console.log(`retention: dropped partition ${name}`);
    }
  }
}
