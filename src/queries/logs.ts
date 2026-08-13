import { PoolClient } from "pg";
import { pool } from "../db/pool";
import { ValidLog } from "../validation/log";

type RollupKey = string;

interface RollupRow {
  bucketStart: Date;
  service: string;
  level: string;
  count: number;
}

function bucketDate(date: Date, minutes: number): Date {
  const bucket = new Date(date);
  bucket.setUTCSeconds(0, 0);

  const minute = bucket.getUTCMinutes();
  bucket.setUTCMinutes(Math.floor(minute / minutes) * minutes);

  return bucket;
}

function buildRollups(logs: ValidLog[], bucketMinutes: number): RollupRow[] {
  const map = new Map<RollupKey, RollupRow>();

  for (const log of logs) {
    const bucketStart = bucketDate(log.ts, bucketMinutes);
    const key = `${bucketStart.toISOString()}|${log.service}|${log.level}`;

    const existing = map.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(key, {
        bucketStart,
        service: log.service,
        level: log.level,
        count: 1,
      });
    }
  }

  return [...map.values()].sort((a, b) => {
    const timeDiff = a.bucketStart.getTime() - b.bucketStart.getTime();
    if (timeDiff !== 0) return timeDiff;

    const serviceDiff = a.service.localeCompare(b.service);
    if (serviceDiff !== 0) return serviceDiff;

    return a.level.localeCompare(b.level);
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryablePgError(err: unknown): boolean {
  const code = (err as { code?: string }).code;
  return code === "40P01" || code === "40001";
}

async function upsertRollups(
  client: PoolClient,
  tableName: "log_rollups_1m" | "log_rollups_5m",
  rollups: RollupRow[]
): Promise<void> {
  if (rollups.length === 0) return;

  await client.query(
    `INSERT INTO ${tableName} (bucket_start, service, level, count)
     SELECT * FROM unnest(
       $1::timestamptz[],
       $2::text[],
       $3::text[],
       $4::bigint[]
     )
     ON CONFLICT (bucket_start, service, level)
     DO UPDATE SET count = ${tableName}.count + EXCLUDED.count`,
    [
      rollups.map((r) => r.bucketStart),
      rollups.map((r) => r.service),
      rollups.map((r) => r.level),
      rollups.map((r) => r.count),
    ]
  );
}

async function insertLogsOnce(logs: ValidLog[]): Promise<void> {
  if (logs.length === 0) return;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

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

    await upsertRollups(client, "log_rollups_1m", buildRollups(logs, 1));
    await upsertRollups(client, "log_rollups_5m", buildRollups(logs, 5));

    await client.query("COMMIT");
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
