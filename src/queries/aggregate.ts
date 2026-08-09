export interface AggregateFilters {
  service?: string;
  level?: string;
  since: Date;
  until: Date;
  attrs: Record<string, string>;
  q?: string;
  bucket: string;
  groupBy?: string;
}

export interface BuiltQuery {
  text: string;
  values: unknown[];
}

const BUCKET_MAP: Record<string, string> = {
  "1m": "1 minute",
  "5m": "5 minutes",
  "1h": "1 hour",
  "1d": "1 day",
};

export function buildAggregateQuery(f: AggregateFilters): BuiltQuery {
  const where: string[] = [];
  const values: unknown[] = [];
  let p = 1;

  const interval = BUCKET_MAP[f.bucket];
  values.push(interval);
  const intervalParam = p++;

  values.push(f.since);
  const sinceParam = p++;
  where.push(`ts >= $${sinceParam}`);

  values.push(f.until);
  const untilParam = p++;
  where.push(`ts < $${untilParam}`);

  if (f.service) {
    where.push(`service = $${p++}`);
    values.push(f.service);
  }
  if (f.level) {
    where.push(`level = $${p++}`);
    values.push(f.level);
  }
  if (f.q) {
    where.push(`message ILIKE $${p++}`);
    values.push(`%${f.q}%`);
  }
  for (const [key, val] of Object.entries(f.attrs)) {
    where.push(`attributes ->> $${p++} = $${p++}`);
    values.push(key, val);
  }

  const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const groupCol = f.groupBy === "service" ? "service"
    : f.groupBy === "level" ? "level"
    : null;

  const selectGroup = groupCol ? `${groupCol} AS grp` : "NULL AS grp";
  const groupByClause = groupCol ? `, ${groupCol}` : "";

  const text = `
    SELECT
      date_bin($${intervalParam}::interval, ts, TIMESTAMPTZ '2000-01-01') AS bucket,
      ${selectGroup},
      count(*)::int AS count
    FROM logs
    ${whereClause}
    GROUP BY bucket${groupByClause}
    ORDER BY bucket ASC
  `;

  return { text, values };
}
