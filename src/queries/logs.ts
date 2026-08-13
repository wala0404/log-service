import { PoolClient } from "pg";
import { pool } from "../db/pool";
import { enqueueRollupLogs } from "../services/rollupWorker";
import { ValidLog } from "../validation/log";

const ensuredPartitions = new Set<string>();

function utcDateKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}_${m}_${d}`;
}

function utcDateLiteral(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function nextUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1));
}

async function ensurePartitionsForLogs(
  client: PoolClient,
  logs: ValidLog[]
): Promise<void> {
  const days = new Map<string, Date>();

  for (const log of logs) {
    const key = utcDateKey(log.ts);
    if (!ensuredPartitions.has(key)) {
      days.set(key, log.ts);
    }
  }

  for (const [key, date] of days) {
    if (ensuredPartitions.has(key)) continue;

    const tableName = `logs_${key}`;
    const start = utcDateLiteral(date);
    const end = utcDateLiteral(nextUtcDay(date));

    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      `partition:${tableName}`,
    ]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS ${tableName}
      PARTITION OF logs
      FOR VALUES FROM ('${start}') TO ('${end}')
    `);

    ensuredPartitions.add(key);
  }
}

function isRetryablePgError(err: unknown): boolean {
  const code = (err as { code?: string }).code;
  return code === "40P01" || code === "40001";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function insertLogsOnce(logs: ValidLog[]): Promise<void> {
  if (logs.length === 0) return;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await ensurePartitionsForLogs(client, logs);

    const timestamps: Date[] = [];
    const levels: string[] = [];
    const services: string[] = [];
    const messages: string[] = [];
    const attributes: string[] = [];

    for (const log of logs) {
      timestamps.push(log.ts);
      levels.push(log.level);
      services.push(log.service);
      messages.push(log.message);
      attributes.push(JSON.stringify(log.attributes));
    }

    await client.query(
      `INSERT INTO logs (ts, level, service, message, attributes)
       SELECT * FROM unnest(
         $1::timestamptz[],
         $2::text[],
         $3::text[],
         $4::text[],
         $5::jsonb[]
       )`,
      [timestamps, levels, services, messages, attributes]
    );

    await client.query("COMMIT");

    // Do not block ingestion on rollup writes.
    // Rollups are updated by the background worker.
    enqueueRollupLogs(logs);
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function insertLogs(logs: ValidLog[]): Promise<void> {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await insertLogsOnce(logs);
      return;
    } catch (err) {
      if (!isRetryablePgError(err) || attempt === maxAttempts) {
        throw err;
      }

      await sleep(25 * attempt);
    }
  }
}
