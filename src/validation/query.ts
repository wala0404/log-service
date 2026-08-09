import { QueryFilters } from "../queries/query";
import { decodeCursor } from "../services/cursor";

const VALID_LEVELS = new Set(["debug", "info", "warn", "error"]);

export class QueryValidationError extends Error {}

export function parseQueryParams(
  query: Record<string, unknown>
): QueryFilters {
  const filters: QueryFilters = { attrs: {}, limit: 100 };

  if (query.service) filters.service = String(query.service);

  if (query.level) {
    const level = String(query.level);
    if (!VALID_LEVELS.has(level))
      throw new QueryValidationError(`invalid level: '${level}'`);
    filters.level = level;
  }

  if (query.since) {
    const d = new Date(String(query.since));
    if (isNaN(d.getTime()))
      throw new QueryValidationError("invalid 'since' timestamp");
    filters.since = d;
  }

  if (query.until) {
    const d = new Date(String(query.until));
    if (isNaN(d.getTime()))
      throw new QueryValidationError("invalid 'until' timestamp");
    filters.until = d;
  }

  if (filters.since && filters.until && filters.until < filters.since)
    throw new QueryValidationError("'until' must not be earlier than 'since'");

  if (query.q) filters.q = String(query.q);

  for (const [key, val] of Object.entries(query)) {
    if (key.startsWith("attr.")) {
      const attrKey = key.slice(5);
      if (attrKey) filters.attrs[attrKey] = String(val);
    }
  }

  if (query.limit !== undefined) {
    const n = Number(query.limit);
    if (!Number.isInteger(n) || n < 1 || n > 1000)
      throw new QueryValidationError("limit must be an integer between 1 and 1000");
    filters.limit = n;
  }

  if (query.cursor) {
    const c = decodeCursor(String(query.cursor));
    filters.cursorTs = new Date(c.ts);
    filters.cursorId = c.id;
  }

  return filters;
}
