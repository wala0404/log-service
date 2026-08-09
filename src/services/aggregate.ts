import { pool } from "../db/pool";
import { AggregateFilters, buildAggregateQuery } from "../queries/aggregate";

export async function aggregateLogs(filters: AggregateFilters) {
  const { text, values } = buildAggregateQuery(filters);
  const result = await pool.query(text, values);

  const buckets = result.rows.map((r) => ({
    start: r.bucket.toISOString(),
    group: r.grp ?? null,
    count: r.count,
  }));

  return { buckets };
}
