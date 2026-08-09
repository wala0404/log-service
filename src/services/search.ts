import { pool } from "../db/pool";
import { QueryFilters, buildLogQuery } from "../queries/query";
import { encodeCursor } from "./cursor";

export async function searchLogs(filters: QueryFilters) {
  const { text, values } = buildLogQuery(filters);
  const result = await pool.query(text, values);

  const logs = result.rows.map((r) => ({
    id: String(r.id),
    timestamp: r.ts.toISOString(),
    level: r.level,
    service: r.service,
    message: r.message,
    attributes: r.attributes,
  }));

  let nextCursor: string | null = null;
  if (logs.length === filters.limit && logs.length > 0) {
    const last = logs[logs.length - 1];
    nextCursor = encodeCursor(last.timestamp, last.id);
  }

  return { logs, next_cursor: nextCursor };
}
