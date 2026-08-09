export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  id: string;
  ts: string;
  level: LogLevel;
  service: string;
  message: string;
  attributes: Record<string, string | number | boolean>;
}

export interface RejectedEntry {
  index: number;
  reason: string;
}

export interface IngestResult {
  accepted: number;
  rejected: RejectedEntry[];
}
