import { validateBatch } from "../validation/log";
import { insertLogs } from "../queries/logs";
import { IngestResult } from "../types/log";

export async function ingestLogs(raw: unknown[]): Promise<IngestResult> {
  const { valid, rejected } = validateBatch(raw);

  if (valid.length > 0) {
    await insertLogs(valid);
  }

  return {
    accepted: valid.length,
    rejected,
  };
}
