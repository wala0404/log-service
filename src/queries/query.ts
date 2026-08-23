export interface QueryFilters {
  service?: string;
  level?: string;
  since?: Date;
  until?: Date;
  attrs: Record<string, string>;
  q?: string;
  cursorTs?: Date;
  cursorId?: string;
  limit: number;
}

export interface BuiltQuery {
  text: string;
  values: unknown[];
}

export function buildLogQuery(f: QueryFilters): BuiltQuery {
  const where: string[] = [];
  const values: unknown[] = [];
  let p = 1;

  if (f.service) {
    where.push(`service = $${p++}`);
    values.push(f.service);
  }
  if (f.level) {
    where.push(`level = $${p++}`);
    values.push(f.level);
  }
  if (f.since) {
    where.push(`ts >= $${p++}`);
    values.push(f.since);
  }
  if (f.until) {
    where.push(`ts < $${p++}`);
    values.push(f.until);
  }
  if (f.q) {
    where.push(`message ILIKE $${p++}`);
    values.push(`%${f.q}%`);
  }
  for (const [key, val] of Object.entries(f.attrs)) {
    if (key === "region" || key === "user_id" || key === "request_id") {
      where.push(`attributes ->> '${key}' = $${p++}`);
      values.push(val);
    } else {
      where.push(`attributes ->> $${p++} = $${p++}`);
      values.push(key, val);
    }
  }
  if (f.cursorTs && f.cursorId) {
    where.push(`(ts, id) < ($${p++}, $${p++})`);
    values.push(f.cursorTs, f.cursorId);
  }

  const whereClause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  values.push(f.limit);

  const text = `
    SELECT id, ts, level, service, message, attributes
    FROM logs
    ${whereClause}
    ORDER BY ts DESC, id DESC
    LIMIT $${p}
  `;

  return { text, values };
}
