import { AggregateFilters } from "../queries/aggregate";
import { QueryValidationError } from "./query";

const VALID_LEVELS = new Set(["debug", "info", "warn", "error"]);
const VALID_BUCKETS = new Set(["1m", "5m", "1h", "1d"]);
const VALID_GROUP_BY = new Set(["service", "level"]);

export function parseAggregateParams(
  query: Record<string, unknown>
): AggregateFilters {
  if (!query.since)
    throw new QueryValidationError("'since' is required for aggregation");
  if (!query.until)
    throw new QueryValidationError("'until' is required for aggregation");
  if (!query.bucket)
    throw new QueryValidationError("'bucket' is required for aggregation");

  const since = new Date(String(query.since));
  if (isNaN(since.getTime()))
    throw new QueryValidationError("invalid 'since' timestamp");

  const until = new Date(String(query.until));
  if (isNaN(until.getTime()))
    throw new QueryValidationError("invalid 'until' timestamp");

  if (until < since)
    throw new QueryValidationError("'until' must not be earlier than 'since'");

  const bucket = String(query.bucket);
  if (!VALID_BUCKETS.has(bucket))
    throw new QueryValidationError(`invalid bucket: '${bucket}'. Must be one of: 1m, 5m, 1h, 1d`);

  const filters: AggregateFilters = { since, until, bucket, attrs: {} };

  if (query.service) filters.service = String(query.service);

  if (query.level) {
    const level = String(query.level);
    if (!VALID_LEVELS.has(level))
      throw new QueryValidationError(`invalid level: '${level}'`);
    filters.level = level;
  }

  if (query.q) filters.q = String(query.q);

  for (const [key, val] of Object.entries(query)) {
    if (key.startsWith("attr.")) {
      const attrKey = key.slice(5);
      if (attrKey) filters.attrs[attrKey] = String(val);
    }
  }

  if (query.group_by) {
    const gb = String(query.group_by);
    if (!VALID_GROUP_BY.has(gb))
      throw new QueryValidationError(`invalid group_by: '${gb}'. Must be 'service' or 'level'`);
    filters.groupBy = gb;
  }

  return filters;
}
