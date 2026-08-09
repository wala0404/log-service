import { RejectedEntry } from "../types/log";

const VALID_LEVELS = new Set(["debug", "info", "warn", "error"]);
const MAX_FUTURE_MS = 5 * 60 * 1000;

export interface ValidLog {
  ts: Date;
  level: string;
  service: string;
  message: string;
  attributes: Record<string, string | number | boolean>;
}

export interface ValidationResult {
  valid: (ValidLog & { index: number })[];
  rejected: RejectedEntry[];
}

export function validateBatch(raw: unknown[]): ValidationResult {
  const valid: (ValidLog & { index: number })[] = [];
  const rejected: RejectedEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i] as Record<string, unknown>;
    const reason = validateEntry(entry);
    if (reason) {
      rejected.push({ index: i, reason });
    } else {
      valid.push({
        index: i,
        ts: new Date(entry.timestamp as string),
        level: entry.level as string,
        service: entry.service as string,
        message: entry.message as string,
        attributes: (entry.attributes ?? {}) as Record<string, string | number | boolean>,
      });
    }
  }

  return { valid, rejected };
}

function validateEntry(e: Record<string, unknown>): string | null {
  if (!e.timestamp) return "timestamp is required";
  const ts = new Date(e.timestamp as string);
  if (isNaN(ts.getTime())) return "timestamp must be a valid ISO 8601 date";
  if (ts.getTime() > Date.now() + MAX_FUTURE_MS)
    return "timestamp must not be more than 5 minutes in the future";

  if (!e.level) return "level is required";
  if (!VALID_LEVELS.has(e.level as string))
    return `invalid level: '${e.level}'`;

  if (!e.service || typeof e.service !== "string" || e.service.trim() === "")
    return "service must be a non-empty string";

  if (!e.message || typeof e.message !== "string" || e.message.trim() === "")
    return "message must be a non-empty string";

  if (e.attributes !== undefined && e.attributes !== null) {
    if (typeof e.attributes !== "object" || Array.isArray(e.attributes))
      return "attributes must be a flat object";
    for (const [, v] of Object.entries(e.attributes as object)) {
      if (typeof v === "object" || Array.isArray(v))
        return "attribute values must be strings, numbers, or booleans";
    }
  }

  return null;
}
