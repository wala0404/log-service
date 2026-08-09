import { pool } from "../db/pool";
import { ValidLog } from "../validation/log";

export async function insertLogs(logs: ValidLog[]): Promise<void> {
  if (logs.length === 0) return;

  const timestamps: Date[]   = [];
  const levels: string[]     = [];
  const services: string[]   = [];
  const messages: string[]   = [];
  const attributes: string[] = [];

  for (const log of logs) {
    timestamps.push(log.ts);
    levels.push(log.level);
    services.push(log.service);
    messages.push(log.message);
    attributes.push(JSON.stringify(log.attributes));
  }

  await pool.query(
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
}
