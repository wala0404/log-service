import { PoolClient } from "pg";
import { pool } from "../db/pool";
import { ValidLog } from "../validation/log";

type RollupTable = "log_rollups_1m" | "log_rollups_5m";
type RollupKey = string;

interface RollupRow {
  bucketStart: Date;
  service: string;
  level: string;
  count: number;
}

const pending1m = new Map<RollupKey, RollupRow>();
const pending5m = new Map<RollupKey, RollupRow>();

let flushing = false;
let timer: ReturnType<typeof setInterval> | undefined;

function bucketDate(date: Date, minutes: number): Date {
  const bucket = new Date(date);
  bucket.setUTCSeconds(0, 0);

  const minute = bucket.getUTCMinutes();
  bucket.setUTCMinutes(Math.floor(minute / minutes) * minutes);

  return bucket;
}

function keyFor(row: RollupRow): string {
  return `${row.bucketStart.toISOString()}|${row.service}|${row.level}`;
}

function addToMap(map: Map<RollupKey, RollupRow>, row: RollupRow): void {
  const key = keyFor(row);
  const existing = map.get(key);

  if (existing) {
    existing.count += row.count;
  } else {
    map.set(key, { ...row });
  }
}

function addLogToMap(
  map: Map<RollupKey, RollupRow>,
  log: ValidLog,
  bucketMinutes: number
): void {
  addToMap(map, {
    bucketStart: bucketDate(log.ts, bucketMinutes),
    service: log.service,
    level: log.level,
    count: 1,
  });
}

export function enqueueRollupLogs(logs: ValidLog[]): void {
  for (const log of logs) {
    addLogToMap(pending1m, log, 1);
    addLogToMap(pending5m, log, 5);
  }
}

function sortedRows(rows: RollupRow[]): RollupRow[] {
  return rows.sort((a, b) => {
    const timeDiff = a.bucketStart.getTime() - b.bucketStart.getTime();
    if (timeDiff !== 0) return timeDiff;

    const serviceDiff = a.service.localeCompare(b.service);
    if (serviceDiff !== 0) return serviceDiff;

    return a.level.localeCompare(b.level);
  });
}

function takePending(): { oneMinute: RollupRow[]; fiveMinute: RollupRow[] } {
  const oneMinute = sortedRows([...pending1m.values()]);
  const fiveMinute = sortedRows([...pending5m.values()]);

  pending1m.clear();
  pending5m.clear();

  return { oneMinute, fiveMinute };
}

function requeue(rows: RollupRow[], target: Map<RollupKey, RollupRow>): void {
  for (const row of rows) {
    addToMap(target, row);
  }
}

async function upsertRollups(
  client: PoolClient,
  tableName: RollupTable,
  rows: RollupRow[]
): Promise<void> {
  if (rows.length === 0) return;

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
      rows.map((r) => r.bucketStart),
      rows.map((r) => r.service),
      rows.map((r) => r.level),
      rows.map((r) => r.count),
    ]
  );
}

async function flushPendingRollups(): Promise<void> {
  if (flushing) return;

  const { oneMinute, fiveMinute } = takePending();

  if (oneMinute.length === 0 && fiveMinute.length === 0) {
    return;
  }

  flushing = true;
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await upsertRollups(client, "log_rollups_1m", oneMinute);
    await upsertRollups(client, "log_rollups_5m", fiveMinute);

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);

    console.error("rollup worker failed; requeueing rows", err);

    requeue(oneMinute, pending1m);
    requeue(fiveMinute, pending5m);
  } finally {
    client.release();
    flushing = false;
  }
}

export function startRollupWorker(): void {
  if (timer) return;

  timer = setInterval(() => {
    void flushPendingRollups();
  }, 1000);

  console.log("rollup worker started");
}
